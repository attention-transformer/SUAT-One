// Loaded only in the signed client. Local web tools and native views share a
// single on-device database. No raw email, login, service ticket or pairing code
// goes into the native summary or the widget payload.
import {db,rt} from './state.mjs'
import {today,validDate,when} from './domain.mjs'
import {go,emit,close,closeAll,ask,topModal,safeURL,toast} from './ui.mjs'
import {syncNow,cloud,publicRefresh,directNews,remote} from './sync-manager.mjs'
import {prioritized} from './news-focus.mjs'
import {toICS} from './imports.mjs'
import {schoolResult} from './phone-school.mjs'
import {receiveBoard} from './phone-board.mjs'
import {preferredStop,preferredLine} from './live-bus.mjs'
const bridge=payload=>window.DailyChannel?.postMessage(JSON.stringify(payload))
import {mobileData} from './mobile-data.mjs'
function report(){
 const data=mobileData(db)
 const stamp=cloud.last||db.syncLink?.at
 const sync=!db.syncLink?'未连接':cloud.problem?'请核对冲突':cloud.error?'稍后重试':db.syncLink.paused?'已暂停':cloud.off?'等待联网':stamp?'已连接':'正在同步'
 const news=prioritized(rt.feed,db.profile,db.read).slice(0,12).map(({id,title,sourceName,date,event})=>({id,title,sourceName,date:event||date,read:db.read.includes('news:'+id)}))
 const f=rt.feedInfo
 const direct=directNews()
 const newsStatus=f?.running?'正在检查 '+f.progress+' / '+f.progressTotal:remote.error||f?.lastError||(!direct?'移动服务 · '+(f?.checked?when(f.checked):'连接中'):f?.checked?(f.reports||[]).filter(x=>x.count).length+' / '+f.count+' 个来源有内容 · '+when(f.checked):'无需连接电脑，建议使用无线网络')
 bridge({type:'data',news,newsStatus,direct,...data,day:today(),sync,mode:rt.mode,station:preferredStop(),line:preferredLine(),unread:rt.feed.filter(n=>n.date===today()&&!db.read.includes('news:'+n.id)).length})
}
export function launchPhone(){
 if(!window.SUAT_NATIVE||!window.DailyChannel)return
 // Do not poll until the native page transition has made the board visible.
 // Otherwise the first request is rejected as busy for an entire refresh cycle.
 window.suatBoardShown=false
 let timer,routeSerial,confirming=false
 // Track only whether the user edited a sheet. Never copy form contents to
 // native code. Read-only panels can close without a redundant confirmation.
 const editors=new Set('addTrack bill budget cityPlan creditGoal customLink dormRepair editLead editPost eventEditor grade interests laundry mailTypeEditor parseNotice profileEdit readReservation recordBus reserveReminder selfCheck shortcuts splitUtilities termEditor'.split(' '))
 const changed=new WeakSet()
 const mark=e=>{
  const target=e.target,form=target.closest('form[data-form]'),sheet=form?.closest('dialog[open]')
  if(sheet&&editors.has(form.dataset.form)&&target.type!=='search')changed.add(sheet)
 }
 for(const name of ['input','change'])document.addEventListener(name,mark,true)
 async function leave(all=false){
  const sheet=topModal()
  if(!sheet){bridge({type:'home'});return}
  if(confirming){if(!all)close();return}
  const active=all?[...document.querySelectorAll('dialog[open]')]:[sheet]
  if(active.some(d=>changed.has(d))){
   confirming=true
   const ok=await ask('放弃未保存的修改？','取消可继续编辑，已保存的记录不会受影响。','放弃修改',true)
   confirming=false
   if(!ok||topModal()!==sheet)return
  }
  if(all){closeAll();bridge({type:'home'})}
  else close()
 }
 document.addEventListener('cancel',e=>{
  if(e.target===topModal()&&changed.has(e.target)){e.preventDefault();leave()}
 },true)
 document.addEventListener('click',e=>{
  const current=topModal()
  if(!current||!changed.has(current))return
  if(e.target===current||e.target.closest('.dialog-head [data-act="close"]')){
   e.stopImmediatePropagation();e.preventDefault();leave()
  }
 },true)
 const reportSoon=()=>{clearTimeout(timer);timer=setTimeout(report,100)}
 for(const name of ['suat-committed','suat-storage','suat-sync-state','suat-data'])window.addEventListener(name,reportSoon)
 document.addEventListener('click',ev=>{
  const link=ev.target.closest('a[target=_blank]')
  if(!link)return
  const url=safeURL(link.href)
  if(!url)return
  ev.preventDefault();bridge({type:'open',url})
 },true)
 window.suatPhone=async cmd=>{
  if(cmd.type==='education'){schoolResult(cmd.result);return}
  if(cmd.type==='board'){receiveBoard(cmd);return}
  if(cmd.type==='foreground'){window.suatAppActive=cmd.active!==false;window.suatBoardShown=!!cmd.shown;window.dispatchEvent(new Event('suat-board-focus'));return}
  if(cmd.type==='calendar'){
   const event=db.events.find(v=>v.id===cmd.event)
   if(event)await sendDocument('深理日常-'+event.date+'.ics',new Blob([toICS([event])],{type:'text/calendar;charset=utf-8'}))
   return
  }
  if(cmd.type==='snapshot'){report();return}
  if(cmd.type==='notify'){toast(cmd.message);return}
  if(cmd.type==='back'||cmd.type==='dismiss')return leave(cmd.type==='dismiss')
  if(cmd.type==='refresh'){
   await Promise.allSettled([db.syncLink&&!db.syncLink.paused&&!cloud.busy?syncNow():null,publicRefresh(!!cmd.news||!directNews())])
   report();return
  }
  if(cmd.type!=='route'||typeof cmd.route!=='string'||!/^([a-z]+)(\/[a-z]+)?$/.test(cmd.route))return
  routeSerial=cmd.serial
  const date=validDate(cmd.date)?cmd.date:''
  go(cmd.route+(date?'?date='+date:''))
  setTimeout(()=>{
   if(routeSerial!==cmd.serial)return
   // Acknowledge after the new view has rendered, including its sheet if any.
   requestAnimationFrame(()=>requestAnimationFrame(()=>bridge({type:'routeReady',serial:cmd.serial})))
   if(cmd.news&&rt.feed.some(v=>v.id===cmd.news))return emit('news',cmd.news)
   if(cmd.import)return emit('import',['课程','考试','成绩'].includes(cmd.import)?cmd.import:'课程')
   if(['search','interests','sports','phoneNews','education'].includes(cmd.action))return emit(cmd.action)
   if(cmd.event&&db.events.some(v=>v.id===cmd.event))emit('event',cmd.event)
   else if(cmd.add)emit('new','',date?{date,kind:'待办'}:{kind:'待办'})
  },90)
 }
 report()
}
export async function sendDocument(name,blob){
 try{
  if(blob.size>32*1024*1024)throw Error('手机单次导出上限为 32 MB，请减少备份范围。')
  const reader=new FileReader()
  reader.onload=()=>bridge({type:'document',name,content:String(reader.result).split(',')[1]})
  reader.onerror=()=>toast('无法准备导出文件。')
  reader.readAsDataURL(blob)
 }catch(e){toast(e.message)}
}
