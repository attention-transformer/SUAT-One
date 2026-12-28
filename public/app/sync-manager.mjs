import {db,rt,save,mergeHeadlines,onDevice} from './state.mjs'
import {dueFeeds,pullPhone} from './phone-feed.mjs'
import {campus} from './data.mjs'
import {validDate,validTime} from './domain.mjs'
import seed from '../data/mp-headlines.json' with {type:'json'}
import accounts from '../data/accounts.json' with {type:'json'}
import {accountArticles,publicKey} from './mp-issues.mjs'
import {syncOrigin,syncKeys,portable,reconcile,applySync,emptySync,newVault,readVault,saveVault,removeVault,request} from './sync-core.mjs'
const emit=type=>window.dispatchEvent(new CustomEvent('suat-data',{detail:type}))
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
export const cloud={busy:false,error:'',problem:null,last:0,off:!navigator.onLine}
export const remote={busy:false,error:'',info:null,origin:'',last:0}
export const gateway=()=>db.hubOrigin==='-'?'':db.hubOrigin||((window.SUAT_HOSTED&&!onDevice())?location.origin:'')
const warn=e=>e.name==='TypeError'||e.name==='TimeoutError'||e.name==='AbortError'?'连接暂时中断，已保留本机记录。':e.message||'操作未成功，已保留本机记录。'
const publish=()=>window.dispatchEvent(new CustomEvent('suat-sync-state'))
function requireStorage(){
 if(rt.mode!=='本机数据库'||rt.storageError||rt.storageConflict)throw Error('需要可写的本机数据库。请先备份，并恢复浏览器存储。')
}
function overview(origin,info){
 if(info?.schema!==2||info.service!=='SUAT Hub'||typeof info.buses!=='boolean'||typeof info.private!=='boolean')throw Error('未识别到深理日常移动服务。')
 return {origin,info}
}
export async function checkGateway(address){
 const origin=syncOrigin(address)
 return overview(origin,await request(origin,'status'))
}
const cleanString=(s,n=200)=>typeof s==='string'?s.trim().slice(0,n):''
const sources=new Map([...campus.feeds,{id:'book',title:'万事通简报',url:'https://suat-handbook.netlify.app/briefing'}].map(v=>[v.id,v]))
const publishers=new Map(accounts.map(v=>[v.id,v.name]))
const allowURL=raw=>{
 try{
  const u=new URL(raw)
  if(u.protocol!=='https:'||u.port||u.username||u.password||u.href.length>1000||!/(^|\.)(suat-sz\.edu\.cn|siat\.ac\.cn|mp\.weixin\.qq\.com|suat-handbook\.netlify\.app)$/.test(u.hostname))return ''
  if(u.hostname==='mp.weixin.qq.com')return /^\/s(?:\/[\w-]{6,120})?$/.test(u.pathname)?publicKey(u.href):''
  return u.href
 }catch{return ''}
}
const date=v=>typeof v==='string'&&validDate(v)?v:''
const time=v=>typeof v==='string'&&validTime(v)?v:''
function cleanItem(x,article=false){
 const src=article?publishers.get(x?.account):sources.get(x?.source)
 if(!src||typeof x.id!=='string'||!/^[\w.-]{1,96}$/.test(x.id))return null
 const url=allowURL(x.url),title=cleanString(x.title)
 if(!title||!url||article&&!url.startsWith('https://mp.weixin.qq.com/s'))return null
 const common={id:x.id,title,url,source:article?x.account:src.id,sourceName:article?src:src.title,group:cleanString(x.group,20),date:date(x.date),event:date(x.event),time:time(x.time),end:time(x.end),location:cleanString(x.location)}
 if(article)return {...common,account:x.account,channel:'team',observed:date(x.observed),expires:date(x.expires),timing:cleanString(x.timing,100)}
 return {...common,weekly:x.weekly===true,also:Array.isArray(x.also)?x.also.filter(s=>sources.has(s)).slice(0,100):[],originals:Array.isArray(x.originals)?x.originals.map(allowURL).filter(s=>s.startsWith('https://mp.weixin.qq.com/s')).slice(0,32):[]}
}
export function sanitizePublic(data){
 if(data?.kind!=='suat-public/2'||!Array.isArray(data.items)||data.items.length>6000||!Array.isArray(data.articles)||data.articles.length>3000||!Array.isArray(data.reports)||data.reports.length>240)throw Error('公开目录格式有变化，已保留之前的内容。')
 const items=data.items.map(v=>cleanItem(v)).filter(Boolean),articles=data.articles.map(v=>cleanItem(v,true)).filter(Boolean)
 if(!items.length)throw Error('没有可核实的公开条目，已保留之前的内容。')
 const stamp=x=>Number.isSafeInteger(x)&&x>0&&x<Date.now()+300000?x:0
 const reports=data.reports.filter(x=>sources.has(x?.id)).map(x=>({...sources.get(x.id),count:Number.isInteger(x.count)&&x.count>0?Math.min(x.count,5000):0,reason:cleanString(x.reason,110),checked:stamp(x.checked),success:stamp(x.success),fresh:Number.isInteger(x.fresh)&&x.fresh>=0&&x.fresh<=x.count?x.fresh:0}))
 return {items,articles,reports,checked:stamp(data.checked),success:stamp(data.success),teamAt:stamp(data.team?.checked),tag:typeof data.tag==='string'&&/^"[a-f0-9]{20}"$/.test(data.tag)?data.tag:''}
}
export function applyPublic(data){
 if(onDevice()&&rt.backend)return
 const snapshot=data||{items:campus.news,articles:seed.items}
 const merged=(a,b)=>[...new Map([...a,...b].map(v=>[publicKey(v.url),v])).values()]
 rt.webFeed=merged(campus.news,snapshot.items)
 rt.mpRaw=merged(seed.items,snapshot.articles)
 rt.mpItems=accountArticles(rt.webFeed,rt.mpRaw)
 rt.feed=mergeHeadlines(rt.webFeed,rt.mpItems)
 rt.feedInfo=data?{checked:data.checked,success:data.success,reports:data.reports,count:sources.size,remote:true,direct:!!data.direct}:null
}
const visibleApp=()=>window.SUAT_NATIVE?window.suatAppActive!==false:!document.hidden
export const directNews=()=>!!window.SUAT_NATIVE&&!gateway()
let runningFeed
export function pauseSources(){
 runningFeed?.abort()
}
export async function directRefresh(force=false,incomplete=false){
 if(!directNews()||remote.busy||!force&&!db.phoneAuto||!visibleApp())return false
 const queue=dueFeeds(campus.feeds,db.phoneNews,Date.now(),force,incomplete)
 if(!queue.length)return false
 if(!navigator.onLine){
  if(force)throw Error('暂时没有网络，仍可查看本机消息。')
  return false
 }
 const controller=new AbortController()
 runningFeed=controller;remote.busy=true;remote.error=''
 const info={...rt.feedInfo,direct:true,remote:true,running:true,count:sources.size,progress:0,progressTotal:queue.length,lastError:''}
 rt.feedInfo=info
 publish();emit('connect')
 try{
  const result=await pullPhone({queue,previous:db.phoneNews,seed:campus.news,signal:controller.signal,progress:n=>{info.progress=n;emit('progress')}})
  if(!result||!directNews())return false
  const cache=sanitizePublic({...result,items:result.items.length?result.items:campus.news})
  // Only locally derived bookkeeping is used to delay retries.
  const history=new Map(result.reports.map(row=>[row.id,row]))
  for(const row of cache.reports)row.failures=history.get(row.id)?.failures||0
  const read=new Set(result.items.filter(x=>x.source==='book'&&x.readDetail).map(x=>x.id))
  for(const item of cache.items)if(read.has(item.id))item.readDetail=true
  cache.direct=true
  db.phoneNews=cache
  if(rt.mode!=='本机数据库'||!await save('phoneNews'))remote.error='更新只在本次打开时有效，请检查本机空间。'
  else if(!result.total)remote.error='本次未读到新目录，保留上次可用的消息。'
  return !!result.total
 }catch(e){remote.error='本次未能完成更新，仍可查看上次保存的消息。';if(force)throw Error(remote.error);return false}
 finally{
  if(directNews()){
   applyPublic(db.phoneNews)
   if(remote.error||controller.signal.aborted){
    rt.feedInfo={...rt.feedInfo,count:sources.size,direct:true,remote:true,lastError:remote.error||'已暂停，保留已完成的栏目。'}
   }
  }
  runningFeed=null;remote.busy=false;publish();emit('connect')
 }
}
export async function publicRefresh(force=false,from=''){
 if(!from&&directNews())return directRefresh(force)
 const origin=from?syncOrigin(from):gateway()
 if(!origin||remote.busy||!force&&Date.now()-remote.last<600000)return false
 remote.busy=true;remote.error='';publish()
 try{
  const {info}=await checkGateway(origin)
  const tag=db.hubCache?.origin===origin?db.hubCache.tag:''
  let current=db.hubCache
  if(!(onDevice()&&rt.backend)&&(!tag||tag!==info.tag)){
   const value=await request(origin,'campus',null,null,{tag})
   if(!value.unchanged)current={...sanitizePublic(value),origin}
  }
  if(!from&&origin!==gateway())return false
  if(from)db.hubOrigin=origin
  remote.info=info;remote.origin=origin;remote.last=Date.now()
  if(current?.origin===origin&&db.hubCache!==current){
   db.hubCache=current
   if(rt.mode==='本机数据库')await save('hubCache')
  }
  if(from)await save('hubOrigin')
  if(current?.origin===origin)applyPublic(current)
  emit('connect')
  return true
 }catch(e){remote.error=warn(e);if(force)throw Error(remote.error);return false}
 finally{remote.busy=false;publish()}
}
export async function disconnectPublic(){
 db.hubOrigin='-';db.hubCache=null
 await save('hubOrigin','hubCache')
 Object.assign(remote,{error:'',info:null,origin:'',last:0})
 applyPublic(directNews()?db.phoneNews:null);publish();emit('connect')
}
export const hubBoards=()=>!!gateway()&&remote.origin===gateway()&&remote.info?.buses===true
export const hubArrival=q=>request(gateway(),'bus',q)
let pending,timer,attempt=0,autoStart=false
function alive(session){
 if(session!==db.syncLink)throw Error('本机连接状态有变化，请重新检查。')
 requireStorage()
}
async function commit(link,changes=null){
 const update=changes?{...applySync(changes,db),syncLink:link}:{syncLink:link}
 const old=Object.fromEntries(Object.keys(update).map(k=>[k,db[k]]))
 Object.assign(db,update)
 if(!await save(...Object.keys(update))){Object.assign(db,old);throw Error('本机存储失败，请先导出备份。')}
 cloud.problem=null;cloud.last=Date.now();cloud.error='';attempt=0
 if(changes)emit('shared')
}
function guarded(fn){
 if(cloud.busy)throw Error('同步正在进行，请稍候。')
 cloud.busy=true;cloud.error='';publish()
 const run=async()=>{
   try{requireStorage();return await fn()}
   catch(e){cloud.error=warn(e);attempt++;throw Error(cloud.error)}
   finally{cloud.busy=false;publish()}
 }
 return navigator.locks?.request?navigator.locks.request('suat-sync',run):run()
}
export function connectNew(origin,ticket){
 return guarded(async()=>{
  if(db.syncLink)throw Error('请先断开当前设备。')
  const link=await newVault(origin,ticket,db)
  if(db.syncLink)throw Error('其他页面已连接。')
  await commit(link)
  if(!same(link.base,portable(db)))schedule()
  return link.info
 })
}
export function previewJoin(info){
 return guarded(async()=>{
  if(db.syncLink)throw Error('请先断开当前设备。')
  const {revision,data}=await readVault(info)
  const current=portable(db),result=reconcile(emptySync(),current,data)
  return {info,revision,data,current,...result}
 })
}
export function commitJoin(plan,decisions){
 return guarded(async()=>{
  if(db.syncLink||!same(plan.current,portable(db)))throw Error('本机记录有变动，请重新核对。')
  const result=reconcile(emptySync(),plan.current,plan.data,decisions)
  if(result.conflicts.length)throw Error('请逐项选择冲突记录。')
  const newer=await readVault(plan.info,plan.revision)
  if(newer.data||db.syncLink||!same(plan.current,portable(db)))throw Error('同步记录刚刚发生变化，请重新连接核对。')
  // Record the server snapshot first. A failed or interrupted upload will retry
  // from the actual acknowledged version, preserving previously local changes.
  await commit({info:plan.info,base:plan.data,revision:plan.revision,at:Date.now(),paused:false},result.merged)
  if(result.remoteChanged)schedule(300)
 })
}
export function syncNow(resolve=null){
 return guarded(async()=>{
  const session=db.syncLink
  if(!session||session.paused)throw Error('请先恢复同步。')
  const {info,base}=session
  for(let i=0;i<3;i++){
   const current=portable(db)
   const result=await readVault(info,session.revision)
   alive(session)
   if(!same(current,portable(db)))continue
   const incoming=result.data||base
   const chosen=resolve&&cloud.problem&&cloud.problem.revision===result.revision&&same(current,cloud.problem.local)?resolve:{}
   const plan=reconcile(base,current,incoming,chosen)
   if(plan.conflicts.length){
    cloud.problem={conflicts:plan.conflicts,local:current,revision:result.revision}
    return false
   }
   let revision=result.revision
   if(plan.remoteChanged){
    try{revision=await saveVault(info,revision,plan.merged)}
    catch(e){if(e.status===409)continue;throw e}
    alive(session)
   }
   if(!same(current,portable(db)))continue
   if(plan.localChanged||revision!==session.revision)await commit({...session,at:Date.now(),revision,base:plan.merged},plan.localChanged?plan.merged:null)
   else{cloud.problem=null;cloud.last=Date.now();attempt=0}
   return true
  }
  throw Error('其他页面正保存新内容，稍后将重新合并。')
 })
}
export function pauseSync(paused){
 return guarded(async()=>{
  if(!db.syncLink)throw Error('已断开。')
  await commit({...db.syncLink,paused})
  if(!paused)schedule(50)
 })
}
export function detach(erase=false){
 return guarded(async()=>{
  const link=db.syncLink
  if(!link)return
  if(erase)await removeVault(link.info,link.revision)
  alive(link)
  await commit(null)
 })
}
function schedule(delay=1300){
 clearTimeout(timer)
 timer=setTimeout(runAuto,delay)
}
function runAuto(){
 if(document.hidden||!navigator.onLine||!db.syncLink||db.syncLink.paused||cloud.problem||rt.storageError)return
 if(cloud.busy||document.querySelector('dialog[open]')||document.activeElement?.matches('input,select,textarea')){schedule(4300);return}
 pending=syncNow().catch(()=>schedule(Math.min(300000,8000*2**Math.min(attempt,5)))).finally(()=>{pending=null})
}
export function startDevices(){
 if(autoStart)return
 autoStart=true
 if(directNews()&&db.phoneNews){applyPublic(db.phoneNews);emit('connect')}
 if(db.hubCache?.origin===gateway()&&gateway()){applyPublic(db.hubCache);emit('connect')}
 window.addEventListener('suat-committed',({detail})=>{if(!detail.includes('syncLink')&&detail.some(k=>syncKeys.includes(k)))schedule()})
 const wake=()=>{
  cloud.off=!navigator.onLine;publish()
  if(!visibleApp()||cloud.off)pauseSources()
  if(visibleApp()&&navigator.onLine){publicRefresh();schedule(350)}
 }
 window.addEventListener('suat-board-focus',wake)
 window.addEventListener('online',wake)
 window.addEventListener('offline',wake)
 document.addEventListener('visibilitychange',wake)
 setInterval(()=>{if(!cloud.busy&&Date.now()-cloud.last>Math.min(300000,55000*2**Math.min(attempt,3)))wake()},60000)
 wake()
}
