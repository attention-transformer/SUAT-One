import {db,rt,defaults,save,commit,checkpoint,updateProfile,api,persist,onDevice,loadWeather} from './state.mjs'
import {campus} from './data.mjs'
import {today,when} from './domain.mjs'
import {$,$$,esc,btn,href,icon,section,status,panel,field,form,input,check,row,dialog,close,closeAll,did,go,ask,toast,register,render,picks,note,hint,download,subnav,titlebar,mount} from './ui.mjs'
import {appVersion,appBuild} from './version.mjs'
import {sourcePage,savedPage} from './search.mjs'
import {snapshot,prepareRestore,encodeBackup,decodeBackup,maxBackup,isLocked} from './backup.mjs'
import {mergeAcademic,registerRestorePreview} from './device-ui.mjs'
import {devicesPage,syncText} from './sync-ui.mjs'
import {alarmSummary,clearReminders} from './alarm-ui.mjs'
import {stopFolder,watcher} from './mail-folder.mjs'
const size=n=>n?Math.max(.1,n/1048576).toLocaleString('zh-CN',{maximumFractionDigits:1})+' MB':'0 MB'
export const meTabs=[['settings','设置与备份'],['connect','连接与同步'],['saved','我的收藏'],['sources','数据与来源']]
const connection=()=>rt.backend?'本机服务已连接':onDevice()?'本机服务未连接':window.SUAT_PWA?'网页模式':'便携模式'
function mailState(){
 const m=rt.mail
 if(rt.backend&&m.imap){
  const s=m.imap
  if(s.activity)return '正在检查学校邮箱'
  if(s.issue)return '邮箱直连需要处理'
  if(s.paused&&s.active)return '已暂停自动收信'
  if(s.connected)return '自动收信已开启 · '+s.count+' 封'
 }
 if(m.activity==='syncing')return '正在同步'
 if(m.readable)return m.auto&&!m.paused?'自动检查已开启':'已验证读取'
 if(db.profile.waitingApproval)return '等待学校审批'
 if(m.auth)return '已绑定，读取待验证'
 return '未验证连接'
}
function quickDetails(data){
 const items=[['个人日程',data.events?.length||0,'项'],['成绩',data.grades?.length||0,'门'],['互助记录',data.board?.length||0,'条'],['跟进与学习',Number(data.tracks?.length||0)+Number(data.applications?.length||0),'项'],['生活收支',data.bills?.length||0,'笔'],['收藏',data.favs?.length||0,'项']]
 if(data.rooms)items.push(['排课快照',data.rooms.rooms.length,'间教室'])
 if(data.importedMail)items.push(['导入的邮件',data.importedMail.length,'封'])
 return `<dl class="facts data-summary">${items.map(([k,n,u])=>`<dt>${k}</dt><dd>${n} ${u}</dd>`).join('')}</dl>`
}
function settingsPage(){
 const p=db.profile
 const identity=[p.year?p.year+' 级':'',p.school,p.college].filter(Boolean).join('　')
 const profile=panel(
 `<div class="profile-line"><div class="avatar profile-avatar">${p.name?esc(Array.from(p.name)[0]):icon('UserRound',28)}</div>
 <div><h2>${esc(p.name||'我的资料')}</h2>${note(identity||'只保存在本机')}</div>${btn('编辑','profileEdit','','Pencil','btn')}</div>`,
   row('连接与同步',syncText(),'go','me/connect','Smartphone')+
   row('常用功能','调整首页常用入口及顺序','shortcuts','','LayoutGrid')+
   row('学期与节次',p.weekOne+' 至 '+p.lastDate,'term','','CalendarDays')+
   row('消息关注',p.interests.length?'已关注 '+p.interests.length+' 个关键词':'按关键词查收校园动态','interests','','Bell')+
   row('日程提醒',alarmSummary(),'notifySettings','','AlarmClock'))
 const theme=panel(section('显示与偏好'),
  `<div class="pref"><div><strong>外观</strong>${note('切换当前浏览器的主题')}</div>${picks([['light','浅色'],['dark','深色']],p.theme,'theme')}</div>`+
  prefToggle('compact','紧凑列表','缩小列表行距，便于快速浏览。',p.compact)+
  prefToggle('weather','光明校区天气','从 Open-Meteo 获取校区附近的预报，不需要你的当前位置。',p.weather)+
  row('天气详情',rt.backend?'查看未来五天及数据时间':'可访问深圳市气象局','weather','','CloudSun'))
 const links=panel(section('本机服务',status(connection(),rt.backend?'jade':'')),
  (window.SUAT_PWA?`<p id="pwa-ready" class="fine">${esc(rt.offlineHint||'正在准备离线资源…')}</p>`:'')+
  row('校园邮箱',mailState(),'go','inbox/mail','Mail')+
  row('本机邮件目录',watcher.handle?'正在检查已选目录':'仅限自己选定的 EML 文件夹','go','inbox/mail','FolderOpen')+
  row('公开校园消息',rt.feedInfo?.checked?'上次检查 '+when(rt.feedInfo.checked):'本地快照 '+campus.checked,'feedSources','','Rss')+
  (onDevice()?'<details class="readings"><summary>各来源最近读取时间</summary><p class="fine">这里显示应用读到本机数据的时间。原站更新时间见各消息来源。</p><div id="source-readings"></div></details>':'')+
  (rt.backend&&rt.allowStop?`<div class="mini-actions">${btn('停止本机服务','quitService','','CircleStop','link')}</div>`:''))
 const data=panel(section('本机数据',status(rt.mode)),
   quickDetails(db)+`<div id="space-info">${note('数据与此浏览器和访问地址关联。换设备、换浏览器或清理网站数据前请先备份。','fine')}</div>
   <div class="mini-actions">${btn('导出备份','backup','','Download','btn primary')}${btn('恢复','restore','','Upload')}</div>`+
   row('设备间传输','同一 Wi-Fi 直传或用加密文件合并学业记录','devices','','ArrowUpRight')+
   row('存储与隐私','存储保护、邮件连接和本机清理','storage','','ShieldCheck'))
 const guide=panel(section('关于深理日常'),
   note('版本 '+appVersion+' · '+appBuild,'fine build-label')+
   note('为深理工同学整理的校园工具。成绩、预约、缴费和报名结果请以学校系统为准。')+
   `<div class="mini-actions">${btn('使用说明','help','','CircleHelp','link')}${href('核对来源','me/sources','Globe','link')}</div>`)
 return `<div class="double"><div class="stack">${profile}${theme}${links}</div><aside class="stack">${data}${guide}</aside></div>`
}
const prefToggle=(name,label,text,checked)=>`<div class="pref"><div><strong id="switch-${name}">${esc(label)}</strong>${note(text)}</div>
 <button type="button" role="switch" class="toggle" ${did('preference',name)} aria-checked="${checked}" aria-labelledby="switch-${name}"><span></span></button></div>`
