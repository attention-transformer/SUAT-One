import {db,rt,api,save,onDevice} from './state.mjs'
import {eventStart,when} from './domain.mjs'
import {btn,note,hint,dialog,ask,close,toast,register,render,section,status,esc} from './ui.mjs'
// Deliberately outside the portable profile. Another browser cannot inherit this opt-in.
const marker='suat-one.alarm.browser'
function device(){
 try{return onDevice()&&localStorage.getItem(marker)||''}catch{return ''}
}
function reset(){
 try{localStorage.removeItem(marker)}catch{}
 rt.alarmWarning=''
}
function times(){
 const now=Date.now()
 const list=db.events.filter(e=>!e.done&&e.start&&e.lead>=0).map(e=>eventStart(e)-e.lead*60000).filter(t=>Number.isSafeInteger(t)&&t>now).sort((a,b)=>a-b)
 if(list.length>5000)throw Error('待提醒日程超过 5000 条，请先精简记录。')
 return list
}
export const nativeActive=()=>rt.backend&&!!device()&&rt.alarms?.enabled&&!rt.alarms.problem&&!rt.alarmWarning
export const alarmSummary=()=>nativeActive()?'Windows 后台提醒 · 待提醒 '+rt.alarms.count+' 项':rt.alarmWarning||rt.alarms?.problem|| (db.profile.notify?'已启用浏览器通知':'当前仅在页面内提示')
let sync=Promise.resolve()
function updateQueue(){
 if(!device()||!rt.backend||!rt.alarms?.supported||rt.storageError)return Promise.resolve()
 sync=sync.then(async()=>{
  const owner=device()
  if(!owner)return
  if(!rt.alarms?.enabled){reset();return}
  try{
   const result=await api('alarms',{mode:'sync',device:owner,times:times()})
   if(owner===device()){rt.alarms=result;rt.alarmWarning=''}
  }catch(e){
   if(owner!==device())return
   if(e.message?.includes('切换浏览器'))reset()
   rt.alarmWarning='后台提醒未更新，请在日程提醒中重新开启。'
   toast(rt.alarmWarning,'warn')
  }
 })
 return sync
}
window.addEventListener('suat-committed',e=>{if(e.detail.includes('events'))updateQueue()})
window.addEventListener('suat-data',e=>{if(e.detail==='connect')updateQueue()})
export async function clearReminders(){
 if(!device())return
 await sync
 if(rt.alarms?.enabled||!rt.backend){
  try{rt.alarms=await api('alarms',{mode:'disable',device:device(),consent:true})}
  catch{toast('本机提醒暂时无法取消，请打开服务后在日程提醒中清除。','warn')}
 }
 reset()
}
export async function browserTip(text){
 if(!db.profile.notify||nativeActive()||!('Notification' in window)||Notification.permission!=='granted')return
 const details={body:text,tag:'suat-one-reminder'}
 try{
  if(window.SUAT_PWA&&navigator.serviceWorker){
    const worker=await navigator.serviceWorker.getRegistration()
    if(worker?.active&&worker.showNotification){await worker.showNotification('深理日常',details);return}
  }
  new Notification('深理日常',details)
 }catch{toast('未能显示系统通知，请检查浏览器权限。','warn')}
}
function settings(){
 const s=rt.alarms,supported='Notification' in window,local=rt.backend&&s?.supported
 const mine=s?.enabled&&!!device()
 const last=s?.last?'上次提交给系统 '+when(s.last)+'。':''
 const upcoming=db.events.filter(e=>!e.done&&e.start&&e.lead>=0&&eventStart(e)-e.lead*60000>Date.now()).sort((a,b)=>(eventStart(a)-a.lead*60000)-(eventStart(b)-b.lead*60000))
 const first=upcoming[0]
 dialog('日程提醒',
  (first?hint('下一次提醒　'+when(eventStart(first)-first.lead*60000)+'　'+first.title,'AlarmClock'):note('在有开始时间的日程里选择提前多久提醒。'))+
  (local?section('Windows 后台提醒',status(mine?'已开启':s.enabled?'其他浏览器已开启':'未开启',mine?'jade':''),'h3')+
    note(mine?'还有 '+s.count+' 项提醒。'+last+'关闭页面后仍可提醒，请保持本机服务运行。':'关闭网页后由本机服务提醒。只保存提醒时刻和随机设备编号，系统通知只显示条数。')+
    ((rt.alarmWarning||s.problem)?hint(rt.alarmWarning||s.problem,'TriangleAlert','warn'):'')+
    `<div class="mini-actions">${!mine||rt.alarmWarning?btn(s.enabled?'改用此浏览器':'开启后台提醒','alarmMode','enable','AlarmClock','btn primary'):btn('发送测试提醒','alarmMode','test','Bell')}${s.enabled?btn('关闭并清除','alarmMode','disable','','link'):''}</div>`:'')+
  section('浏览器通知',status(db.profile.notify?'已开启':'未开启'),'h3')+
  note(supported?'页面运行时可以显示日程名称和时间。'+(mine?'后台提醒可用时，只显示一次系统通知。':'')+'权限'+({granted:'已允许',default:'未决定',denied:'已阻止'})[Notification.permission]+'。':'此处无法发送浏览器通知。手机可使用系统日历。')+
  `<div class="mini-actions">${supported?btn(db.profile.notify?'关闭浏览器通知':'启用浏览器通知','notifyToggle','','Bell'):''}${btn('导出日历','calendarExport','','CalendarDays')}</div>`+
  note('设备休眠、系统专注模式或关闭本机服务都可能导致漏提醒。重要考试建议同时设好系统闹钟。','fine'))
}
register({
 notifySettings:settings,
 notifyToggle:async()=>{
  if(db.profile.notify)db.profile.notify=false
  else{
   if(await Notification.requestPermission()!=='granted')return toast('未获通知权限。可在浏览器的网站设置中调整。')
   db.profile.notify=true
  }
  await save('profile');close();render();toast(db.profile.notify?'已启用浏览器通知':'已关闭浏览器通知')
 },
 alarmMode:async(mode,b)=>{
  const prior=device(),other=rt.alarms?.enabled&&!prior
  if(mode==='enable'&&!await ask('开启 Windows 后台提醒？',(other?'将替换其他浏览器的提醒。':'')+'在本机保存未来提醒的时间和随机浏览器编号，日程内容留在浏览器。服务运行时可显示条数。','开启'))return
  if(mode==='disable'&&!await ask('关闭后台提醒？',(other?'会清除另一浏览器在这台电脑上的提醒。':'')+'只清除本机服务的提醒队列，保留所有日程。','关闭并清除',true))return
  b.disabled=true
  try{
   await sync
   const id=prior||crypto.randomUUID()
   if(mode==='enable'){
    if(rt.storageError||rt.mode==='临时会话')throw Error('请先开启本机存储并保存日程。')
    localStorage.setItem(marker,id)
   }
   const state=await api('alarms',{mode,device:id,consent:true,replaceOther:!!other,...(mode==='enable'?{times:times()}:{})})
   rt.alarms=state
   if(mode==='disable')reset()
   rt.alarmWarning=''
   if(b.closest('dialog')?.open){b.closest('dialog').close();render();settings()}
   toast(mode==='test'?'已提交给 Windows。没有看到时请检查通知权限和专注模式。':mode==='enable'?'后台提醒已开启':'后台提醒已关闭')
  }catch(e){
   if(mode==='enable'&&!prior)reset()
   throw e
  }finally{b.disabled=false}
 }
})

