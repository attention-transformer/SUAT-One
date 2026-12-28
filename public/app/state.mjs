import {today,cst} from './domain.mjs'
import {campus,periods,bibliography} from './data.mjs'
import {publicKey,accountArticles} from './mp-issues.mjs'
import seedMP from '../data/mp-headlines.json' with {type:'json'}
export function mergeHeadlines(web,articles){
 const byURL=new Map()
 for(const n of web)byURL.set(publicKey(n.url),n)
 for(const post of articles){
   const key=publicKey(post.url),old=byURL.get(key)
   byURL.set(key,old?{...post,...old,channel:post.channel,account:post.account,accountName:post.accountName||post.sourceName,date:post.date||old.date,also:[...new Set([...(old.also||[]),post.account])]}:post)
 }
 const day=i=>i.event||i.date||i.observed||''
 return [...byURL.values()].sort((a,b)=>day(b).localeCompare(day(a)))
}
export function defaults(){
 return {profile:{name:'',school:'',year:'2026',college:'',theme:'light',compact:false,notify:false,newsAlert:false,goal:0,appearance:'panorama',weekOne:'2026-08-24',lastDate:'2026-12-15',periods:periods.map(p=>[...p]),exclusions:[],shortcuts:['timetable','rooms','bus','sports','library','print','mail','power'],interests:[],followed:[],weather:true},
 syncLink:null,hubOrigin:'',hubCache:null,phoneNews:null,phoneAuto:false,events:[],grades:[],notes:[],bills:[],board:[],ratings:[],bus:[],tasks:[],notified:[],books:[],favs:[],read:[],archive:[],mailRules:{},importedMail:[],rooms:null,roomsInfo:null,history:[],tracks:[],applications:[],experiments:[],savedPapers:[],savedNews:[],checklist:[],recent:[],lastMap:'library',lastFrom:'gate',customLinks:[],alertedNews:[]}
}
const knownPosts=accountArticles(campus.news,seedMP.items)
export const db=defaults(), rt={
 date:today(),prevDay:today(),view:'home',tab:'',params:{},page:1,query:'',feed:mergeHeadlines(campus.news,knownPosts),webFeed:campus.news,mpRaw:seedMP.items,mpItems:knownPosts,mpStatus:null,school:null,feedInfo:null,weather:null,weatherFailed:false,
 mail:{available:false,auth:false,activity:''},localMail:[],backend:false,apiChecked:false,mode:'等待本机存储',papers:bibliography,online:navigator.onLine,
 mapId:'',mapFrom:'',service:null,pending:null,room:null,focus:null,homeGroup:'校园',mailFilter:'全部',mailQuery:'',mailType:'全部',newsFilter:'全部',filters:{},newsDate:'所有日期',drafts:{},newsLimit:25,
}
let database,channel
const dirty=new Set(),writing=new Map(),conflicts=new Set()
const bag='values',prefix='suat-one.v1.'
function transaction(mode){return database.transaction(bag,mode)}
const completed=tx=>new Promise((ok,no)=>{tx.oncomplete=()=>ok();tx.onerror=tx.onabort=()=>no(tx.error||new Error('storage'))})
const storageChange=detail=>window.dispatchEvent(new CustomEvent('suat-storage',{detail}))
async function read(keys){
 if(database){
  const t=transaction('readonly'),complete=completed(t)
  for(const k of keys){
   const req=t.objectStore(bag).get(k)
   req.onsuccess=()=>{if(req.result!==undefined&&!dirty.has(k)&&!writing.has(k))db[k]=req.result}
  }
  await complete
 }else{
  for(const k of keys){const text=localStorage.getItem(prefix+k);if(text!==null)db[k]=JSON.parse(text)}
 }
}
export async function load(){
 try{
  database=await new Promise((ok,no)=>{
   const req=indexedDB.open('SUAT-One',1)
   req.onupgradeneeded=()=>req.result.createObjectStore(bag)
   req.onsuccess=()=>ok(req.result);req.onerror=()=>no(req.error)
  })
  await read(Object.keys(db));rt.mode='本机数据库'
 }catch{
  database=null
  try{localStorage.setItem(prefix+'check','1');localStorage.removeItem(prefix+'check');await read(Object.keys(db));rt.mode='本机浏览器'}
  catch{rt.mode='临时会话';storageChange({error:'浏览器未开放本机存储，关闭前请导出备份。'})}
 }
 db.profile={...defaults().profile,...db.profile}
 if(rt.mode!=='临时会话'&&'BroadcastChannel' in window){
  try{
   channel=new BroadcastChannel('suat-one-data')
   channel.onmessage=async({data})=>{if(Array.isArray(data)){
     for(const key of data)if(dirty.has(key))conflicts.add(key)
     if(conflicts.size&&!rt.storageConflict){
      rt.storageConflict=true
      storageChange({error:'另一标签页已保存同类记录。请先备份此页的更改。'})
     }
     const safe=data.filter(k=>Object.hasOwn(db,k)&&!dirty.has(k)&&!writing.has(k))
     if(!safe.length)return
     try{await read(safe);storageChange({changed:true})}
     catch{storageChange({error:'未能读取其他标签页的更改，请检查本机存储。'})}
   }}
  }catch{}
 }
}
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
let queue=Promise.resolve()
export async function retryStorage(replace=false){
 await queue
 if(conflicts.size&&!replace)return false
 return dirty.size?enqueue([...dirty],replace):true
}
export function save(...keys){
 return enqueue(keys.length?[...new Set(keys)]:Object.keys(db),false)
}
function enqueue(names,replace){
 const snapshot=names.map(k=>[k,structuredClone(db[k])])
 for(const k of names)writing.set(k,(writing.get(k)||0)+1)
 async function write(){
  if(!replace&&names.some(k=>conflicts.has(k)))throw new Error('其他标签页已更改')
  if(database){
   const t=transaction('readwrite')
   for(const [k,v] of snapshot)t.objectStore(bag).put(v,k)
   await completed(t)
  }else{
   if(rt.mode==='临时会话')throw new Error('临时会话')
   saveFallback(snapshot)
  }
  for(const k of names){dirty.delete(k);conflicts.delete(k)}
  rt.storageConflict=conflicts.size>0
  if(rt.storageError&&!dirty.size){rt.storageError=false;storageChange({recovered:true})}
  window.dispatchEvent(new CustomEvent('suat-committed',{detail:names}))
  try{channel?.postMessage(names)}catch{/* The database commit already succeeded. */}
  return true
 }
 queue=queue.then(write,write).catch(()=>{
   for(const k of names)dirty.add(k)
   rt.storageError=true
   storageChange({error:rt.storageConflict?'有其他标签页已更改的记录。请先导出备份。':rt.mode==='临时会话'?'更改只在当前页面有效，离开前请先备份。':'本次更改未能写入本机。请先导出备份，再释放浏览器空间。'})
   return false
 }).finally(()=>{
   for(const k of names){
    const count=(writing.get(k)||1)-1
    if(count)writing.set(k,count);else writing.delete(k)
   }
 })
 return queue
}
export const persist=async()=>navigator.storage?.persist?.()
export function dataStat(){return {events:db.events.length,grades:db.grades.length,mail:db.importedMail.length,rooms:db.rooms?.rooms.length||0}}
export function fav(type,id){return db.favs.includes(type+':'+id)}
export function toggle(type,id){
 const key=type+':'+id,old=db.favs.includes(key)
 db.favs=old?db.favs.filter(k=>k!==key):[key,...db.favs]
 save('favs');return !old
}
export function changeSet(key,v){
 const has=db[key].includes(v)
 db[key]=has?db[key].filter(x=>x!==v):[v,...db[key]]
 save(key);return !has
}
export function mark(id){
 if(!db.read.includes(id)){db.read.unshift(id);db.read.length=Math.min(db.read.length,10000);save('read')}
}
export const onDevice=()=>!window.SUAT_PWA&&location.protocol==='http:'&&location.hostname==='127.0.0.1'
let session='',getting=null
export async function api(path,data,retry=true){
 if(!onDevice())throw new Error('此功能需要本机服务。请使用 Windows 启动入口。')
 if(!session){
  if(!getting)getting=fetch('/api/session',{headers:{'x-suat-client':'one'},cache:'no-store',signal:AbortSignal.timeout(6000)}).then(r=>r.json()).then(b=>{
   if(!b.key||b.service!=='SUAT One')throw new Error('服务不可用')
   session=b.key;rt.allowStop=b.allowStop
  }).finally(()=>getting=null)
  await getting
 }
 const r=await fetch('/api/'+path,{method:data===undefined?'GET':'POST',headers:{'x-suat-key':session,'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data),cache:'no-store',signal:AbortSignal.timeout(36000)})
 if(r.status===403&&retry){session='';return api(path,data,false)}
 const value=await r.json()
 if(!r.ok)throw new Error(value.error||'本机服务无法完成操作。')
 return value
}
let live,lastMail=-1,lastNews=-1,lastMP=-1,refreshing=false,retryLater=false
const update=(kind)=>window.dispatchEvent(new CustomEvent('suat-data',{detail:kind}))
export async function loadWeather(force=false){
 if(!rt.backend||(!force&&!db.profile.weather))return
 try{rt.weather=await api('weather');rt.weatherFailed=false}
 catch{rt.weatherFailed=true}
 update('weather')
}
export async function refresh(force=false){
 if(!onDevice()){rt.apiChecked=true;rt.backend=false;return}
 if(refreshing){retryLater=true;return}
 refreshing=true
 try{
  const {mail,feed,accounts,education,roomHistory,buses,alarms}=await api('status')
  rt.alarms=alarms||null
  rt.boardAvailable=!!buses
  rt.roomHistoryAvailable=!!roomHistory
  const mpChange=!!accounts&&lastMP!==accounts.rev,schoolChange=!!education&&rt.school?.rev!==education.rev
  rt.mpStatus=accounts||null;rt.school=education||null
  const startBackend=!rt.backend,feedChange=lastNews!==feed.rev||rt.feedInfo?.running!==feed.running,mailChange=lastMail!==mail.rev
  const first=!rt.backend
  rt.backend=true;rt.apiChecked=true
  rt.mail=mail;rt.feedInfo=feed
  if(first||force||lastMail!==mail.rev){
    const list=await api('mail')
    rt.localMail=list.items;lastMail=list.rev
  }
  if(first||force||lastNews!==feed.rev){
    const news=await api('news')
    rt.webFeed=news.items;rt.feedInfo=news.feed;lastNews=news.feed.rev
  }
  if(accounts&&(first||force||mpChange)){
    const mp=await api('accounts')
    rt.mpRaw=mp.items;rt.mpStatus=mp.status;lastMP=mp.status.rev
  }
  if(first||force||feedChange||mpChange){
    rt.mpItems=accountArticles(rt.webFeed,rt.mpRaw)
    rt.feed=mergeHeadlines(rt.webFeed,rt.mpItems)
  }
  if(mpChange||schoolChange||first)window.dispatchEvent(new CustomEvent('suat-links'))
  if(first)loadWeather()
  if(!live&&'EventSource' in window){
   live=new EventSource('/api/live')
   live.onmessage=e=>{try{const m=JSON.parse(e.data);if(m.domain==='feed-progress'){if(rt.feedInfo)rt.feedInfo.progress=m.seq;update('progress')}else refresh()}catch{}}
   live.onerror=()=>{live?.close();live=null}
  }
  update(startBackend?'connect':mailChange?'mail':feedChange||mpChange?'sync':'status')
 }catch{
  const wasRunning=rt.backend||!rt.apiChecked
  rt.apiChecked=true;rt.backend=false;rt.school=null;rt.mpStatus=null;rt.roomHistoryAvailable=false;rt.boardAvailable=false
  if(wasRunning)window.dispatchEvent(new CustomEvent('suat-links'))
  live?.close();live=null;if(wasRunning)update('offline')
 }finally{
  refreshing=false
  if(retryLater){retryLater=false;setTimeout(()=>refresh(),200)}
 }
}
export function initSync(){
 refresh()
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh(true)})
 window.addEventListener('online',()=>{rt.online=true;refresh(true);loadWeather()})
 window.addEventListener('offline',()=>{rt.online=false;update('offline')})
 if(!onDevice())return
 setInterval(()=>{if(!document.hidden)refresh()},45000)
 setInterval(()=>{if((rt.mail?.activity||rt.mail?.imap?.activity)&&rt.backend&&!document.hidden)refresh()},1400)
 setInterval(()=>{if(!document.hidden)loadWeather()},1800000)
}
