'use strict'
// Isolated Chrome only. The page never contacts a live campus account.
// Heap samples bound what was observed at the end of each interaction.
// They are not whole-process memory or an upper bound between samples.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {run}=require('./browser-kit.cjs')
const {seed,quantiles}=require('./test-performance.cjs')
const once=page=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1)))))
const short=n=>Math.round(n*1000)/1000

async function heap(ui,m){
 const {p,go}=ui
 const session=await p.context().newCDPSession(p)
 await session.send('Performance.enable')
 async function sample(gc=false){
  if(gc)await session.send('HeapProfiler.collectGarbage')
  const {metrics}=await session.send('Performance.getMetrics')
  const data=Object.fromEntries(metrics.map(v=>[v.name,v.value]))
  return {heapMiB:short(data.JSHeapUsedSize/1048576),capacityMiB:short(data.JSHeapTotalSize/1048576),nodes:data.Nodes,layouts:data.LayoutCount,
   scriptMs:short(data.ScriptDuration*1000),taskMs:short(data.TaskDuration*1000)}
 }
 await seed(ui,m,420,.6,.1)
 const home=await sample(true)
 await go('inbox/mail')
 await p.waitForTimeout(260)
 const inbox=await sample(true)
 async function search(i){
  return p.evaluate(async i=>{
   const el=document.querySelector('main [name=mailQuery]')
   el.focus({preventScroll:true})
   el.value=['讲','讲座','讲座报','讲座报名'][i%4]
   el.dispatchEvent(new InputEvent('input',{bubbles:true,data:el.value,inputType:'insertText'}))
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
  },i)
 }
 for(let i=0;i<2;i++)await search(i)
 const initial=await sample(true)
 const trace=[]
 for(let i=0;i<8;i++){await search(i);trace.push(await sample())}
 const last=trace.at(-1),end=await sample(true)
 await session.detach()
 const delta=key=>short((last[key]-initial[key])/trace.length)
 return {m,home,inbox,initial,end,trace,peakMiB:Math.max(...trace.map(v=>v.heapMiB)),
  layouts:delta('layouts'),taskMs:delta('taskMs'),scriptMs:delta('scriptMs')}
}

async function typing(ui,m){
 const {p,go}=ui
 await seed(ui,m,420,.6,.1)
 await go('inbox/mail')
 await p.waitForTimeout(400)
 await p.evaluate(()=>{
  const el=document.querySelector('main [name=mailQuery]')
  el.focus()
  const samples=[]
  window.typingTest={samples,replacements:0}
  new MutationObserver(list=>{window.typingTest.replacements+=list.length})
   .observe(document.querySelector('main'),{childList:true})
  document.addEventListener('input',e=>{
   if(e.target.name!=='mailQuery')return
   const start=performance.now(),record={trusted:e.isTrusted}
   samples.push(record)
   requestAnimationFrame(()=>requestAnimationFrame(()=>record.elapsed=performance.now()-start))
  },true)
 })
 const n=24
 for(let i=0;i<n;i++){
  await p.keyboard.insertText(i%2?'座':'讲')
  await once(p)
  await p.waitForTimeout(36)
  if(i%2)await p.keyboard.press('Control+a')
 }
 await p.waitForFunction(n=>window.typingTest.samples.at(-1)?.elapsed&&window.typingTest.samples.length===n,n)
 const result=await p.evaluate(()=>window.typingTest)
 assert(result.samples.every(v=>v.trusted&&Number.isFinite(v.elapsed)))
 return {m,n,...quantiles(result.samples,'elapsed'),...result}
}

async function startup(ui,delay){
 const {p,origin}=ui
 await p.route(/\/api\/(status|news|mail|accounts)(\?|$)/,async r=>{
  if(delay)await new Promise(resolve=>setTimeout(resolve,delay))
  return r.fallback()
 })
 await p.addInitScript(()=>{
  const start=window.clientStart={}
  window.addEventListener('suat-data',e=>{
   if(e.detail==='connect'&&!start.ready)start.ready=Math.round(performance.now())
  })
  new MutationObserver(()=>{
   if(!start.page&&document.querySelector('main h1'))start.page=Math.round(performance.now())
  }).observe(document,{childList:true,subtree:true})
 })
 await p.goto(origin+'#home',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.clientStart.ready>0)
 await p.waitForTimeout(330)
 // A slow source must not hide the service indicator. Measure response ends
 // independently of that UI signal. No query strings or payloads are recorded.
 const paths=['/api/status','/api/news','/api/mail','/api/accounts']
 await p.waitForFunction(paths=>{
  const got=new Set(performance.getEntriesByType('resource').map(e=>new URL(e.name).pathname))
  return paths.every(p=>got.has(p))
 },paths,{timeout:12000})
 const data=await p.evaluate(paths=>({
  ...window.clientStart,
  responses:paths.map(path=>{
   const r=performance.getEntriesByType('resource').find(e=>new URL(e.name).pathname===path)
   return {path,status:r.responseStatus,end:Math.round(r.responseEnd)}
  }),
  paint:performance.getEntriesByType('paint').find(x=>x.name==='first-contentful-paint')?.startTime,
  staticBytes:performance.getEntriesByType('resource').filter(v=>!v.name.includes('/api/')).reduce((sum,v)=>sum+v.transferSize,0),
  calls:performance.getEntriesByType('resource').filter(v=>v.name.includes('/api/')&&!v.name.includes('/live')).map(v=>new URL(v.name).pathname)
 }),paths)
 assert(data.responses.every(r=>r.status===200&&r.end>0),'Incomplete initial responses')
 return {delay,...data,gap:data.ready-data.page,received:Math.max(...data.responses.map(r=>r.end))}
}

if(process.env.ENGINE==='webkit')throw Error('Chrome is required for the memory counters')
run(async({create,browser})=>{
 const result={version:browser.version(),width:390,at:new Date().toISOString(),heap:[],typing:[],startup:[]}
 async function take(task,arg){
  if(process.env.COST_ONLY&&process.env.COST_ONLY!==task.name)return
  const ui=await create(result.width)
  ui.p.setDefaultTimeout(90000)
  try{
   const row=await task(ui,arg)
   assert.deepEqual(ui.errors,[])
   result[task.name].push(row)
   console.log(task.name,arg,row.peakMiB??row.p50??row.gap)
  }finally{await ui.p.context().close()}
 }
 if(process.env.COST_ONLY)assert(['typing','heap','startup'].includes(process.env.COST_ONLY),'Unknown cost scenario')
 const sizes=[60,600,3000,6000,10000]
 for(const n of [...sizes,...sizes.reverse()])await take(heap,n)
 for(const n of [60,3000,10000])await take(typing,n)
 const delays=process.argv.includes('--slow-sources')?[0,100,350]:[0,100]
 for(const delay of delays)for(let i=0;i<7;i++)await take(startup,delay)
 if(process.env.PERF_OUTPUT)fs.writeFileSync(process.env.PERF_OUTPUT,JSON.stringify(result,null,2)+'\n')
}).catch(e=>{console.error(e);process.exitCode=1})
