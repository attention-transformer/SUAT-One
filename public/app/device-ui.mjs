import QRCode from 'qrcode'
import {db,rt,save} from './state.mjs'
import {today,when,eventTime} from './domain.mjs'
import {deviceLink,linkAvailable,maxDirect} from './device-link.mjs'
import {imageCode} from './qr-read.mjs'
import {academicCopy,planAcademicCopy,encodeBackup,decodeBackup,snapshot,isLocked} from './backup.mjs'
import {$,btn,icon,esc,field,input,area,check,select,form,hint,section,note,register,dialog,closeAll,go,toast,download} from './ui.mjs'
let restorePreview
export function registerRestorePreview(callback){restorePreview=callback}

export function mergeAcademic(doc){
 const previous=JSON.stringify([db.events,db.grades])
 const plan=planAcademicCopy(doc,db)
 const n=plan.events.length+plan.grades.length+plan.updates.length
 const incoming=[...plan.events,...plan.grades,...plan.updates]
 const d=dialog('核对学业记录',
  note('备份于 '+when(doc.at)+'。只合并课程、考试与成绩。已有的手动修改和其他记录会保留。')+
  section('新增 '+plan.events.length+' 项日程、'+plan.grades.length+' 门成绩','','h3')+
  (plan.updates.length?note('另有 '+plan.updates.length+' 门待出分课程将补入成绩。'):'')+
  (plan.skipped?note('跳过 '+plan.skipped+' 条已存在或在本机修改过的记录。'):'')+
  (plan.conflicts.length?hint('有 '+plan.conflicts.length+' 项时间重叠。'+plan.conflicts.slice(0,4).map(v=>v.event.date+' '+v.event.title+' / '+v.with[0].title).join('，'),'TriangleAlert','warn'):'')+
  `<div class="preview-lines">${incoming.slice(0,80).map(x=>`<div class="preview-row"><strong>${esc(x.title)}</strong><span>${esc(x.date?[x.date,eventTime(x),x.location].filter(Boolean).join('　'):[x.term,x.credits+' 学分',x.letter].filter(Boolean).join('　'))}</span></div>`).join('')}</div>`+
  (n>80?note('预览仅显示前 80 项。'):'')+
  `<div class="formend">${btn('关闭','close')}${n?'<button type="button" class="btn primary" data-merge>确认合并</button>':''}</div>`,'wide')
 if(!n)return
 $('[data-merge]',d).onclick=async e=>{
  if(previous!==JSON.stringify([db.events,db.grades]))return toast('本机记录已变化，请重新核对。','warn')
  const button=e.currentTarget
  button.disabled=true
  const old={events:db.events,grades:db.grades}
  Object.assign(db,plan.next)
  if(!await save('events','grades')){Object.assign(db,old);button.disabled=false;return toast('无法写入本机，原有记录已保留。','warn')}
  closeAll();go('me/settings');toast('已合并 '+n+' 条学业记录')
 }
}
const name=()=> '深理日常_'+today()+'.suat'
function fileActions(d,bytes){
 const file=new File([bytes],name(),{type:'application/octet-stream'})
 const box=$('[data-files]',d)
 const canShare=!!navigator.share&&!!navigator.canShare?.({files:[file]})
 box.innerHTML=`<div class="mini-actions"><button class="btn primary" type="button" data-download>${icon('Download',17)}下载加密文件</button>${canShare?'<button class="btn" type="button" data-share>系统分享</button>':''}</div>`
 $('[data-download]',box).onclick=()=>download(file.name,bytes,file.type)
 if(canShare)$('[data-share]',box).onclick=async()=>{
   try{await navigator.share({files:[file]})}catch(e){if(e.name!=='AbortError')toast('无法分享，请下载后传到自己的设备。','warn')}
 }
}
function deviceMenu(){
 const ok=linkAvailable()
 dialog('设备间传输',note('两台设备各自打开深理日常。只需合并课表、考试和成绩时，选择「学业记录」。')+
  section('同一 Wi-Fi 直传','','h3')+
  (ok?note('两台设备互扫一次配对码，核对相同的 6 位数字，再传送加密文件。5 分钟内有效，单次最多 32 MB。')+
   `<div class="mini-actions">${btn('从这里发送','deviceStart','send','ArrowUpRight','btn primary')}${btn('在这里接收','deviceStart','receive','Download')}</div>`:
   note('当前浏览器不支持直传，请改用加密文件。'))+
  section('加密文件','','h3')+
  note('跨网络时，先保存文件，再在另一台设备选择导入。请单独保管密码。')+
  `<div class="mini-actions">${btn('生成文件','deviceStart','file','FileDown')}${btn('导入文件','restore','','FileUp')}</div>`+
  note('只与自己的设备配对。配对码含临时网络信息，请勿公开转发。登录状态、本机提醒权限和邮件不会随文件迁移。','fine'))
}
function exportForm(transfer){
 const direct=transfer==='send'
 const study=academicCopy(db).data
 return form('devicePrepare',
  field('要传输的内容',select('scopeCopy',[['study','学业记录'],['profile','完整个人备份']],'study'),'full')+
  `<div class="full" data-scope="study">${note('包含 '+study.events.length+' 项课程和考试（含备注）以及 '+study.grades.length+' 门成绩。接收设备核对后合并，不会替换已有记录。')}</div>`+
  `<div class="full" data-scope="profile" hidden>${hint('包括个人资料、日程、生活记录、收藏、偏好和已加入日程的邮件信息。恢复会替换接收设备的同类记录。','TriangleAlert','warn')}${db.rooms?check('withRooms','包含教室排课快照'):''}</div>`+
  field('加密密码',input('secret','','password','autocomplete="new-password" required minlength="10" maxlength="200"'),'full','至少 10 个字符，在接收设备上输入同一密码。')+
  field('再输入一次',input('repeat','','password','autocomplete="new-password" required minlength="10" maxlength="200"'),'full')+
  note('密码无法找回。请使用单独的新密码。','fine full'),direct?'生成配对码':'生成加密文件')
}
const pairInput=label=>form('deviceRead',
 field('选择'+label+'图片',input('ticketImage','','file','accept="image/png,image/jpeg,image/webp"'),'full','可用手机拍摄二维码，或从相册选取清晰原图。')+
 field('或粘贴'+label,area('ticket','','maxlength="3500" autocomplete="off" spellcheck="false" placeholder="SUAT1.…"'),'full'),'读取'+label)
