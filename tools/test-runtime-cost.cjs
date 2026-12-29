'use strict'
// Optional lab measurements. Only observe the isolated Chrome started by browser-kit.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {once}=require('node:events')
const {spawn}=require('node:child_process')
const {run}=require('./browser-kit.cjs')
const {seed,measure}=require('./test-performance.cjs')

async function withMemorySample(ids,task){
 assert(process.platform==='win32'&&ids.length&&ids.every(Number.isSafeInteger))
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'suat-measure-'))
 const flag=path.join(dir,'done')
 const sampler=spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command',String.raw`
  $ids = [int[]]($env:SUAT_MEASURE_IDS -split ',')
  $watch = [Diagnostics.Stopwatch]::StartNew()
  do {
   $items = @(Get-Process -Id $ids -ErrorAction SilentlyContinue)
   $rss = 0L
   $privateBytes = 0L
   foreach($item in $items){
    $rss += $item.WorkingSet64
    $privateBytes += $item.PrivateMemorySize64
    $item.Dispose()
   }
   [Console]::WriteLine("$($watch.ElapsedMilliseconds),$($items.Count),$rss,$privateBytes")
   if([IO.File]::Exists($env:SUAT_MEASURE_FLAG)){break}
   Start-Sleep -Milliseconds 50
  } while($watch.ElapsedMilliseconds -lt 60000)
 `],{windowsHide:true,env:{...process.env,SUAT_MEASURE_IDS:ids.join(','),SUAT_MEASURE_FLAG:flag}})
 let out=''
 sampler.stdout.on('data',chunk=>{out+=chunk})
 sampler.stderr.pipe(process.stderr)
 const closed=once(sampler,'close')
 try{
  const started=await Promise.race([once(sampler.stdout,'data').then(()=>true),closed.then(()=>false)])
  assert(started,'No memory samples')
  await task()
 }finally{
  fs.writeFileSync(flag,'')
  const [exit]=await closed
  fs.unlinkSync(flag)
  fs.rmdirSync(dir)
  assert.equal(exit,0)
 }
 const trace=out.trim().split(/\r?\n/).map(s=>s.split(',').map(Number))
 assert(trace.length>=2&&trace.every(row=>row.length===4&&row.every(Number.isFinite))&&trace.at(-1)[0]<60000)
 return trace.map(([ms,n,working,privateBytes])=>[ms,n,+(working/1048576).toFixed(2),+(privateBytes/1048576).toFixed(2)])
}

async function processCost(ui,browser,m){
 const {p,go}=ui
 const cdp=await browser.newBrowserCDPSession()
 const counters=async()=> (await cdp.send('SystemInfo.getProcessInfo')).processInfo
 await seed(ui,m,420,.6,.1)
 await go('inbox/mail')
 await p.waitForTimeout(400)
 // Warm the exact query set before measuring. measure() includes two extra warmups.
 await measure(p,'mail',4)
 await p.waitForTimeout(450)
 const ids=(await counters()).map(row=>row.id)
 let start,end,elapsed,raw
 const trace=await withMemorySample(ids,async()=>{
  start=await counters()
  const then=performance.now()
  raw=await measure(p,'mail',12)
  elapsed=performance.now()-then
  end=await counters()
 })
 await cdp.detach()
 const visible=m-m/10,subjects=visible-Math.ceil(m/4)+Math.ceil(m/40)
 for(const row of raw.samples)assert.equal(row.count,row.index<2?visible:subjects)
 const changes=end.filter(row=>!ids.includes(row.id)).length
 const common=start.flatMap(a=>{
  const b=end.find(b=>b.id===a.id)
  return b&&ids.includes(a.id)?[b.cpuTime-a.cpuTime]:[]
 })
 return {m,n:14,ms:Math.round(elapsed),cpuMs:Math.round(1000*common.reduce((s,x)=>s+x,0)),
  tracked:ids.length,common:common.length,changes,trace}
}

async function scroll(ui){
 const {p,go}=ui
 await go('inbox/news')
 await p.waitForTimeout(700)
 return p.evaluate(async()=>{
  const raf=()=>new Promise(requestAnimationFrame)
  const intervals=async(seconds,step)=>{
   const start=await raf(),bins={}
   let prev=start
   while(prev-start<seconds*1000){
    const time=await raf(),gap=(time-prev).toFixed(2)
    bins[gap]=(bins[gap]||0)+1
    step?.(time-start)
    prev=time
   }
   return bins
  }
  const idle=await intervals(2)
  const top=Math.min(2600,document.documentElement.scrollHeight-innerHeight)
  if(top<400)throw Error('Not enough content to scroll')
  let max=0
  const scrolling=await intervals(30,t=>{
   const target=top*Math.abs(1-Math.abs(t%6000-3000)/3000)
   window.scrollTo({top:target,behavior:'instant'})
   max=Math.max(max,window.scrollY)
  })
  if(max<top*.95)throw Error('Scroll did not travel')
  return {idle,scrolling,max,top}
 })
}

run(async({browser,create})=>{
 assert.notEqual(process.env.ENGINE,'webkit')
 const frames=process.argv.includes('--scroll'),results=[]
 for(const size of frames?[390,1440]:[60,6000]){
  const ui=await create(frames?size:390)
  try{
   const row=frames?await scroll(ui):await processCost(ui,browser,size)
   assert.deepEqual(ui.errors,[])
   results.push({size,...row})
   console.log(size,frames?row.max+' px':row.cpuMs+' ms CPU')
  }finally{await ui.p.context().close()}
 }
 const summary={version:browser.version(),results,at:new Date().toISOString()}
 if(process.env.PERF_OUTPUT)fs.writeFileSync(process.env.PERF_OUTPUT,JSON.stringify(summary,null,2)+'\n')
}).catch(e=>{console.error(e);process.exitCode=1})