export function me(){
 const screens={settings:settingsPage,connect:devicesPage,saved:savedPage,sources:sourcePage}
 return titlebar('我的',btn('使用说明','help','','CircleHelp'))+subnav('me',meTabs)+screens[rt.tab]()
}
mount.me=async()=>{
 const box=$('#space-info')
 if(!box||!navigator.storage?.estimate)return
 const data=await navigator.storage.estimate().catch(()=>null)
 if(data&&box.isConnected)box.innerHTML=note('网站存储约 '+size(data.usage)+'。换设备、浏览器或清理网站数据前请先备份。','fine')
}
function backup(){
 const body=hint('备份包含个人课表、成绩、生活记录、收藏及偏好。已加入日程的邮件标题与备注也会保留。请妥善保存。','Lock','full')+
 (db.rooms?`<div class="full">${check('rooms','包括导入的教室排课快照',true)}</div>`:'')+
 (db.importedMail.length?`<div class="full">${check('mail','包括导入的 '+db.importedMail.length+' 封邮件及分类记录，需设密码')}</div>`:'')+
 `<div class="full">${check('encrypt','使用密码加密备份',true)}</div>`+
 `<div class="full fields" data-pass>
 ${field('备份密码',input('secret','','password','autocomplete="new-password" minlength="10" maxlength="200" required'),'', '至少 10 个字符，丢失无法恢复。')}
 ${field('再次输入',input('repeat','','password','autocomplete="new-password" minlength="10" maxlength="200" required'))}</div>
 <div class="full" data-cleartext hidden>${hint('未加密的备份可以被任何拿到文件的人直接读取。请只在私人设备上保存。','TriangleAlert','warn')}</div>`+
 note('不导出邮箱密码、机器人凭据、自动收取的邮件、文件夹授权或系统通知权限。'+(window.SUAT_NATIVE?'手机单次导出上限 32 MB。':''),'full fine')
 const d=dialog('导出本机备份',form('backup',body,'下载备份'))
 const enc=$('[name=encrypt]',d),mail=$('[name=mail]',d)
 function sync(){
   if(mail?.checked)enc.checked=true
   enc.disabled=!!mail?.checked
   $('[data-pass]',d).hidden=!enc.checked;$('[data-cleartext]',d).hidden=enc.checked
   $$('[data-pass] input',d).forEach(el=>{el.disabled=!enc.checked;if(!enc.checked)el.value=''})
 }
 enc.onchange=sync;if(mail)mail.onchange=sync
}
function restoreDialog(){
 dialog('恢复本机备份',form('restore',
   field('备份文件','<input type="file" required name="backupFile" accept=".suat,.json,application/json,application/octet-stream">','full','只打开你自己的备份。先检查预览，再决定是否替换。')+
   field('备份密码',input('secret','','password','autocomplete="off" maxlength="200" placeholder="未加密可留空"'),'full'),'检查备份'))
}
function progressFor(form){
 const sheet=form.closest('dialog')
 let label=form.querySelector('[data-verified]')
 if(!label){
  label=document.createElement('p')
  label.className='fine';label.dataset.verified='';label.role='status'
  form.querySelector('.formend').before(label)
 }
 let shown=-1
 return ({done,total})=>{
  if(!sheet.open)return false
  const percent=Math.floor(done*100/total)
  if(shown!==percent){label.textContent='核对邮件　'+done+' / '+total;shown=percent}
  if(done+384>total)label.textContent='邮件已核对，正在处理文件…'
 }
}
async function inspectBackup(v,f,fd){
 const file=fd.get('backupFile')
 if(!file?.size||file.size>maxBackup)throw new Error('请选择 128 MB 以内的备份文件。')
 const bytes=new Uint8Array(await file.arrayBuffer())
 const doc=await decodeBackup(bytes,v.secret)
 if(!f.isConnected||!f.closest('dialog')?.open)return
 if(doc.format==='suat-study/1'){
  if(!isLocked(bytes))throw Error('仅接收加密的学业文件。')
  return mergeAcademic(doc)
 }
 return previewRestore(doc,isLocked(bytes),f)
}
registerRestorePreview(previewRestore)
async function previewRestore(doc,encrypted,form){
 const guard=checkpoint(),validated=await prepareRestore(doc,db,progressFor(form))
 if(!form.closest('dialog')?.open)return
 form.querySelector('[data-verified]')?.remove()
 if(db.syncLink)validated.syncLink={...db.syncLink,paused:true}
 const privateMail=!!validated.importedMail,hasRooms=!!validated.rooms
 const summary='将替换此浏览器中的个人资料、偏好、日程、成绩、互助、收藏、跟进、实验和生活记录。'+(privateMail?'同时替换导入邮件及其分类。':'保留现有导入邮件和分类。')+(hasRooms?'同时替换教室排课快照。':'保留当前排课快照。')+'本机企业微信连接和同步缓存不受影响。'+(db.syncLink?'为避免误覆盖，恢复后将暂停设备同步。':'')
 const preview=dialog('核对恢复内容',note('备份时间 '+when(doc.at)+'　'+(encrypted?'已解密':'未加密'))+quickDetails(validated)+hint(summary,'TriangleAlert','warn')+
  `<div class="formend">${btn('取消','close')}<button type="button" class="btn danger" data-replace>替换并恢复</button></div>`)
 $('[data-replace]',preview).onclick=async e=>{
  const b=e.currentTarget;b.disabled=true
  try{await commit(validated,guard)}
  catch(error){b.disabled=false;return toast(error.message,'error-toast')}
  if(privateMail)stopFolder()
  rt.room=null;rt.roomLimit=0;rt.roomHistory=null;rt.roomPrevious=null;rt.query='';closeAll();go('me/settings');toast('已恢复备份')
 }
}
async function storage(){
 let protectedData=false
 try{protectedData=await navigator.storage?.persisted?.()}catch{}
 dialog('存储与隐私',
  section('当前浏览器')+note('个人资料与导入记录保存在当前浏览器。页面内的消息解析、课表计算和搜索都在本机执行。设备上的其他使用者有可能看到这些数据。')+
  note('Windows 服务会访问列出的公开栏目。启用天气、论文检索或企业微信后，将按对应功能连接数据提供方。外部网站遵循各自的服务规则。')+
  `<div class="mini-actions">${protectedData?status('浏览器已允许持久存储','jade'):navigator.storage?.persist?btn('申请持久存储','persistLocal','','Database'):''}${btn('导出备份','backup','','Download')}</div>`+
  section('本机邮件')+note('清理浏览器记录不会关闭本机服务、移除企业微信绑定、邮箱直连授权或服务端缓存。请在消息中心单独管理。')+
  `<div class="mini-actions">${href('邮箱与同步设置','inbox/mail','Mail','btn')}</div>`+
  section('清理当前浏览器')+note('本机有 '+db.events.length+' 条日程、'+db.grades.length+' 门成绩、'+db.importedMail.length+' 封导入邮件和 '+db.favs.length+' 条收藏。清理会一并移除偏好和其他个人记录，并停止当前页的文件夹同步。此操作无法撤销。')+
  `<div class="mini-actions">${btn('先导出备份','backup','','Download')}${btn('清除浏览器内的数据','clearLocal','','Trash2','text-danger')}</div>`)
}
function help(){
 const sections=[
 ['第一次使用','先在「学业」里设好学期和节次，导入教务导出表格或个人日历。可在「今天」编辑常用入口。用 Ctrl + K、⌘ + K 或 / 搜索校园。','study/week','进入课表'],
 ['查考试与成绩','手动录入或导入 Excel、CSV，核对预览后再保存。个人绩点按导入的等级和学分估算。','study/grades','成绩与绩点'],
 ['校历与提醒','本应用按北京时间处理日期。系统休眠、浏览器冻结或关闭时提醒可能延迟。重要日程可导出到手机日历。','study/agenda','管理日程'],
 ['场馆、教室和巴士','查设施时先看来源和适用校区，再到体适能或图书馆官方系统核对场次。教室未见排课无法证明空闲。校巴时刻可按现场公告自录。','campus/places','设施目录'],
 ['公开消息与邮件','Windows 服务定期检查公开栏目。日报周报可跳到万事通原文。企业微信需官方授权及必要审批。已开启 IMAP 的学校邮箱可在 Windows 版使用邮箱独立密码或客户端专用密码自动收信和分类。也可导入自己的邮件副本，目录检查只在本页面开启时生效。','inbox/mail','个人邮箱'],
 ['同学互助','信息和申请进度只存在本机。可将互助信息生成为二维码或分享码交给同学，对方确认后保存。','explore/board','同学互助'],
 ['备份和迁移','更换浏览器或设备前导出个人备份。收到加密备份需输入原密码。校方账户、机器人授权和邮件文件夹不跨设备迁移。','me/settings','备份设置']
 ]
 dialog('深理日常使用说明',sections.map(([title,text,path,label],i)=>`<details ${i===0?'open':''}><summary>${esc(title)}</summary>${note(text)}${href(label,path,'ArrowRight','link')}</details>`).join('')+
 hint('独立学生工具，学校的开放安排、办事规则、录取或报名结果以原发布单位为准。','Info'))
}
register({
 help,backup,restore:restoreDialog,storage,
 theme:color=>{
  if(!['light','dark'].includes(color)||db.profile.theme===color)return
  db.profile.theme=color
  document.documentElement.dataset.theme=color
  for(const button of $$('[data-act=theme]'))button.setAttribute('aria-pressed',String(button.dataset.id===color))
  return save('profile')
 },
 preference:async(k,b)=>{
  if(!['compact','weather'].includes(k))return
  db.profile[k]=!db.profile[k]
  b?.setAttribute('aria-checked',String(db.profile[k]))
  if(k==='compact')document.body.classList.toggle('dense',db.profile.compact)
  await save('profile')
  if(k==='weather'){if(db.profile[k])loadWeather(true);else rt.weather=null}
 },
 profileEdit:()=>{
  const p=db.profile
  dialog('编辑个人资料',form('profileEdit',
    field('称呼',input('name',p.name,'text','maxlength="20" autofocus placeholder="昵称即可"'),'full')+
    field('入学年份',input('year',p.year,'number','min="1990" max="2199"'))+field('书院',input('college',p.college,'text','maxlength="50" placeholder="例如 曙光书院"'))+
    field('学院或专业',input('school',p.school,'text','maxlength="100"'),'full')+note('可留空。这里不需要学号或校园密码。','fine full'),'保存'))
 },
 persistLocal:async()=>{
  const ok=await persist();toast(ok?'浏览器已允许持久存储':'浏览器暂未允许，请定期备份。')
  if(ok){close();storage()}
 },
 clearLocal:async()=>{
  const guard=checkpoint()
  if(!await ask('永久清除本浏览器记录？','日程、成绩、导入邮件、互助信息、生活记录和偏好将全部清除。本机同步码会一并清除。其他设备、远端副本、本机服务、机器人绑定及系统邮箱不受影响。','确认清除',true))return
  await commit(defaults(),guard)
  stopFolder()
  await clearReminders()
  history.replaceState(null,'','#me/settings');location.reload()
 },
 quitService:async()=>{
  if(!await ask('停止本机服务？','后台提醒、定时读取和公开栏目更新都将暂停，未持久保存的同步邮件缓存会被释放。可使用启动入口重新打开。','停止服务'))return
  await api('stop',{confirm:true});rt.backend=false;rt.localMail=[];rt.mail={available:false};render()
  dialog('服务已停止',note('可关闭这个标签页。需要再次使用时，请双击启动入口。')+hint('本浏览器中的个人数据依然保留。重新启动后请使用同一浏览器和本机地址。','Database'))
 }
},{
 profileEdit:async v=>{
  await updateProfile({name:v.name.trim(),school:v.school.trim(),college:v.college.trim(),year:v.year})
  close();render();toast('资料已更新')
 },
 backup:async(v,f)=>{
  const encrypted=$('[name=encrypt]',f).checked
  if(encrypted&&v.secret!==v.repeat)throw new Error('两次输入的密码不一致。')
  const doc=snapshot(db,{mail:!!v.mail,rooms:!!v.rooms})
  const body=await encodeBackup(doc,encrypted?v.secret:'',progressFor(f))
  if(!f.isConnected||!f.closest('dialog')?.open)return
  const native=!!(window.SUAT_NATIVE&&window.DailyChannel)
  const sent=await download('深理日常_'+today()+(encrypted?'.suat':'.json'),body,encrypted?'application/octet-stream':'application/json')
  if(sent===false||!f.closest('dialog')?.open)return
  f.closest('dialog').close()
  if(!native)toast('备份已生成，请核对下载文件。')
 },
 restore:inspectBackup
})