const current=d=>$('[data-stage]',d)
function paint(d,html){
 if(!d.open)return
 current(d).innerHTML=html
 $('.dialog-body',d).scrollTop=0
 d.scrollTop=0
}
async function displayCode(d,code){
 const out=d.mode==='send'
 const title=out?'发送码':'回传码'
 const img=await QRCode.toDataURL(code,{errorCorrectionLevel:'M',margin:4,width:932,color:{dark:'#102e28',light:'#ffffff'}}).catch(()=>'')
 if(!d.open||d.paired||d.break)return
 paint(d,note(out?'在接收设备选择「在这里接收」，读取下面的发送码。再用本机读取对方的回传码。':'请用发送设备读取下方回传码。连接成功后，两边都会显示相同的核对数字。')+
 `<div class="device-code">${img?`<img src="${img}" alt="${title}">`:''}<div class="mini-actions">${btn('复制'+title,'copy',code,'Copy','link')}${img?`<a class="link" href="${img}" download="深理日常-${title}.png">保存图片</a>`:''}</div></div>`+
 (out?pairInput('回传码'):note('等候发送端确认。请勿关闭此窗口。','fine')))
}
function handle(d,type,value){
 if(!d.open)return
 const out=d.mode==='send'
 if(type==='failed'){
   d.break=true
   paint(d,hint(value,'TriangleAlert','warn')+(out&&d.bytes?'<div data-files></div>':'')+`<div class="mini-actions">${btn('重新配对','deviceStart',d.mode,'RefreshCw')}</div>`)
   if(out&&d.bytes)fileActions(d,d.bytes)
 }else if(type==='connected'||type==='ready'){
   if(type==='ready')d.approved=true
   if(type==='connected')d.paired=value
   if(!d.paired)return
   paint(d,note('请查看另一台设备，确认两边的数字完全一致。数字不同请关闭窗口。')+
    `<div class="device-digits" aria-label="核对数字 ${d.paired}">${d.paired.slice(0,3)} ${d.paired.slice(3)}</div>`+
    (out&&!d.approved?note('请先在接收设备确认这组数字。')+`<div class="mini-actions">${btn('取消连接','close')}</div>`:
     `<div class="formend">${btn('取消连接','close')}${btn(out?'一致，发送文件':'一致，允许接收','deviceApprove','','Check','btn primary')}</div>`))
 }else if(type==='receiving')paint(d,note('正在接收加密文件…'))
 else if(type==='sent'){
  d.bytes=null
  paint(d,hint('加密文件已送达。请在接收设备输入密码，核对内容后再保存。','Check')+`<div class="formend">${btn('完成','deviceDone','','Check','btn primary')}</div>`)
 }else if(type==='received'){
  if(!isLocked(value))return handle(d,'failed','收到的文件未加密，已拒绝。')
  d.received=value
  paint(d,note('文件已接收，连接已结束。输入发送时设置的密码。')+form('deviceOpen',
    field('加密密码',input('secret','','password','required autocomplete="off" maxlength="200"'),'full'),'解密并核对')+'<div data-files></div>')
  fileActions(d,value)
 }
}
function open(mode){
 if(!['file','send','receive'].includes(mode))return
 const d=dialog(mode==='file'?'生成加密文件':mode==='send'?'发送到另一台设备':'接收文件',
   `<div data-stage aria-live="polite">${mode==='receive'?note('先在另一台设备选择「从这里发送」，生成配对码。')+pairInput('发送码'):exportForm(mode)}</div>`,'device-dialog')
 d.mode=mode
 d.addEventListener('close',()=>{
  d.link?.stop()
  d.bytes=null;d.received=null;d.link=null
 },{once:true})
}
register({
 devices:deviceMenu,
 deviceDone:()=>{closeAll();go('me/settings')},
 deviceStart:(mode,b)=>{b?.closest('.device-dialog')?.close();open(mode)},
 deviceApprove:async(_,b)=>{
   const d=b.closest('dialog')
   if(!d.paired)return
   if(d.mode==='send'){
     if(!d.approved||!isLocked(d.bytes))return
     paint(d,note('正在发送加密文件，请保持两台设备的页面打开。'))
     await d.link.send(d.bytes)
   }else{
     d.link.approve()
     paint(d,note('已允许接收。请在发送设备上确认并发送。'))
   }
 }
},{
 devicePrepare:async(v,f)=>{
  const d=f.closest('dialog')
  if(v.secret!==v.repeat)throw Error('两次输入的密码不一致。')
  const doc=v.scopeCopy==='study'?academicCopy(db):snapshot(db,{rooms:!!v.withRooms})
  if(v.scopeCopy==='study'&&!doc.data.events.length&&!doc.data.grades.length)throw Error('本机还没有课程、考试或成绩。')
  const bytes=await encodeBackup(doc,v.secret)
  if(!d.open)return
  if(d.mode==='file'||bytes.length>maxDirect){
   paint(d,note(bytes.length>maxDirect?'超过 32 MB，请下载加密文件后传输。':'在另一台设备的「设备间传输」中选择「导入文件」。')+'<div data-files></div>')
   fileActions(d,bytes);return
  }
  d.bytes=bytes
  paint(d,note('正在准备本机连接…'))
  try{
    d.link=deviceLink(true,(type,value)=>handle(d,type,value))
    await displayCode(d,await d.link.begin())
  }catch(e){d.link?.stop();handle(d,'failed',e.message)}
 },
 deviceRead:async(v,f,fd)=>{
  const d=f.closest('dialog')
  const photo=fd.get('ticketImage')
  const code=v.ticket.trim()||(photo?.size&&await imageCode(photo))
  if(!code)throw Error('请选择二维码图片或粘贴配对码。')
  if(!d.open)return
  const outgoing=d.mode==='send'
  if(!d.link)d.link=deviceLink(outgoing,(type,value)=>handle(d,type,value))
  try{
    const answer=await d.link.read(code)
    if(!d.open||d.paired||d.break)return
    if(answer)await displayCode(d,answer)
    else paint(d,note('正在连接两台设备…'))
  }catch(e){
    if(e.name==='Error')throw e
    d.link.stop();handle(d,'failed','无法建立连接。请重新配对，或改用加密备份文件。')
  }
 },
 deviceOpen:async(v,f)=>{
   const d=f.closest('dialog')
   if(!d.received||!isLocked(d.received))throw Error('接收未完成。')
   const doc=await decodeBackup(d.received,v.secret)
   if(!d.open)return
   if(doc.format==='suat-study/1')mergeAcademic(doc)
   else restorePreview(doc,true)
 }
},{
 ticket:(v,el)=>{if(v.trim()&&el.form?.elements.ticketImage)el.form.elements.ticketImage.value=''}
},{
 ticketImage:(_,el)=>{if(el.files?.length&&el.form?.elements.ticket)el.form.elements.ticket.value=''},
 scopeCopy:(v,el)=>{for(const group of el.form.querySelectorAll('[data-scope]'))group.hidden=group.dataset.scope!==v}
})

