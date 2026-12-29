import QRCode from 'qrcode'
import {db,rt,onDevice} from './state.mjs'
import {when} from './domain.mjs'
import {linkAvailable} from './device-link.mjs'
import {pairingCode,parsePairing} from './sync-core.mjs'
import {cloud,remote,gateway,publicRefresh,disconnectPublic,connectNew,previewJoin,commitJoin,syncNow,pauseSync,detach} from './sync-manager.mjs'
import {imageCode} from './qr-read.mjs'
import {$,btn,esc,field,input,area,check,form,hint,section,panel,row,note,register,dialog,close,closeAll,toast,render,ask,status,copy,topModal} from './ui.mjs'

const amount=doc=>doc.events.length+' 项日程，'+doc.grades.length+' 门成绩，'+doc.favs.length+' 个收藏，'+doc.checklist.length+' 项报到准备'
const actions=items=>`<div class="mini-actions">${items.join('')}</div>`
const busy=()=>cloud.busy?'disabled':''
const lock='同步码可以读取和修改这份记录，只在自己的设备使用。请勿发送给他人。'
export const syncText=()=>!db.syncLink?'连接手机与电脑':cloud.problem?'有冲突待核对':db.syncLink.paused?'已暂停':cloud.busy?'合并中':cloud.error?'待重试':cloud.off?'等待联网':'已连接'
function oneTransfer(){
 const available=linkAvailable(),preferDevice=available&&rt.online
 const direct=available?actions([btn('从这里发送','deviceStart','send','ArrowUpRight',preferDevice?'btn primary':'btn'),btn('在这里接收','deviceStart','receive','Download')]):''
 const file=actions([btn('生成加密文件','deviceStart','file','FileDown',preferDevice?'link':'btn primary'),btn('导入文件','restore','','FileUp',preferDevice?'link':'btn')])
 return panel(section('只传一次',btn('传输说明','devices','','','link')),
  note(preferDevice?'换手机或电脑时，两台设备接入同一 Wi-Fi，核对配对码即可直传。无需邀请码。':'可以使用加密文件换机。在另一台设备上打开文件并核对内容。')+
  (preferDevice?direct+file:file+direct)+note('可单独合并课表、考试和成绩。邮箱和登录状态不随直传迁移。','fine'),'one-transfer')
}
function privatePane(){
 const link=db.syncLink,problem=cloud.problem
 const title=section('持续同步',link?status(syncText(),problem||cloud.error?'gold':link.paused?'slate':'jade'):'')
 const start=actions([btn('建立同步空间','createSpace','','Lock','btn'),btn('已有同步码','pairSpace','','ScanQrCode')])
 const related=link?`<div class="sync-last"><strong>${esc(new URL(link.info.origin).host)}</strong>${note(amount(link.base))}${note('最近同步 '+when(cloud.last||link.at)+'　版本 '+link.revision,'fine')}</div>`:''
 const main=link?actions([problem?btn('核对 '+problem.conflicts.length+' 处冲突','fixSpace','','RefreshCw','btn primary',busy()):link.paused?'':btn('立即同步','syncSpace','','RefreshCw','btn primary',busy()),btn(link.paused?'恢复同步':'暂停','toggleSpace','','','btn',busy()),btn('连接另一台设备','shareSpace','','QrCode','link',busy())]):start
 return title+related+(link?note('应用打开时，改动后自动同步，联网后会再次核对。页面关闭或设备休眠时会暂停。'):note('在自己的设备间持续更新课表、考试、预约、成绩、收藏和新生清单。首次建立需要服务邀请码。'))+
 (problem?hint('两边改动了同一条记录，已暂停合并。请逐条选择保留的版本。','TriangleAlert','warn'):'')+
 (cloud.error?hint(cloud.error,'Info','warn'):'')+main+
 (link?`<details class="sync-details"><summary>断开或删除</summary>${note('断开仅移除此设备保存的同步码。删除空间会移除服务器上的副本，保留各设备本机内容。')}${actions([btn('断开本机','leaveSpace','','','btn',busy()),btn('删除远端副本','deleteSpace','','','text-danger',busy())])}</details>`:'')
}
function publicSettings(){
 const content=publicPane()
 if(gateway()||remote.error||remote.busy||window.SUAT_NATIVE)return content
 return '<details class="service-advanced"><summary>高级设置 · 公开校园服务</summary>'+content+'</details>'
}
function publicPane(){
 const url=gateway(),ready=!!url&&remote.origin===url&&!!remote.info
 const reports=rt.feedInfo?.reports||[]
 const summary=ready?(remote.info.buses?'公开消息和正式站牌已启用。':'当前服务只提供公开消息。'):url?'离线时继续查看本机快照。':window.SUAT_NATIVE?'手机可直接检查校园消息和正式站牌。设置独立服务后优先从服务更新消息。':'连接独立部署的深理日常服务，手机也能更新公开消息和查看正式站牌。'
 return section('公开校园服务',status(ready?'可用':remote.busy?'正在连接':url?'待连接':window.SUAT_NATIVE?'手机直连':'未设置',ready?'jade':''))+
 (url?`<strong class="sync-host">${esc(new URL(url).host)}</strong>`:'')+note(summary)+
 (onDevice()&&rt.backend?note('此电脑优先使用正在运行的本机服务。','fine'):reports.length?note('收到 '+reports.filter(r=>r.count).length+' 个栏目，检查于 '+when(rt.feedInfo.checked),'fine'):'')+
 (remote.error?hint(remote.error,'Info','warn'):'')+actions([!url&&window.SUAT_NATIVE?btn('手机更新','phoneNews','','RefreshCw','btn'):'',url?btn('重新检查','pullHub','','RefreshCw','btn',remote.busy?'disabled':''):'',btn(url?'更换地址':'设置服务地址','editHub','','Link',url?'link':'btn'),url?btn('断开','forgetHub','','','link',remote.busy?'disabled':''):''])
}
function linkedAccounts(){
 const count=rt.mpStatus?.sources?.filter(r=>r.state==='ok').length||0
 const edu=rt.school?.records?.length
 return section('账号与授权')+
 row('教务系统',edu?'有 '+edu+' 组数据可核对':rt.school?.visible?'在学校原站完成登录':'课表、考试、成绩与全校开课查询','education','','CalendarDays')+
 row('校园公众号',count?'上次成功读取 '+count+' 个账号':'逐一核对 11 个账号和最近收录','matrix','','MessageCircle')+
 row('学校邮箱',rt.mail.imap?.active?rt.mail.imap.paused?'已暂停自动收信':'已开启自动收信':rt.mail?.readable?'已验证连接':db.profile.waitingApproval?'企业微信待审批':rt.backend?'自动收信、分类或导入邮件':'导入文件副本与本机分类','go','inbox/mail','Mail')+
 row('排课资料',db.roomsInfo?.last?'覆盖至 '+db.roomsInfo.last:'查看教学地点或导入开课表','go','study/rooms','School')
}
export function devicesPage(){
 const sync=panel('',privatePane(),'sync-private'),once=oneTransfer()
 return `<div class="double device-center"><div class="stack">${db.syncLink?sync+once:once+sync}${panel('',publicSettings(),'sync-public')}</div><aside class="stack">${panel('',linkedAccounts(),'sync-accounts')}${panel(section('保存在本机'),note('同步前在本机加密。同步范围包含日程备注，排除邮箱正文、登录凭据、排课快照、消费记录和照片。服务仍可见同步时间和数据大小。')+actions([btn('导出备份','backup','','Download','btn small'),btn('存储与隐私','storage','','','link')]))}</aside></div>`
}
function update(){
 if(rt.view!=='me'||rt.tab!=='connect'||topModal())return
 for(const [name,content] of [['private',privatePane],['public',publicSettings],['accounts',linkedAccounts]]){
  const el=$('.sync-'+name)
  if(!el)continue
  const wasOpen=$('details',el)?.open,act=el.contains(document.activeElement)&&document.activeElement?.dataset.act
  const copy=document.createElement('section');copy.innerHTML=content()
  if(wasOpen&&$('details',copy))$('details',copy).open=true
  if(el.innerHTML!==copy.innerHTML){
   el.replaceChildren(...copy.childNodes)
   if(act)Array.from(el.querySelectorAll('[data-act]')).find(v=>v.dataset.act===act)?.focus({preventScroll:true})
  }
 }
}
window.addEventListener('suat-sync-state',update)
window.addEventListener('suat-links',update)
document.addEventListener('close',()=>queueMicrotask(update),true)
const serviceField=()=>field('服务地址',input('origin',gateway(),'url','required autocomplete="off" maxlength="300" placeholder="https://…"'),'full','只填写自己信任的深理日常服务根地址。')
function connectDialog(create){
 const privacy=note('本机将保存同步码供自动更新。请仅在个人设备连接，清理浏览器或更换设备前请先导出备份。','fine')
 dialog(create?'建立同步空间':'连接已有设备',privacy+form(create?'newSpace':'pairSpace',create?
   serviceField()+field('一次性邀请码',input('invite','','password','autocomplete="off" required minlength="43" maxlength="50"'),'full','由服务管理者生成，只使用一次。')+
   hint('将同步 '+amount(db)+'，包含日程备注。','Lock','full'):
   field('同步码',area('pair','','autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="1800" placeholder="SUATSYNC2.…"'),'full')+
   field('或选择同步二维码图片',input('qr','','file','accept="image/png,image/jpeg,image/webp"'),'full'),
   create?'加密并建立':'核对同步内容','','autocomplete="off"'))
}
async function showPair(info){
 const value=pairingCode(info),qr=await QRCode.toDataURL(value,{width:410,margin:3,errorCorrectionLevel:'M'})
 const d=dialog('连接另一台设备',hint(lock,'Lock','warn')+
  `<img class="sync-qr" width="240" height="240" src="${qr}" alt="仅供本人使用的同步二维码">`+
  note('在另一台设备打开「我的 → 连接与同步 → 已有同步码」。可粘贴代码或选择二维码图片。')+
  actions([btn('复制同步码','copyPrivate','','Copy','btn primary'),btn('完成','close','','','btn')]))
 $('[data-act=copyPrivate]',d).onclick=()=>copy(value)
}
function describe(v){
 if(!v)return '已删除'
 return [v.title,v.date,[v.start,v.end].filter(Boolean).join('–'),v.location,v.term,v.letter,v.credits?v.credits+' 学分':'',v.teacher,v.seat,v.note,v.done?'已完成':''].filter(Boolean).join('　')
}
function conflictInputs(rows){
 return rows.map((r,i)=>`<fieldset class="sync-compare full"><legend>${esc((i+1)+'　'+(r.base||r.local||r.remote).title)}</legend>${[['local','本机'],['remote','另一台设备']].map(([k,l])=>`<label class="check"><input type="radio" required name="keep${i}" value="${k}"><span><strong>${l}</strong>　${esc(describe(r[k]))}</span></label>`).join('')}</fieldset>`).join('')
}
function resolveDialog(plan=null){
 const rows=plan?plan.conflicts:cloud.problem?.conflicts
 if(!rows)return
 const summary=plan?section('合并后')+note(amount(plan.merged))+note('与本机已有记录合并，相同编号只保留一份。不同设备独立导入的同名内容可能重复。确认后两台设备都会收到合并结果。'):''
 const d=dialog(plan?'核对同步内容':'核对冲突记录',summary+form('decideSync',conflictInputs(rows)+`<div class="full">${check('accept','在这台设备开启同步',false,'yes','required')}</div>`,plan?'合并并连接':'按选择合并'))
 d._sync={plan,rows}
 d.addEventListener('close',()=>{delete d._sync},{once:true})
}
register({
 editHub:()=>dialog('公开服务地址',note('公开消息与站牌可单独使用，不需要传输个人日程。')+form('setGateway',serviceField(),'检查并连接')),
 pullHub:async()=>{if(await publicRefresh(true)){update();toast('已检查服务')}},
 forgetHub:async()=>{if(await ask('断开公开服务？','移除下载的公开快照，恢复随包资料。私人同步不受影响。','断开')){await disconnectPublic();render()}},
 createSpace:()=>connectDialog(true),pairSpace:()=>connectDialog(false),
 shareSpace:async()=>{if(db.syncLink&&await ask('显示个人同步码？',lock,'显示'))await showPair(db.syncLink.info)},
 toggleSpace:async()=>{await pauseSync(!db.syncLink.paused);update()},
 syncSpace:async()=>{if(await syncNow())toast('已同步');else resolveDialog()},
 fixSpace:()=>resolveDialog(),
 deleteSpace:async()=>{if(await ask('删除服务器上的同步记录？','所有已配对设备将停止同步，各自的本机内容保留。删除后不能通过旧同步码恢复。','删除远端副本',true)){await detach(true);render();toast('远端记录已移除')}},
 leaveSpace:async()=>{if(await ask('断开本机？','此设备将不再自动更新。请先保存同步码或保留另一台已连接设备。','断开')){await detach();render()}}
},{
 async setGateway(v){if(await publicRefresh(true,v.origin.trim())){close();render();toast('已连接公开服务')}},
 async newSpace(v,f){
  if(!await ask('确认建立加密同步？','同步到 '+new URL(v.origin).host+'。会包含成绩和日程备注。只在本人设备使用。','确认建立'))return
  const info=await connectNew(v.origin,v.invite.trim())
  if(f.isConnected)closeAll()
  render();await showPair(info)
 },
 async pairSpace(v,f){
  const file=f.elements.qr.files?.[0]
  const info=parsePairing(v.pair.trim()||(file?await imageCode(file):''))
  if(!await ask('核对同步服务','将连接 '+info.origin+'，先读取加密副本，不改动本机。请确认地址属于你信任的服务。','读取副本'))return
  const plan=await previewJoin(info)
  if(!f.isConnected)return
  close();resolveDialog(plan)
 },
 async decideSync(v,f){
   const {plan,rows}=f.closest('dialog')._sync
   const selected=Object.fromEntries(rows.map((r,i)=>[r.name,v['keep'+i]]))
   if(plan)await commitJoin(plan,selected)
   else if(!await syncNow(selected)){close();resolveDialog();return}
   closeAll();render();toast('已合并，自动同步已开启')
 }
})
