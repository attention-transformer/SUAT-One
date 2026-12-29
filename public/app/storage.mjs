// All writers in this tab use one queue. IndexedDB serializes read/write
// transactions across tabs. Never wait for a user or the network inside one.
const bag='values',prefix='suat-one.v1.',revisionKey='@revisions'
const complete=t=>new Promise((ok,no)=>{
 t.oncomplete=ok
 t.onabort=()=>no(t.error||Error('存储事务已取消'))
})
const signal=detail=>window.dispatchEvent(new CustomEvent('suat-storage',{detail}))
const local=k=>JSON.parse(localStorage.getItem(prefix+k)??'null')
// Keep a failed multi-field fallback save from leaving a partially restored profile.
function saveFallback(snapshot){
 const changes=snapshot.map(([k,v])=>[prefix+k,JSON.stringify(v),localStorage.getItem(prefix+k)])
 const done=[]
 try{
  for(const [key,value,old] of changes){
    if(value===old)continue
    localStorage.setItem(key,value);done.push([key,old])
  }
 }catch(e){
  for(const [key,old] of done.reverse()){
   if(old===null)localStorage.removeItem(key)
   else localStorage.setItem(key,old)
  }
  throw e
 }
}

export function createStorage(db,rt){
 let database,channel,queue=Promise.resolve()
 const revisions={},dirty=new Set(),conflicts=new Set(),writing=new Map(),missed=new Set()
 const readable=k=>Object.hasOwn(db,k)&&!dirty.has(k)&&!writing.has(k)
 async function read(keys){
  const values={}
  let saved
  if(database){
   const tx=database.transaction(bag,'readonly'),store=tx.objectStore(bag)
   const rev=store.get(revisionKey)
   for(const k of keys){
    const r=store.get(k)
    r.onsuccess=()=>{values[k]=r.result}
   }
   await complete(tx)
   saved=rev.result
  }else{
   saved=local(revisionKey)
   for(const k of keys){
    const raw=localStorage.getItem(prefix+k)
    if(raw!==null)values[k]=JSON.parse(raw)
   }
  }
  for(const k of keys)if(readable(k)){
   if(values[k]!==undefined)db[k]=values[k]
   revisions[k]=saved?.[k]||0
  }
 }
 function conflict(keys){
  for(const k of keys)conflicts.add(k)
  rt.storageConflict=true
 }
 async function receive(keys){
  if(!Array.isArray(keys))return
  for(const k of keys){
   if(writing.has(k))missed.add(k)
   else if(dirty.has(k))conflict([k])
  }
  if(conflicts.size)signal({error:'另一窗口已修改同类记录，请先备份本页的更改。'})
  const safe=keys.filter(readable)
  if(!safe.length)return
  try{await read(safe);signal({changed:true})}
  catch{signal({error:'未能读取其他窗口的更改，请检查本机存储。'})}
 }
 // A navigation can abort IndexedDB while another tab holds the write lock.
 // Keep only numeric onboarding choices in this tab until the queue drains.
 const taskKey=prefix+'pending-checklist'
 let pendingChecks
 function rememberChecks(before){
  if(!database||dirty.has('checklist'))return
  const rev=revisions.checklist||0
  const plan=pendingChecks??={rev,steps:[before]}
  if(rev>plan.rev){plan.steps.splice(0,rev-plan.rev);plan.rev=rev}
  plan.steps.push(db.checklist)
  try{sessionStorage.setItem(taskKey,JSON.stringify(plan))}catch{/* the write still proceeds */}
 }
 function forgetChecks(){
  pendingChecks=null
  try{sessionStorage.removeItem(taskKey)}catch{}
 }
 async function resumeChecks(max){
  if(!database)return
  try{pendingChecks=JSON.parse(sessionStorage.getItem(taskKey))}catch{return forgetChecks()}
  if(!pendingChecks)return
  const {rev,steps}=pendingChecks
  const valid=list=>Array.isArray(list)&&list.length<=max&&new Set(list).size===list.length&&
    list.every(i=>Number.isInteger(i)&&i>=0&&i<max)
  if(!Number.isSafeInteger(rev)||rev<0||!Array.isArray(steps)||steps.length<2||!steps.every(valid))return forgetChecks()
  const saved=db.checklist,wanted=steps.at(-1)
  const same=row=>row?.length===saved.length&&row.every((n,i)=>saved[i]===n)
  if(same(wanted))return forgetChecks()
  const index=(revisions.checklist||0)-rev
  db.checklist=wanted
  if(!same(steps[index])){
   // Never replay across an unrelated update, including a reset in another tab.
   forgetChecks();dirty.add('checklist');conflict(['checklist']);rt.storageError=true
   signal({error:'另一窗口已更新新生清单。请核对保留的进度。'})
   return
  }
  await enqueue(['checklist'])
 }
 async function load(maxTasks){
  try{
   database=await new Promise((ok,no)=>{
    const req=indexedDB.open('SUAT-One',1)
    req.onupgradeneeded=()=>req.result.createObjectStore(bag)
    req.onsuccess=()=>ok(req.result);req.onerror=()=>no(req.error)
   })
   await read(Object.keys(db));rt.mode='本机数据库'
  }catch{
   database=null
   try{
    localStorage.setItem(prefix+'check','1');localStorage.removeItem(prefix+'check')
    await read(Object.keys(db));rt.mode='本机浏览器'
   }catch{rt.mode='临时会话';signal({error:'浏览器未开放本机存储，关闭前请导出备份。'})}
  }
  if(rt.mode==='临时会话')return
  if('BroadcastChannel' in window){
   try{
    channel=new BroadcastChannel('suat-one-data')
    channel.onmessage=e=>receive(e.data)
   }catch{/* A blocked channel does not disable transaction checks. */}
  }
  await resumeChecks(maxTasks)
  if(!database&&!channel)window.addEventListener('storage',e=>{
   if(e.key===prefix+revisionKey)receive(Object.keys(db).filter(k=>(local(revisionKey)?.[k]||0)!==(revisions[k]||0)))
  })
 }

 // A plan returns either the full new values or a reason to ask the user.
 // Only transactional plans may merge with records newer than this window.
 async function transact(keys,plan,guard,force,decide){
  let decision,updated
  function stage(current={},events=[]){
   if(guard&&keys.some(k=>guard[k]!==revisions[k]))return {reason:'stale'}
   if(!force&&!decide&&keys.some(k=>conflicts.has(k)||(current[k]||0)!==(revisions[k]||0)))return {reason:'stale'}
   const result=decide?decide(events):{values:plan}
   if(!result.values)return result
   updated={...current}
   for(const k of keys)updated[k]=(current[k]||0)+1
   return result
  }
  if(database){
   const tx=database.transaction(bag,'readwrite'),store=tx.objectStore(bag)
   const done=complete(tx),rev=store.get(revisionKey)
   const eventList=decide?store.get('events'):null
   let error
   ;(eventList||rev).onsuccess=()=>{
    try{
     decision=stage(rev.result,eventList?.result)
     if(!decision.values)return
     for(const k of keys)store.put(decision.values[k],k)
     store.put(updated,revisionKey)
    }catch(e){error=e;tx.abort()}
   }
   try{await done}catch(e){throw error||e}
  }else{
   if(rt.mode==='临时会话')throw Error('临时会话')
   const write=()=>{
    const current=local(revisionKey)||{}
    decision=stage(current,decide?local('events')||[]:[])
    if(decision.values)saveFallback([...keys.map(k=>[k,decision.values[k]]),[revisionKey,updated]])
   }
   if(window.navigator?.locks?.request)await window.navigator.locks.request('suat-one.v1.write',write)
   else write()
  }
  if(updated)for(const k of keys)revisions[k]=updated[k]
  return decision
 }

 function enqueue(keys,{force=false,decide,guard,replace}={}){
  const optimistic=!decide&&!replace
  const values=decide?null:replace||Object.fromEntries(keys.map(k=>[k,structuredClone(db[k])]))
  for(const k of keys)writing.set(k,(writing.get(k)||0)+1)
  async function run(){
   if(!optimistic&&rt.mode==='临时会话'){
    const proposed=decide?decide(db.events):{values}
    if(proposed.values){
     Object.assign(db,proposed.values)
     for(const k of keys){dirty.add(k);revisions[k]=(revisions[k]||0)+1}
     rt.storageError=true
     signal({error:'更改只在当前页面有效，离开前请导出备份。'})
    }
    return proposed
   }
   if(!optimistic&&keys.some(k=>dirty.has(k)))return {reason:'pending'}
   let result
   try{
    result=await transact(keys,values,guard,force,decide)
   }catch(error){
    if(!optimistic)return {reason:'failed',error}
    result={reason:'failed'}
   }
   if(!result.values){
    if(!optimistic)return result
    for(const k of keys)dirty.add(k)
    if(result.reason==='stale')conflict(keys)
    rt.storageError=true
    signal({error:rt.storageConflict?'有其他窗口已更改的记录。请先导出备份。':rt.mode==='临时会话'?'更改只在当前页面有效，离开前请备份。':'更改未保存。请先导出备份，释放空间后重试。'})
    return false
   }
   for(const k of keys){
    if(!optimistic)db[k]=result.values[k]
    dirty.delete(k);conflicts.delete(k)
   }
   rt.storageConflict=conflicts.size>0
   if(rt.storageError&&!dirty.size){rt.storageError=false;signal({recovered:true})}
   window.dispatchEvent(new CustomEvent('suat-committed',{detail:keys}))
   try{channel?.postMessage(keys)}catch{/* Storage is already committed. */}
   return optimistic?true:result
  }
  queue=queue.then(run,run).finally(()=>{
   const again=[]
   for(const k of keys){
    const n=writing.get(k)-1
    if(n)writing.set(k,n)
    else{writing.delete(k);if(missed.delete(k))again.push(k)}
   }
   if(pendingChecks&&!writing.has('checklist'))forgetChecks()
   if(again.length)receive(again)
  })
  return queue
 }
 async function retryStorage(force=false){
  await queue
  if(conflicts.size&&!force)return false
  return dirty.size?enqueue([...dirty],{force}):true
 }
 return {load,retryStorage,rememberChecks,
  save:(...keys)=>enqueue(keys.length?[...new Set(keys)]:Object.keys(db)),
  changeEvents:decide=>enqueue(['events'],{decide}),
  checkpoint:()=>({...revisions}),
  replaceRecords:(replace,guard)=>enqueue(Object.keys(replace),{replace,guard})}
}
