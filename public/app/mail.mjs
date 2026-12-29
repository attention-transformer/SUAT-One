import {removeRecord} from './removal.mjs'
import {inspectMail} from './backup.mjs'
import {db,rt,save,commit,checkpoint,mark,api,refresh,changeSet,fav,onDevice} from './state.mjs'
import {matches,guessSpot,colors} from './data.mjs'
import {today,cst,fullDate,relative,shortDate,when,eventStart,validDate} from './domain.mjs'
import {$,$$,esc,icon,btn,ib,href,more,did,blank,dialog,close,topModal,toast,ask,section,panel,note,hint,row,reference,external,refsList,mapButton,worldButton,register,render,go,status,picks,star,form,field,input,area,select,check,search,download,submit,showError,emit} from './ui.mjs'
import {openEvent} from './agenda.mjs'
import {directoryText,stopFolder} from './mail-folder.mjs'
import {imapPanel} from './imap.mjs'
import {analysisOf,keyOf,mailbox,mailInfo,messages,senderRule,specificMail,selectMail} from './mail-index.mjs'
import {wallTime} from './notice.mjs'
function reason(m){
 const marked={cancelled:'已取消',canceled:'已取消',full:'名额已满',closed:'报名已结束',rescheduled:'时间有变',changed:'有变更',open:'报名中',postponed:'延期'}
 return marked[m.status]||''
}
export function extracted(type='deadline'){
 return messages().map(m=>{
   const info=mailInfo(m),moment=analysisOf(m)[type]
   const local=wallTime(moment);if(!local)return null
   return {date:local.date,time:local.start,source:m,info,kind:type}
 }).filter(Boolean).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))
}
function headerText(s){
 if(s.activity)return ({checking:'正在检查授权状态',saving:'正在保存设置',syncing:'正在读取收件箱',authorizing:s.qr?'等待你扫码确认':'正在向企业微信申请二维码',diagnosing:'正在进行本机自检'})[s.activity]||'正在连接'
 if(!onDevice())return '当前是便携版'
 if(!rt.apiChecked)return '正在连接本机服务'
 if(!rt.backend)return '本机服务未连接'
 if((db.profile.waitingApproval||s.lastIssue?.key==='approval')&&!s.readable)return '等待学校审批'
 if(s.lastIssue)return s.lastIssue.key==='cancelled'?'本次连接已停止':'需要检查连接'
 if(s.auth&&s.readable)return s.auto&&!s.paused?'自动同步已开启':'收件箱已连接'
 if(s.auth)return '已绑定，待读取验证'
 if(!s.checkedAt)return '尚未检查企业微信'
 return '等待本人授权'
}
const control=(name,cmd,iconName,cls='btn')=>btn(name,'mailCommand',cmd,iconName,cls,rt.mail.activity?'disabled':'')
function authPanel(detail=false){
 const s=rt.mail
 const actions=[]
 if(!rt.backend)return section('企业微信邮箱')+note(onDevice()?'请启动或重连本机服务。原有导入邮件仍可查看。':'请用 Windows 完整版登录。这里也可以导入 EML、MBOX 或 JSON 文件。')+`<div class="mini-actions">${onDevice()?btn('重连','connectLocal','','RefreshCw'):''}${reference('email','btn','学校邮箱')}</div>`
 const issue=s.lastIssue
 const hasRead=s.readable
 let body=''
 if(s.activity==='authorizing'){
  body=(s.qr?`<img class="binding-qr" width="236" height="236" alt="用你的企业微信扫描此授权二维码" src="${esc(s.qr)}">`:'<div class="qr-placeholder">正在准备二维码…</div>')+note('请使用企业微信扫码，并按手机页面核对机器人权限。二维码约 5 分钟后失效，仅本人使用。')
  actions.push(btn('停止等待','mailCommand','cancel','X'))
 }else{
  if(db.profile.waitingApproval&&!s.readable){
    body=note('本机已记录待审批。可先在学校邮箱查看邮件，或导入自己的文件副本。')
    actions.push(control('检查审批后连接','check','ShieldCheck','btn'),reference('email','btn','学校邮箱'))
  }else if(!s.auth){
    body=note(s.checkedAt?'扫码用于绑定官方机器人。之后还需确认学校允许它搜索并读取你的邮件。':'先核对本机工具、网络和授权。检查本身不会连接收件箱。')
    actions.push(s.checkedAt&&s.available?control('扫码连接','connect','ScanQrCode','btn primary'):control('检查连接','check','ShieldCheck','btn primary'))
  }else{
    body=note(hasRead?'最近成功同步 '+when(s.since)+'。'+(s.auto?'本机服务运行时每 '+s.minutes+' 分钟检查一次。':'当前为手动同步。'):'请在企业微信核对“搜索与获取邮件内容”权限。点击首次同步后才会验证实际读取。')
    actions.push(control(s.activity==='syncing'?'同步中…':hasRead?'立即同步':'首次同步','pull','RefreshCw','btn primary'))
    if(s.auto)actions.push(btn('暂停同步','mailCommand','pause','Pause'))
    if(!s.auto||s.paused)actions.push(btn('同步设置','syncOptions','','Settings2','btn',s.activity?'disabled':''))
    if(s.activity==='syncing')actions.push(btn('停止本次','mailCommand','cancel','X'))
  }
  if(s.activity==='diagnosing')actions.push(btn('停止自检','mailCommand','cancel','X'))
  if(!detail)actions.push(btn('连接与诊断','connection','','SlidersHorizontal','link'))
  else{
    actions.push(control('重新检查','check','RefreshCw','link'),control('本机自检','test','ShieldCheck','link'))
    if(s.auth&&s.auto&&!s.paused)actions.push(btn('调整同步','syncOptions','','Settings2','link'))
    if(s.auth&&!db.profile.waitingApproval)actions.push(control('重新扫码','reset','ScanQrCode','link'))
    if(s.auth)actions.push(control('断开并清除','forget','Unlink','text-danger'))
    if(s.count)actions.push(control('清空缓存','clear','Trash2','text-danger'))
  }
 }
 return `<div class="connection-status">${status(headerText(s),s.activity?'blue':issue?'gold':s.auth?'jade':'slate')}${s.version?`<small>WeCom CLI ${esc(s.version)}</small>`:''}</div>`+body+
 (!s.readable?`<div class="approval-note">${db.profile.waitingApproval?hint('审批通过后请移除等待标记，再检查连接。只有仍显示未绑定时才需要重新扫码。','Clock'):''}${btn(db.profile.waitingApproval?'移除等待标记':'记录为等待审批','approvalNote','','Clock','link')}</div>`:'')+
 (issue?hint(issue.message+(issue.code?'　错误码 '+issue.code:'')+(s.next?'　预计重试 '+when(s.next):''),'TriangleAlert','warn'):'')+
 (s.clipped?hint('缓存达到 5000 封或 32 MB 上限，目前只保留容量范围内的较新邮件。','Info','warn'):'')+
 `<div class="mini-actions">${actions.join('')}</div>`+
 (detail?`<dl class="facts"><dt>机器人绑定</dt><dd>${s.auth?'可用':s.checkedAt?'未绑定':'待检查'}</dd><dt>邮件读取</dt><dd>${s.readable?'已验证收件箱':s.lastIssue?.key==='denied'?'权限受限':'未验证'}</dd><dt>自动同步</dt><dd>${s.auto?(s.paused?'暂停，需处理问题':s.minutes+' 分钟一次'):'已关闭'}</dd>
 <dt>本地缓存</dt><dd>${s.count||0} 封，${s.keep?'使用 Windows 用户保护保存':'仅保留在服务内存'}</dd><dt>最近成功</dt><dd>${s.since?esc(when(s.since)):'尚无'}</dd><dt>下次检查</dt><dd>${s.next?esc(when(s.next)):'未安排'}</dd></dl>
 ${s.diagnosis?.length?section('环境检查')+s.diagnosis.map(d=>`<div class="diagnostic"><span>${esc(d.name)}</span>${status(d.result==='PASS'?'通过':d.result==='FAIL'?'未通过':'跳过',d.result==='PASS'?'jade':'gold')}</div>`).join(''):''}
 ${hint('只查询收件箱，不发送或改动邮件。增量同步会重复核对上一小时并按邮件标识去重。续期由官方组件处理，授权被撤销后仍需重新绑定。')}
 ${note('本机定时拉取有延迟。断开只移除本应用在电脑上的配置，仍需在企业微信中管理已授予的机器人权限。','fine')}${refsList(['email','wecom'])}`:'')
}
function mailRow(m){
 const {key,type,senderGroup,topics,disciplines,pending,state}=mailInfo(m),seen=state&1,analysis=analysisOf(m),deadline=analysis.deadline?.iso
 const summary=[...new Set([senderGroup==='其他与待确认'?'':senderGroup,type,...topics,disciplines[0]==='待确认'?'':disciplines[0]].filter(Boolean))].slice(0,4).join(' · ')+
  (pending.length?' · '+pending.join('和')+'待确认':'')
 return `<div class="item-flex story-row ${seen?'seen':''}"><button type="button" class="news-main" ${did('letter',key)}><span class="rowtext">
 <span class="meta">${seen?'':'<i class="read-dot" aria-label="未读"></i>'}${esc(m.senderName||m.senderEmail||'未知发件人')}　${esc(when(m.date))}</span>
 <strong>${esc(m.subject||'无主题')}</strong><span class="meta">${esc(summary)}${m.attachments?.length?'　'+icon('Paperclip',14)+m.attachments.length:''}${deadline?'　截止 '+esc(when(deadline).slice(5)):''}${reason(analysis)?status(reason(analysis),'gold'):''}</span></span></button>${star('mail',key)}</div>`
}
function mailDetail(key){
 const m=specificMail(key)
 if(!m)return toast('这封邮件已不在当前本机缓存。')
 const {type,senderGroup,disciplines,topics}=mailInfo(m),a=analysisOf(m),flag=reason(a)
 mark('mail:'+key)
 const extracts=[['deadline','截止时间'],['event','活动时间'],['registrationStart','开放报名']].filter(([field])=>a[field])
 const links=(m.links||[]).filter(l=>l.url)
 const spot=guessSpot(a.location)
 const body=`<div class="summary-heading">${status(type,'jade')} ${flag?status(flag,'gold'):''}<h3>${esc(m.subject||'无主题')}</h3></div>
 <dl class="facts"><dt>来自</dt><dd>${esc([m.senderName,m.senderEmail].filter(Boolean).join('　')||'未提供')}</dd><dt>收件日期</dt><dd>${esc(when(m.date))}</dd><dt>分组</dt><dd>${esc([senderGroup,...disciplines,...topics].join(' / '))}</dd></dl>
 ${extracts.length?`<div class="mail-extract">${section('邮件中提到的时间')}${extracts.map(([k,n])=>row(n+'　'+(a[k].dateOnly?a[k].iso.slice(0,10):when(a[k].iso)),a[k].evidence,'mailDate',k,'CalendarPlus')).join('')}${note('从文字提取，遇到延期或取消请先核对最新邮件。','fine')}</div>`:''}
 ${a.location?`<div class="mini-actions"><strong>${esc(a.location)}</strong>${mapButton(spot)}${worldButton(spot)}</div>`:''}
 <div class="mini-actions">${btn('添加待办','mailDate','manual','Plus')}${star('mail',key)}${btn(db.archive.includes(key)?'移回收件箱':'归档','archiveMail',key,'Archive','link')}${btn('纠正分类','categorize',key,'Pencil','link')}</div>
 <div class="letter-text">${esc(m.body||'正文为空，请回到原邮箱核对附件。')}</div>
 ${links.length?`<details><summary>邮件链接（${links.length}）</summary>${hint('来自邮件的外部链接。请核对域名后再打开。')}<div class="references">${links.map(l=>{try{return external((l.label||'打开链接')+' / '+new URL(l.url).hostname,l.url)}catch{return ''}}).join('')}</div></details>`:''}
 ${m.attachments?.length?`<details><summary>附件名称（${m.attachments.length}）</summary>${m.attachments.map(s=>note(s)).join('')}${note('请在原邮箱查看附件。本机不自动下载。')}</details>`:''}
 <div class="mini-actions">${reference('email')}${btn('标为未读','unreadMail',key,'Mail','link')}${db.importedMail.includes(m)?btn('删除导入副本','removeLetter',key,'Trash2','text-danger'):''}</div>`
 const d=dialog('邮件详情',body,'wide',{done:()=>{if(rt.view==='inbox')render()}})
 d.mailKey=key
}
window.addEventListener('suat-data',e=>{
 if(e.detail!=='withdraw')return
 // Discard revoked source content immediately, including the native exit animation.
 for(const sheet of $$('dialog[open]').reverse()){
  if(!sheet.mailKey||specificMail(sheet.mailKey))continue
  $('.dialog-body',sheet).textContent='已移除本机收信副本。'
  sheet.close()
 }
})
function emptyInbox(){
 const imap=rt.backend&&rt.mail?.imap
 if(imap?.activity)return blank('正在接收邮件','收信后会自动分类。','','Mail')
 if(imap?.paused&&imap.active)return blank('已暂停收信','继续收信后会更新列表。','','Mail')
 return blank('暂无邮件','已收到的邮件将在这里显示。','','Mail')
}
const nextLetters=()=>btn('再显示 25 封','nextMail','','ChevronDown','link')
function mailResults(box,host){
 const filter=rt.mailFilter,{count,rows}=selectMail(box,filter,rt.mailType,rt.mailQuery,rt.newsLimit)
 if(!count){
  if(!box.all.length)return emptyInbox()
  if(filter==='待确认'&&!box.review)return blank('没有待确认的分类','发件人分组和讲座领域已核对。',btn('查看全部','queryMail'),'Check')
  return blank('没有匹配的邮件','试试其他关键词或清空筛选。',btn('清空筛选','queryMail'),'Search')
 }
 const text='匹配 '+count+' 封'+(filter==='待确认'?'。打开邮件，点「纠正分类」即可调整。':'')
 const hasMore=count>rt.newsLimit
 const caption=host&&$('.result-count',host)
 if(!caption||host.box!==box)return note(text,'fine result-count')+rows.map(mailRow).join('')+(hasMore?nextLetters():'')
 // Stable order means existing rows can stay where they are. Do not detach
 // the focused field, and do not keep detached nodes in a background cache.
 if(caption.textContent!==text)caption.textContent=text
 const old=new Map($$('[data-act=letter]',host).map(b=>[b.dataset.id,b.parentElement]))
 let last=caption
 for(const m of rows){
  const key=keyOf(m),node=old.get(key)
  if(node){
   if(last.nextElementSibling!==node)last.after(node)
   old.delete(key)
  }else last.insertAdjacentHTML('afterend',mailRow(m))
  last=last.nextElementSibling
 }
 for(const node of old.values())node.remove()
 const more=$('[data-act=nextMail]',host)
 if(more&&!hasMore)more.remove()
 else if(!more&&hasMore)host.insertAdjacentHTML('beforeend',nextLetters())
}
function updateMailResults(){
 const host=$('#mail-results')
 if(!host)return
 const box=mailbox(),html=mailResults(box,host)
 if(html!==undefined)host.innerHTML=html
 host.box=box
}
function mailOptions(){
 const wecom=rt.mail.auth||rt.mail.activity||rt.mail.readable||db.profile.waitingApproval||rt.mail.lastIssue
 const choices=section('其他方式')+
  row('导入邮件文件','从 EML、MBOX 或 JSON 读取副本','mailImport','','FileUp')+
  (rt.backend?row('企业微信与连接诊断',wecom?headerText(rt.mail):'使用学校允许的机器人收信','connection','','Settings2'):'')+
  (db.importedMail.length?btn('清空导入的副本','clearImported','','Trash2','text-danger'):'')
 return panel(choices,'','mail-options')+
  (wecom&&rt.backend&&rt.mail.imap?panel(section('企业微信'),'<div id="mail-status">'+authPanel()+'</div>'):'')+
  (typeof window.showDirectoryPicker==='function'?panel(section('文件夹同步'),'<div id="directory-status">'+directoryText()+'</div>'):'')
}
function mailboxPanel(){
 if(rt.backend&&rt.mail?.imap)return panel(section('学校邮箱'),'<div id="imap-status">'+imapPanel()+'</div>','mail-primary')
 if(rt.backend)return panel(section('企业微信邮箱'),'<div id="mail-status">'+authPanel()+'</div>')
 const local=onDevice()
 return panel(section(local?'本机收信':'本机邮件'),
  note(local?rt.apiChecked?'本机服务未连接。启动 Windows 完整版后可以自动收信。':'正在连接本机服务…':
   '在这里可导入邮件副本、分类、搜索和提取日程。自动收取学校邮箱来信请用 Windows 完整版。')+
  '<div class="mini-actions">'+(local?btn('重新连接','connectLocal','','RefreshCw'):'')+
  reference('email',local?'btn':'btn primary','打开学校邮箱')+'</div>')
}
export function mailInbox(){
 const box=mailbox(),{all,review,choices,total}=box,q=rt.mailQuery||'',filter=rt.mailFilter
 if(!all.length)return '<div class="double mail-layout is-empty"><div class="stack">'+mailboxPanel()+
  (rt.mail.imap?.active||rt.mail.readable?panel('',emptyInbox()):'')+'</div><aside class="stack">'+mailOptions()+'</aside></div>'
 const filters=['全部','未读',...(review||filter==='待确认'?[['待确认','待确认 '+review]]:[]),'有截止时间','有活动','收藏','已归档']
 if(!choices.some(v=>(Array.isArray(v)?v[0]:v)===rt.mailType))rt.mailType='全部'
 const panelContent=panel(section('收件箱',total?status(total+' 封未读','jade'):''),
  '<div class="controls">'+search('mailQuery','搜索发件人、主题或正文',q)+select('mailType',choices,rt.mailType,'aria-label="邮件类型" class="compact-select"')+'</div>'+
  picks(filters,filter,'filterMail','picks mail-filters')+
  '<div id="mail-results">'+mailResults(box)+'</div>')
 const handling=panel(section('处理邮件'),
  row('提取截止事项','按截止时间排列','go','inbox/todos','CalendarClock')+
  row('手动调整分类','当前有 '+Object.keys(db.mailRules).length+' 条自定义规则','rules','','ListFilter'))
 return '<div class="double mail-layout"><div class="stack">'+panelContent+'</div><aside class="stack">'+mailboxPanel()+handling+mailOptions()+'</aside></div>'
}
export function mailTasks(){
 const showPast=!!rt.showPast
 function data(k){
   const all=extracted(k).filter(r=>r.info.state<2),shown=all.filter(r=>showPast||r.date>=today())
   return shown.length?shown.slice(0,180).map(({source:m,date,time,info:i})=>row(m.subject||'无主题',fullDate(date)+'　'+time+'　'+(reason(analysisOf(m))||analysisOf(m).location||''),'letter',i.key,'Mail')).join(''):blank('暂时没有'+(k==='deadline'?'待核的截止时间':'待核的活动时间'),'接入邮箱或导入文件后，可以从通知文字提取时间。',href('打开收件箱','inbox/mail','Mail','btn'),'CalendarClock')
 }
 return `<div class="spread controls">${note('根据本机邮件文字提取。点击原邮件核对后，再加入个人日程。')}${check('pastMail','包含往期',showPast)}</div><div class="double">${panel(section('截止时间'),data('deadline'))}${panel(section('活动时间'),data('event'))}</div>`
}
function changed(){
 const box=$('#mail-status')
 if(box)box.innerHTML=authPanel()
 const connected=$('#imap-status')
 if(connected)connected.innerHTML=imapPanel()
 const inDialog=$('#dialog-imap')
 if(inDialog)inDialog.innerHTML=imapPanel(true)
 const detail=$('#mail-connect-body')
 if(detail){const current=$(':focus',detail)?.dataset?.id;detail.innerHTML=authPanel(true);if(current)$$('[data-act]',detail).find(e=>e.dataset.id===current)?.focus({preventScroll:true})}
}
function connection(){
 if(!$('dialog[open] #mail-connect-body')){
  const imap=rt.backend&&rt.mail?.imap?'<div id="dialog-imap">'+imapPanel(true)+'</div>'+section('企业微信机器人'):''
  dialog('邮箱连接与诊断',imap+'<div id="mail-connect-body">'+authPanel(true)+'</div>','connection')
 }
 if(rt.backend&&!rt.mail?.imap?.active&&!rt.mail?.checkedAt&&!rt.mail?.activity)send('check').catch(e=>toast(e.message))
}
async function send(cmd,payload={}){
 const data=await api('mail/'+cmd,payload)
 rt.mail=data.mail;changed()
 setTimeout(()=>refresh(true),200)
}
function syncOptions(){
 const s=rt.mail
 dialog('收件箱同步设置',form('syncOptions',
 field('首次回溯天数',input('days',s.days||7,'number','min="1" max="90" required'),'full','可选 1 至 90 天。修改后下次会重新扫描这个范围。')+
 field('检查间隔',select('minutes',[1,3,5,10,15,30,60].map(n=>[n,'每 '+n+' 分钟']),s.minutes||3),'full')+
 `<div class="full">${check('auto','开启自动同步',!!s.auto)}${note('打开后会开始首次读取。关闭页面但保留本机服务时也会检查，电脑休眠时暂停。','fine')}</div>`+
 (s.supported?`<div class="full">${check('keep','在此 Windows 账号下加密保留缓存和同步设置',!!s.keep)}${note('不勾选时，只在本次服务运行期间保留同步结果和设置，原授权仍由官方组件保管。','fine')}</div>`:'')+
 hint('只在本机保存邮件正文和附件名称。自动检查不能保证即时到达或永久有效。','Lock','full'),'保存设置'))
}
register({
 connection,connectLocal:async()=>{await refresh(true);if(!rt.backend)throw new Error('未找到本机服务，请检查启动窗口。');changed()},
 statusChanged:changed,syncOptions,
 async mailCommand(cmd){
  if(cmd==='connect'||cmd==='reset'){
    if(!await ask(cmd==='reset'?'重新授权企业微信？':'连接企业微信？',(cmd==='reset'?'会先清除本应用的旧绑定和同步缓存，已导入的文件副本会保留。':'')+'官方组件将生成扫码页面，用于创建或绑定企业微信机器人。请核对手机中列出的权限。扫码成功后仍需单独开启收件箱读取。','生成扫码页',cmd==='reset'))return
    connection()
    return send('connect',{consent:true,reset:cmd==='reset'})
  }
  if(cmd==='pull'&&!rt.mail.readable){
   if(!await ask('读取收件箱？','只读获取最近 '+rt.mail.days+' 天的主题、发件信息、正文、附件名和链接，用于本机归类与提取时间。不会发送、删除或标记服务器邮件。','开始同步'))return
  }
  if(cmd==='clear'||cmd==='forget'){
    const reset=cmd==='forget'
    if(!await ask(reset?'断开本机绑定？':'清空本机同步缓存？','将关闭自动同步，清除该应用同步的本机邮件缓存。'+(reset?'同时移除本应用的机器人凭据。':'')+'不会删除原邮箱邮件。','确认清除',true))return
    await send('clear',{confirm:true,reset});rt.localMail=[];await refresh(true);render();return
  }
  await send(cmd)
 },
 filterMail:key=>{rt.mailFilter=key;rt.newsLimit=25;render()},
 nextMail:()=>{rt.newsLimit+=25;updateMailResults()},
 queryMail:q=>{rt.mailFilter='全部';rt.mailType='全部';rt.mailQuery=q;rt.newsLimit=25;if(rt.view!=='inbox'||rt.tab!=='mail')go('inbox/mail');else render()},
 letter:mailDetail,
 mailDate:(k,b)=>{
   const m=specificMail(b.closest('dialog').mailKey)
   if(!m)return toast('邮件列表已有更新，请重新打开邮件。')
   const a=analysisOf(m),date=a[k],where=a.location||'',moment=wallTime(date)
   openEvent({title:m.subject||'邮件事项',kind:k==='event'?(mailInfo(m).type==='讲座'?'讲座':'活动'):'待办',date:moment?.date||today(),start:moment?.start||'',end:k==='event'?moment?.end||'':'',location:k==='event'?where:'',note:date?.evidence||'',source:'个人邮件'})
 },
 archiveMail:key=>{changeSet('archive',key);close();render()},
 unreadMail:key=>{db.read=db.read.filter(s=>s!=='mail:'+key);save('read');close();render()},
 categorize:key=>{
  const m=specificMail(key)
  if(!m)return toast('邮件列表已有更新，请重新打开邮件。')
  const i=mailInfo(m),sender=senderRule(i,key),lib=globalThis.CampusClassify
  const types=[...new Set(lib.groups.flatMap(g=>lib.typesFor(g)))]
  const choice=(name,choices,id)=>select(name,['自动判断',...choices],db.mailRules[id]||'自动判断')
  const d=dialog('纠正分类',form('mailTypeEditor',
   field(i.senderKey==='unknown'?'这封邮件的分组':'此发件人的分组',choice('group',lib.groups,sender),'full',i.senderKey==='unknown'?'缺少发件人信息，只调整这一封。':'同一发件人的其他邮件会一起调整。')+
   field('这封邮件的类型',choice('type',types,'type/'+key),'full')+
   field('这场讲座的领域',choice('subject',lib.subjects.filter(v=>v!=='待确认'),'subject/'+key),'full')+
   note('分类规则只保存在此浏览器，不改动学校邮箱。','full fine')),'compact')
  const f=$('form',d),{group,type,subject}=f.elements
  d.mailKey=key
  f.rule={key,sender}
  const updateSubject=()=>{
   const auto=lib.classify(m,{[i.senderKey]:group.value}).type
   subject.disabled=(type.value==='自动判断'?auto:type.value)!=='讲座'
   subject.closest('label').hidden=subject.disabled
  }
  f.addEventListener('change',updateSubject)
  updateSubject()
 },
 rules:()=>dialog('分类规则',note('在邮件详情中可调整发件人分组、单封邮件类型和讲座领域。现有规则 '+Object.keys(db.mailRules).length+' 条。')+`<div class="mini-actions">${btn('恢复自动判断','resetRules','','Undo2')}</div>`),
 resetRules:async()=>{if(await ask('清除分类规则？','将恢复全部自动判断。','清除',true)){await commit({mailRules:{}});close();render()}},
 mailImport:()=>dialog('导入邮件文件',form('letters',field('选择 EML、MBOX 或 JSON',input('files','','file','multiple required accept=".eml,.mbox,.json"'),'full','每批总大小不超过 32 MB。')+hint('文件在此浏览器中解析并保存为本机副本。正文显示为纯文字，链接由你决定是否打开。','Lock','full'),'解析并预览')),
 removeLetter:key=>removeRecord('importedMail',key,'删除这封导入的副本？','不会改动原始文件或远端邮箱。',{identify:keyOf}),
 async clearImported(){
  const guard=checkpoint()
  if(!await ask('清空已导入的邮件副本？','仅删除网页中通过文件导入的 '+db.importedMail.length+' 封副本。','清空',true))return
  await commit({importedMail:[]},guard);stopFolder();render()
 },
 async confirmLetters(_,b){
  const d=b.closest('dialog')
  b.disabled=true
  const rows=d.rows
  try{await commit({importedMail:[...rows,...db.importedMail]},d.guard)}
  finally{b.disabled=false}
  d.close();rt.mailFilter='全部';rt.mailType='全部';rt.mailQuery='';go('inbox/mail');toast('已导入 '+rows.length+' 封邮件')
 }
},{
 syncOptions:async v=>{await send('config',{days:Number(v.days),minutes:Number(v.minutes),auto:!!v.auto,keep:!!v.keep});close();await refresh(true);changed()},
 mailTypeEditor:async(v,f)=>{
  const {key,sender}=f.rule,copy={...db.mailRules}
  for(const [k,val] of [[sender,v.group],['type/'+key,v.type],['subject/'+key,v.subject]])if(!val||val==='自动判断')delete copy[k];else copy[k]=val
  await commit({mailRules:copy});close();close();mailDetail(key);render()
 },
 async letters(v,f,fd){
  const files=fd.getAll('files')
  if(!files.length||files.reduce((len,item)=>len+item.size,0)>32*1024*1024)throw new Error('请分批选取不超过 32 MB 的邮件。')
  const {rows,errors}=await globalThis.CampusImport.parseFiles(files)
  const seen=new Set(messages().map(keyOf)),items=rows.filter(m=>{const key=keyOf(m);if(seen.has(key))return false;seen.add(key);return true})
  if(!items.length)throw new Error(errors[0]||'没有新邮件，已有副本已跳过。')
  const guard=checkpoint()
  await inspectMail(items,db.importedMail.length,()=>f.closest('dialog')?.open===true)
  if(!f.closest('dialog')?.open)return
  const d=dialog('核对邮件副本',note('将添加 '+items.length+' 封，已跳过 '+(rows.length-items.length)+' 封重复。')+(errors.length?hint(errors.slice(0,4).join('，'),'TriangleAlert','warn'):'')+
   `<div class="preview-lines">${items.slice(0,30).map(m=>`<div class="preview-row"><strong>${esc(m.subject||'无主题')}</strong><span>${esc(m.senderName||m.senderEmail||'')}　${esc(when(m.date))}</span></div>`).join('')}</div><div class="formend">${btn('取消','close')}${btn('保存到本机','confirmLetters','','Check','btn primary')}</div>`)
  d.guard=guard;d.rows=items;f.closest('dialog').close()
 }
},{mailQuery:v=>{rt.mailQuery=v;rt.newsLimit=25;updateMailResults()}},{mailType:v=>{rt.mailType=v;rt.newsLimit=25;updateMailResults()},pastMail:(v,el)=>{rt.showPast=el.checked;render()}})
