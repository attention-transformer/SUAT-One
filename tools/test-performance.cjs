'use strict'
// Point TEST_ROOT at an older checkout to compare. Leave PERF_STRICT unset for an old
// baseline. Times are synchronous event handling, not network latency or INP.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {run,day}=require('./browser-kit.cjs')

async function seed({p,go},mails,events,read,arch){
 await go('home')
 await p.waitForTimeout(160)
 await p.evaluate(async({mails,events,read,arch,day})=>{
  const req=indexedDB.open('SUAT-One',1)
  const db=await new Promise((resolve,reject)=>{
   req.onsuccess=()=>resolve(req.result)
   req.onerror=()=>reject(req.error)
  })
  const tx=db.transaction('values','readwrite'),kv=tx.objectStore('values')
  const list=Array.from({length:mails},(_,i)=>({
   messageId:'m'+String(i).padStart(6,'0')+'@test.invalid',
   senderName:'模拟通知 '+(i%43),senderEmail:'dept'+(i%43)+'@test.invalid',
   date:new Date(Date.now()-i*1500000).toISOString(),
   subject:(i%4?'讲座报名 公开活动':'课程调整 教学通知')+' '+i,
   body:'仅用于隔离测试。活动地址天璇楼。'+'校内讲座，欢迎同学参加，报名详情请见通知。'.repeat(4)+i,
   attachments:[]
  }))
  const all=Array.from({length:events},(_,i)=>({
   id:'e'+i,date:new Date(Date.parse(day+'T12:00:00Z')+86400000*((i%219)-100)).toISOString().slice(0,10),
   title:'合成课程'+i,kind:i%7?'课程':'待办',start:'08:00',end:'09:00',done:false,location:'天璇楼 201',note:'日程测试'
  }))
  kv.put(list,'importedMail')
  kv.put(all,'events')
  const keys=n=>list.slice(0,Math.floor(n*mails)).map(m=>window.CampusImport.identity(m))
  kv.put(keys(read).map(id=>'mail:'+id),'read')
  kv.put(keys(arch),'archive')
  await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)})
  db.close()
 },{mails,events,read,arch,day:day()})
 await p.reload({waitUntil:'domcontentloaded'})
 await p.locator('main h1').first().waitFor()
 await p.waitForTimeout(300)
}

async function measure(p,kind,n){
 return p.evaluate(async({kind,n})=>{
  const raf=()=>new Promise(requestAnimationFrame)
  const samples=[]
  const values={mail:['讲','讲座','讲座报','讲座报名'],global:['校','校园','校园巴','校园巴士']}
  const selector={mail:'main input[name=mailQuery]',global:'dialog[open] input[name=globalQuery]',day:'main .day[aria-pressed=false]'}[kind]
  for(let i=0;i<n+2;i++){
   const el=[...document.querySelectorAll(selector)].find(x=>x.offsetWidth)
   if(!el)throw Error('Missing '+kind)
   el.focus({preventScroll:true})
   const heading=document.querySelector('main h1')
   const t0=await raf(),start=performance.now()
   if(kind==='day')el.click()
   else{
    el.value=values[kind][i%4]
    el.dispatchEvent(new InputEvent('input',{bubbles:true,data:el.value,inputType:'insertText'}))
   }
   const sync=performance.now()-start
   const t1=await raf(),t2=await raf()
   if(kind==='day'&&document.querySelector('main .day[aria-pressed=true]')?.dataset.id!==el.dataset.id)throw Error('Wrong day')
   const count=kind==='mail'?Number(document.querySelector('main .result-count')?.textContent.match(/\d+/)?.[0]):null
   samples.push({sync,frame:t1-t0,next:t2-t1,lost:!el.isConnected,heading:!heading.isConnected,count,index:i%4})
  }
  return {samples:samples.slice(2),
   nodes:document.querySelectorAll('*').length}
 },{kind,n})
}

function quantiles(samples,key){
 const sorted=samples.map(x=>x[key]).sort((a,b)=>a-b)
 const q=p=>+sorted[Math.ceil(sorted.length*p)-1].toFixed(2)
 return {p50:q(.5),p95:q(.95),max:q(1)}
}

module.exports={seed,measure,quantiles}
if(require.main===module)run(async({create,browser})=>{
 const width=Number(process.env.WIDTH)||390,strict=process.env.PERF_STRICT==='1'
 const result={version:browser.version(),engine:process.env.ENGINE||'chrome',width,at:new Date().toISOString(),rows:[]}
 const failures=[]
 for(const [kind,m,e,read,arch,n,target] of [
  ['mail',60,420,.6,.1,20,12],['mail',3000,420,.6,.1,20,40],
  ['mail',6000,420,.6,.1,12,null],['global',0,3300,0,0,16,40],['day',6000,420,1,0,10,12]
 ]){
  const ui=await create(width),{p,go}=ui
  p.setDefaultTimeout(45000)
  await seed(ui,m,e,read,arch)
  if(kind==='mail')await go('inbox/mail')
  if(kind==='global')await p.keyboard.press('Control+k')
  await p.waitForTimeout(240)
  const raw=await measure(p,kind,n)
  assert.deepEqual(ui.errors,[])
  if(kind==='mail'){
   const first=m*arch
   // Shorter queries also occur in every synthetic body.
   const subjectMatches=(m-first)-(Math.ceil(m/4)-Math.ceil(first/4))
   for(const sample of raw.samples)assert.equal(sample.count,sample.index<2?m-first:subjectMatches,'search results')
  }
  const ms=quantiles(raw.samples,'sync'),frame=quantiles(raw.samples,'frame')
  const lost=raw.samples.filter(x=>x.lost||x.heading).length
  result.rows.push({kind,m,e,read,arch,n,target,ms,frame,lost,...raw})
  console.log(kind,m,e,'P50',ms.p50,'P95',ms.p95,'max',ms.max,'frame P95',frame.p95,'replaced',lost,'of',n)
  if(lost||target&&ms.p95>=target)failures.push(kind+' '+m+'/'+e)
  await p.context().close()
 }
 if(process.env.PERF_OUTPUT)fs.writeFileSync(process.env.PERF_OUTPUT,JSON.stringify(result,null,2)+'\n')
 if(strict)assert.deepEqual(failures,[],'Recheck observed thresholds on an idle machine')
}).catch(e=>{console.error(e);process.exitCode=1})
