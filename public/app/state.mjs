import {createStorage} from './storage.mjs'
import {today} from './domain.mjs'
import {campus,periods,bibliography,checklist} from './data.mjs'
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
 mail:{available:false,auth:false,activity:''},localMail:[],sources:{},backend:false,apiChecked:false,mode:'等待本机存储',papers:bibliography,online:navigator.onLine,
 mapId:'',mapFrom:'',service:null,pending:null,room:null,focus:null,homeGroup:'校园',mailFilter:'全部',mailQuery:'',mailType:'全部',newsFilter:'全部',filters:{},newsDate:'所有日期',drafts:{},newsLimit:25,
}
const storage=createStorage(db,rt)
export const {save,retryStorage,changeEvents,checkpoint,replaceRecords}=storage
// For forms and destructive operations keep the old values visible until
// the write commits. In contrast, save() retains recoverable local drafts.
export async function commit(values,guard=checkpoint()){
 const result=await replaceRecords(values,guard)
 if(result.values)return
 if(result.reason==='pending')throw Error('本页还有未写入的修改，请先备份并重试保存。')
 if(result.reason==='stale')throw Error('记录已变化。原记录仍在，请重新核对后再保存。')
 throw Error('更改未保存。原记录仍在，请检查本机空间后重试。')
}
export const updateProfile=(changes,guard)=>commit({profile:{...db.profile,...changes}},guard)
export async function load(){
 await storage.load(checklist.length)
 db.profile={...defaults().profile,...db.profile}
}
export const persist=async()=>navigator.storage?.persist?.()
export function dataStat(){return {events:db.events.length,grades:db.grades.length,mail:db.importedMail.length,rooms:db.rooms?.rooms.length||0}}
export function fav(type,id){return db.favs.includes(type+':'+id)}
export function toggle(type,id){
 const key=type+':'+id,old=db.favs.includes(key)
 const prior={favs:db.favs}
 // Save a live article or paper with its bookmark in the same transaction.
 const field=type==='news'?'savedNews':type==='paper'?'savedPapers':''
 if(field){
  prior[field]=db[field]
  const item=!old&&(type==='news'?rt.feed.find(p=>p.id===id):
   db.savedPapers.find(p=>p.id===id)||bibliography.items.find(p=>p.id===id)||rt.papers.items.find(p=>p.id===id))
  db[field]=db[field].filter(p=>p.id!==id)
  if(item)db[field].unshift(item)
 }
 db.favs=old?db.favs.filter(k=>k!==key):[key,...db.favs]
 return {yes:!old,prior,written:save(...Object.keys(prior))}
}
export function changeSet(key,v){
 const before=db[key],has=before.includes(v)
 db[key]=has?before.filter(x=>x!==v):[v,...before]
 if(key==='checklist')storage.rememberChecks(before)
 save(key);return !has
}
export function mark(id){
 if(!db.read.includes(id)){db.read=[id,...db.read.slice(0,9999)];save('read')}
}
export const onDevice=()=>!window.SUAT_PWA&&location.protocol==='http:'&&location.hostname==='127.0.0.1'
let session='',getting=null,sessionChanged=false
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
 if(r.status===403&&retry){session='';sessionChanged=true;return api(path,data,false)}
 const value=await r.json()
 if(!r.ok)throw new Error(value.error||'本机服务无法完成操作。')
 return value
}
let live,lastMail=-1,lastNews=-1,lastMP=-1,refreshing=false,retryLater=false
const update=(kind)=>window.dispatchEvent(new CustomEvent('suat-data',{detail:kind}))
// Keep the last successful data from each independent reader. Failure of the
// status endpoint is the only signal here that the local service is offline.
async function readSource(name,apply){
 const s=rt.sources[name]??={}
 const recovering=!!s.failed
 try{
  const value=await api(name)
  apply(value)
  s.updated=Date.now();s.failed=false
  return true
 }catch{
  s.failed=true
  return false
 }finally{
  if(s.failed||recovering)update('sources')
 }
}
export async function loadWeather(force=false){
 if(!rt.backend||(!force&&!db.profile.weather))return
 const ok=await readSource('weather',value=>{
  if(!value?.current||!Array.isArray(value.daily?.time))throw Error()
  if(db.profile.weather||force)rt.weather=value
 })
 rt.weatherFailed=!ok
 update('weather')
}
function connectEvents(){
 if(live||!('EventSource' in window))return
 try{
  live=new EventSource('/api/live')
  live.onmessage=e=>{
   try{
    const m=JSON.parse(e.data)
    if(m.domain==='feed-progress'){
     if(rt.feedInfo)rt.feedInfo.progress=m.seq
     update('progress')
    }else refresh()
   }catch{}
  }
  live.onerror=()=>{live?.close();live=null}
 }catch{/* The existing visibility checks and timer still refresh data. */}
}
async function checkSources(force){
 let status
 const ok=await readSource('status',s=>{
  if(s?.mail?.rev==null||s.feed?.rev==null)throw Error()
  status=s
 })
 const first=!rt.backend||sessionChanged,notify=rt.backend||!rt.apiChecked
 rt.apiChecked=true
 if(!ok){
  rt.backend=false;rt.school=null;rt.mpStatus=null;rt.roomHistoryAvailable=false;rt.boardAvailable=false
  live?.close();live=null
  if(notify){window.dispatchEvent(new CustomEvent('suat-links'));update('offline')}
  return
 }
 const {mail,feed,accounts,education,roomHistory,buses,alarms}=status
 const restarted=sessionChanged
 sessionChanged=false
 const schoolChanged=rt.school?.rev!==education?.rev
 const mpChanged=rt.mpStatus?.rev!==accounts?.rev
 const busyChanged=rt.feedInfo?.running!==feed.running
 // A confirmed withdrawal must also remove private content if /mail fails.
 const cleared=rt.localMail.length>0&&(
  restarted||Number(mail.count)+Number(mail.imap?.count||0)===0||
  rt.mail.imap?.active&&!mail.imap?.active||rt.mail.auth&&!mail.auth)
 if(cleared){rt.localMail=[];lastMail=-1}
 rt.serviceVersion={version:status.version,build:status.build}
 Object.assign(rt,{backend:true,mail,feedInfo:feed,mpStatus:accounts||null,school:education||null,
  alarms:alarms||null,roomHistoryAvailable:!!roomHistory,boardAvailable:!!buses})
 if(cleared)update('withdraw')
 if(mpChanged||schoolChanged||first)window.dispatchEvent(new CustomEvent('suat-links'))
 connectEvents()
 // Fast readers paint together. A slow reader does not hide a working login.
 let announced=false
 const early=first&&setTimeout(()=>{announced=true;update('connect')},150)
 if(first&&db.profile.weather)loadWeather()
 const should=(k,changed)=>first||force===true||force===k||changed||(!force&&rt.sources[k]?.failed)
 const headlines=items=>Array.isArray(items)&&items.every(n=>typeof n?.url==='string'&&typeof n.title==='string')
 const jobs=[]
 let newMail=!!cleared,newHeadlines=false
 if(should('mail',lastMail!==mail.rev))jobs.push(readSource('mail',list=>{
  if(!Array.isArray(list?.items)||!list.items.every(m=>m&&typeof m==='object')||list.rev==null)throw Error()
  newMail=first||newMail||lastMail!==list.rev||rt.sources.mail.failed
  if(newMail)rt.localMail=list.items
  lastMail=list.rev
  if(announced&&newMail)update('mail')
 }))
 if(should('news',lastNews!==feed.rev))jobs.push(readSource('news',news=>{
  if(!headlines(news?.items)||news.feed?.rev==null)throw Error()
  newHeadlines=newHeadlines||first||lastNews!==news.feed.rev||rt.sources.news.failed
  rt.webFeed=news.items;rt.feedInfo=news.feed;lastNews=news.feed.rev
 }))
 if(accounts&&should('accounts',lastMP!==accounts.rev))jobs.push(readSource('accounts',mp=>{
  if(!headlines(mp?.items)||mp.status?.rev==null)throw Error()
  newHeadlines=newHeadlines||first||lastMP!==mp.status.rev||rt.sources.accounts.failed
  rt.mpRaw=mp.items;rt.mpStatus=mp.status;lastMP=mp.status.rev
 }))
 await Promise.all(jobs)
 if(early)clearTimeout(early)
 if(newHeadlines){
  rt.mpItems=accountArticles(rt.webFeed,rt.mpRaw)
  rt.feed=mergeHeadlines(rt.webFeed,rt.mpItems)
 }
 rt.headlinesChanged=newHeadlines
 update(first&&!announced?'connect':newMail&&!announced?'mail':newHeadlines||busyChanged?'sync':'status')
}
export async function refresh(force=false){
 if(!onDevice()){rt.apiChecked=true;rt.backend=false;return}
 if(refreshing){
  retryLater=force||retryLater||'pending'
  return refreshing
 }
 refreshing=checkSources(force)
 try{await refreshing}
 finally{
  refreshing=false
  if(retryLater){
   const next=retryLater
   retryLater=false
   setTimeout(()=>refresh(next==='pending'?false:next),200)
  }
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
