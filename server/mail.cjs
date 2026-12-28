'use strict'
const {MailError}=require('./cli.cjs')
const periods=[1,3,5,10,15,30,60]
const MAX_COUNT=5000, MAX_BYTES=32*1024*1024
const initial=()=>({auto:false,minutes:3,days:7,since:'',items:[],keep:false,clipped:false})
function cleanError(e){
 const err=e instanceof MailError?e:new MailError('unknown')
 return {key:err.id,code:err.code,message:err.message}
}
function merge(messages,existing){
 const list=[],seen=new Set()
 let bytes=0,clipped=false
 for(const item of [...messages,...existing].sort((a,b)=>(Date.parse(b.date)||0)-(Date.parse(a.date)||0))){
  if(!item.messageId||seen.has(item.messageId))continue
  seen.add(item.messageId)
  const size=Buffer.byteLength(JSON.stringify(item))
  if(size>MAX_BYTES)throw new MailError('huge')
  if(list.length<MAX_COUNT&&bytes+size<=MAX_BYTES){bytes+=size;list.push(item)}
  else clipped=true
 }
 return {items:list,clipped}
}
function mailService({cli,vault,clock=Date.now,change=()=>{}}){
 let store=initial(),auth=false,version='',available=false,activity='',readable=false,lastIssue=null,checkedAt=0
 let authStarted=0,qr='',worker=null,controller=null,rev=0,failures=0,next=0,stopped=false,paused=false,newCount=0,writeQueue=Promise.resolve(),diagnosis=null
 function status(){
   return {available,version,auth,readable,checkedAt,activity,authStarted,qr,lastIssue,rev,
    count:store.items.length,newCount,clipped:!!store.clipped,auto:store.auto,days:store.days,
    minutes:store.minutes,keep:store.keep,supported:vault.supported,since:store.since,failures,next,paused,diagnosis}
 }
 function signal(){change('mail',rev)}
 function persist(){
   const keep=store.keep
   const copy={...store}
   const action=async()=>{if(keep)await vault.save(copy);else await vault.clear()}
   writeQueue=writeQueue.catch(()=>{}).then(action)
   return writeQueue
 }
 function fail(error){
   const issue=lastIssue=cleanError(error)
   if(issue.key==='missing')available=false
   if(['expired','unbound','missing'].includes(issue.key))auth=false
   if(['unbound','approval','denied','expired','account','missing','partial','invalid','io','huge'].includes(issue.key)){
     readable=false;paused=true;next=0
   }else if(issue.key==='cancelled'){
     if(store.auto){paused=true;next=0}
   }else{
     failures++
     next=store.auto?clock()+Math.min(3600000,Math.max(store.minutes*60000,issue.key==='busy'?300000:60000)*2**Math.min(failures-1,6)):0
   }
 }
 function perform(kind,fn){
   if(worker||stopped)return false
   activity=kind;lastIssue=null
   controller=new AbortController()
   const abortSignal=controller.signal
   worker=Promise.resolve().then(()=>fn(abortSignal)).catch(fail).finally(()=>{
    worker=null;controller=null;activity='';qr='';authStarted=0;signal()
   })
   signal()
   return true
 }
 async function inspect(){
   auth=await cli.status()
   available=true;checkedAt=clock()
   if(!version)version=await cli.version()
   if(!auth){readable=false;next=0;paused=store.auto}
 }
 async function boot(){
   try{
    const data=await vault.read()
    if(data?.keep&&periods.includes(data.minutes)&&Number.isInteger(data.days))store=data
    if(store.items.length)rev++
    if(store.auto){
      await inspect()
      if(auth){paused=false;next=clock()}
      else fail(new MailError('unbound'))
    }
   }catch{fail(new MailError('io'))}
 }
 function check(){return perform('checking',inspect)}
 function diagnose(){return perform('diagnosing',async signal=>{
   await inspect()
   diagnosis=await cli.diagnose(signal)
 })}
 function connect(reset=false){
   return perform('authorizing',async abort=>{
    await inspect()
    if(auth&&!reset)return
    if(reset){
     await cli.forget()
     store=initial();auth=false;readable=false;rev++;next=0;paused=false;await persist()
     await inspect()
    }
    authStarted=clock()
    await cli.authorize(abort,png=>{if(!abort.aborted){qr=png;signal()}})
    if(abort.aborted)throw new MailError('cancelled')
    await inspect()
    if(!auth)throw new MailError('unbound')
    paused=false;failures=0
    if(store.auto)next=clock()
   })
 }
 function pull(rescan=false){
   return perform('syncing',async abort=>{
    next=0;paused=false
    await inspect()
    if(!auth)throw new MailError('unbound')
    const known=new Set(store.items.map(m=>m.messageId))
    const now=new Date(clock())
    const result=await cli.pull({signal:abort,known:rescan?new Set():known,days:store.days,since:rescan?'':store.since,now})
    if(abort.aborted)throw new MailError('cancelled')
    const merged=merge(result.messages,store.items)
    const arrived=new Set(result.messages.filter(m=>!known.has(m.messageId)).map(m=>m.messageId))
    const prev=store
    store={...store,...merged,clipped:store.clipped||merged.clipped,since:result.nextSince}
    try{if(store.keep)await persist()}catch{store=prev;throw new MailError('io')}
    newCount=arrived.size;readable=true;rev++;failures=0
    next=store.auto?clock()+store.minutes*60000:0
   })
 }
 function configure({minutes,days,auto,keep}){
   if(!periods.includes(minutes)||!Number.isInteger(days)||days<1||days>90||typeof auto!=='boolean'||typeof keep!=='boolean'||(keep&&!vault.supported))throw new MailError('invalid')
   return perform('saving',async()=>{
     const prev=store
     const rangeChanged=prev.days!==days
     store={...store,minutes,days,auto,keep,since:rangeChanged?'':store.since}
     try{await persist()}catch{store=prev;throw new MailError('io')}
     failures=0;paused=false;next=auto?clock():0
   })
 }
 async function cancel(){if(worker&&['authorizing','syncing','diagnosing'].includes(activity))controller?.abort();await worker}
 async function stopAuto(){
    await cancel()
    if(!perform('saving',async()=>{store={...store,auto:false};next=0;paused=false;await persist()}))return false
    await worker;return true
 }
 async function forget(reset){
    await cancel()
    if(!perform('saving',async()=>{
     store=initial();rev++;next=0;failures=0;newCount=0;readable=false;paused=false;diagnosis=null
     await persist()
     if(reset){await cli.forget();auth=false;checkedAt=clock()}
    }))return false
    await worker;return true
 }
 function tick(){if(store.auto&&!paused&&next&&next<=clock()&&!worker&&!stopped)pull()}
 async function shutdown(){stopped=true;await cancel();await writeQueue.catch(()=>{})}
 return {boot,check,diagnose,connect,pull,configure,stopAuto,forget,cancel,tick,status,shutdown,
  list:()=>({rev,items:store.items}),idle:async()=>{await worker}}
}
module.exports={mailService,merge,periods}
