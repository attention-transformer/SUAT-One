import {rt,api,onDevice,refresh} from './state.mjs'
import {when,today} from './domain.mjs'
import {btn,form,field,input,check,dialog,toast,ask,note,hint,status,register,reference} from './ui.mjs'

const labels={mailbox:'邮箱独立密码',client:'客户端专用密码'}
const instructions={
 mailbox:'用学校邮箱里单独设置的密码。已开启微信安全登录时，请选客户端专用密码。',
 client:'在学校邮箱的「设置 → 邮箱绑定」里生成，仅使用分配给本应用的密码。'
}
const allowed=s=>s.methods?.includes('mailbox')===true
function checkTime(t){
 const stamp=when(t)
 return stamp.startsWith(today()+' ')?stamp.slice(11):stamp
}

export function imapPanel(detail=false){
 const s=rt.mail?.imap
 if(!s||!rt.backend)return ''
 const name=s.progress?'正在接收 '+s.progress.done+' / '+s.progress.total:s.activity==='connecting'?'正在验证收件箱':s.activity==='saving'?'正在保存':s.activity?'正在检查新邮件':
  s.issue?'连接需要处理':s.paused&&s.active?'已暂停':s.connected?s.watching?'正在监听新邮件':'定时收信':'未连接'
 const actions=[]
 const action=(label,cmd,icon,cls='btn')=>actions.push(btn(label,'imapCommand',cmd,icon,cls))
 if(!s.active&&!s.count&&!s.activity)actions.push(btn(s.issue?'重新连接':'连接学校邮箱','imapDialog',allowed(s)&&(!s.issue||s.method==='mailbox')?'mailbox':'client','Mail','btn primary'))
 if(s.active&&!s.activity){
  if(s.paused)action('继续收信','resume','RefreshCw')
  else {action('立即检查','pull','RefreshCw');action('暂停','pause','Pause','link')}
 }
 if(s.keep||s.active||s.activity||s.count||s.issue)action(s.activity?'停止并移除':'移除授权','forget','Unlink','text-danger')
 const label=s.active?detail?(labels[s.method]||labels.client):'自动收信':'只读收信'
 const info=s.since?'最近检查 '+checkTime(s.since)+'。'+(s.count?'已处理 '+s.count+' 封，分为 '+s.types+' 类。':'最近 7 天没有邮件。'):
  s.activity?'只读收信和分类，完成后自动更新列表。':allowed(s)?'自动收取最近 7 天的邮件，按课程、讲座等分类。只读，不会改变原邮箱的已读状态。':'使用学校邮箱生成的客户端专用密码。'
 return '<div class="connection-status" role="status"><strong>'+label+'</strong>'+status(name,s.activity?'blue':s.issue?'gold':s.connected?'jade':'slate')+'</div>'+
 note(info)+
 (s.autoReceived?note('本次连接已自动收到 '+s.autoReceived+' 封，最近来信 '+checkTime(s.lastArrival)+'。'):'')+
 (s.connected?note((s.watching?'来信时更新，每 3 分钟再核对一次。':'每 3 分钟检查一次。'),'fine'):'')+
  (s.active&&s.since?note(s.keep?'密码已在本机加密保存，重启服务后保留连接设置。':'本次有效，关闭本机服务后需重新输入密码。','fine'):'')+
 (s.clipped?hint('仅显示最近 7 天内较新的 60 封。','Info'):'')+
 (s.issue?hint(s.issue+(s.next?' 下次检查 '+when(s.next):''),'TriangleAlert','warn'):'')+
 '<div class="mini-actions">'+actions.join('')+'</div>'
}
async function imapDialog(preferred){
 if(!onDevice())return toast('请在 Windows 完整版中连接学校邮箱。')
 const s=(await api('status')).mail?.imap
 if(!s)return toast('请先更新 Windows 完整版。')
 if(s.active||s.activity||s.count)return toast('可在收件箱里管理现有连接。')
 if(preferred==='mailbox'&&!allowed(s))return toast('本机服务版本较旧，请启动新版后使用邮箱独立密码。')
 const selected=allowed(s)&&(preferred==='mailbox'||s.issue&&s.method==='mailbox')?'mailbox':'client'
 const method=allowed(s)?'<fieldset class="full imap-method"><legend class="visually-hidden">密码类型</legend>'+
  ['mailbox','client'].map(key=>'<label><input type="radio" name="imapMethod" value="'+key+'" '+(key===selected?'checked':'')+'><span>'+labels[key]+'</span></label>').join('')+
  '</fieldset>':input('imapMethod','client','hidden')
 const fields=method+'<p class="full muted imap-guide" aria-live="polite">'+instructions[selected]+'</p>'+
  field('学校邮箱或学号',input('user','','text','required autofocus maxlength="100" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="学号或完整校园邮箱"'),'full','只填学号时，自动补全 @stu.suat-sz.edu.cn')+
  field(labels[selected],input('pass','','password','required minlength="6" maxlength="256" autocomplete="new-password" spellcheck="false" autocapitalize="off" aria-describedby="imap-guard"'),'full imap-password')+
  '<div class="full imap-guard" id="imap-guard">请勿填写学校统一身份认证密码。</div>'+
  '<div class="full imap-consent">'+
  check('consent','我已开启 IMAP，同意本机只读收取最近 7 天的最多 60 封邮件并自动分类。',false,'yes','required')+
  (s.supported?check('keep','用当前 Windows 账户加密保存密码，下次启动时自动连接。'):'')+'</div>'+
  '<details class="full imap-scope"><summary>连接方式与隐私</summary>'+
  note('学校邮箱的「设置 → 收发信设置」中可开启 IMAP。只连接腾讯企业邮箱 imap.exmail.qq.com，使用 TLS 加密。')+
  note('本机服务运行时自动检查。每封正文最多读取 96 KB，不下载附件，不更改已读状态。分类只在本机生效。')+
  note('默认不保存密码。邮件内容只保留在本机服务和当前页面的内存中。移除授权后清除本机连接和本次收到的副本。')+
  reference('email','link','打开学校邮箱')+'</details>'
 const d=dialog('只读连接学校邮箱',form('imapConnect',fields,'授权收信','','autocomplete="off" method="dialog"'),'imap-dialog editor')
 const f=d.querySelector('form')
 const wipe=()=>{f.elements.pass.value=''}
 f.addEventListener('change',e=>{
  if(e.target.name!=='imapMethod')return
  wipe()
  f.elements.consent.checked=false
  if(f.elements.keep)f.elements.keep.checked=false
  f.querySelector('.imap-password span').textContent=labels[e.target.value]
  f.querySelector('.imap-guide').textContent=instructions[e.target.value]
  f.querySelector('.error').hidden=true
 })
 window.addEventListener('pagehide',wipe)
 d.addEventListener('close',()=>{wipe();window.removeEventListener('pagehide',wipe)},{once:true})
}
register({imapDialog,async imapCommand(command){
 if(command==='forget'&&!await ask('移除邮箱直连？','断开收信并清除保存的密码和本次收到的邮件副本。学校邮箱中的原件、其他导入副本和企业微信绑定均不受影响。','移除授权',true))return
 await api('imap/'+command,command==='forget'?{confirm:true}:{})
 await refresh(true)
}},{
 async imapConnect(v,f,data){
  const raw=v.user.trim(),method=v.imapMethod
  const user=/^\d{6,18}$/.test(raw)?raw+'@stu.suat-sz.edu.cn':raw
  if(!/^[a-z0-9_+.-]{1,64}@(?:stu\.)?suat-sz\.edu\.cn$/i.test(user))throw Error('请填写学号，或以 @stu.suat-sz.edu.cn、@suat-sz.edu.cn 结尾的邮箱地址。')
  if(!Object.hasOwn(labels,method)||v.consent!=='yes')throw Error('请选择密码类型并确认只读收信范围。')
  if(!v.pass.trim()||method==='client'&&/\s/.test(v.pass))throw Error('请核对'+labels[method]+'，确认没有多余的空格。')
  // Keep secrets out of navigation, persistent state and retries after a service restart.
  const payload={user,method,pass:v.pass,consent:true,keep:v.keep==='yes'}
  v.pass='';data.delete('pass');f.elements.pass.value=''
  try{
   await api('imap/connect',payload,false)
   if(f.closest('dialog')?.open)f.closest('dialog').close()
   toast('正在验证学校邮箱，收信后会自动分类。')
   await refresh(true)
  }finally{payload.pass=''}
 }
})
