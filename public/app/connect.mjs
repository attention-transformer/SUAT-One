import {readingSource,isOriginal,publicKey} from './mp-issues.mjs'
import accounts from '../data/accounts.json' with {type:'json'}
import {rt,db,api,refresh} from './state.mjs'
import {when,shortDate} from './domain.mjs'
import {$,$$,btn,ib,icon,esc,row,go,emit,section,hint,external,dialog,note,copy,toast,ask,panel,register,status} from './ui.mjs'
const school='https://jw.suat-sz.edu.cn/student/for-std/course-table'
const sources='https://github.com/kale2222/suat-handbook/blob/main/scripts/briefing/sources.json'
const label={courses:'个人课表',exams:'考试安排',grades:'成绩单',rooms:'全校开课'}
const local=()=>rt.backend&&rt.school&&rt.mpStatus
const accountStatus=()=>rt.mpStatus||{}
const itemCount=a=>rt.mpItems.filter(m=>m.account===a.id).length
export function mpPanel(){
 const s=accountStatus()
 const seen=accounts.filter(itemCount).length
 const count=rt.feed.filter(isOriginal).length
 const copy=rt.mpItems.length?'已归属 '+seen+' 个号，共 '+rt.mpItems.length+' 篇，含往期记录。':'还未收录指定账号的文章。'
 return `<section class="mp-strip"><span class="rowtext"><strong>11 个校园公众号</strong><span class="meta">${esc(copy+(s.enabled?'定时读取已开启。':'可逐号查看。'))}</span></span><div class="mini-actions">${btn('按账号查看','matrix','','MessageCircle','btn primary')}${count?btn('原文索引 · '+count,'mpNews','originals','','link'):''}</div></section>`
}
function accountsView(){
 const s=accountStatus(),running=s.busy
 const reports=s.sources||[]
 const good=reports.filter(r=>r.state==='ok'&&r.checked>=s.readAt&&s.readAt).length
 const stage=running==='team'?'正在检查公开简报':running==='direct'?'正在读取 '+s.progress+' / '+accounts.length:running==='login'?'正在打开微信读书':s.waiting?'需要登录':s.enabled?'定时读取中':'未开启直连'
 const ck=(title,act,ico,cls)=>btn(title,'mpAction',act,ico,cls,running?'disabled':'')
 const managed=local()?`<div class="mini-actions">${!s.enabled&&!s.visible?ck('登录微信读书','login','ExternalLink','btn primary'):''}
 ${s.visible||s.enabled?ck(s.enabled?'立即检查':'授权读取 11 个账号','direct','RefreshCw','btn primary'):''}
 ${ck('检查简报','team','CalendarRange','btn')}
 ${s.visible||s.enabled?btn('暂停并关窗','mpAction','pause','','link'):''}
 ${s.enabled&&!s.visible?ck('登录管理','login','ExternalLink','link'):''}</div>`:''
 return `<div class="spread">${section('文章更新')}${status(local()?stage:rt.feedInfo?.success?'公开资料':'随包资料',s.enabled&&!s.waiting?'jade':'slate')}</div>`+
  (local()?note('直连只读各账号最新可见文章，每 2 小时检查一次。公开简报每 4 小时补录。两路都可能漏收历史或同批文章。'):note(rt.feedInfo?.success?'公开简报可补充部分原文。逐个账号登录读取请用 Windows 版。':window.SUAT_NATIVE?'使用手机更新可补充公开简报。逐个账号登录读取请用 Windows 版。':'当前显示随包资料。连接移动服务可更新公开简报。'))+
  (s.reason?hint(s.reason,'Info',s.waiting?'warn':''):'')+managed+
  (s.readAt?note('最近一轮直连 '+when(s.readAt)+'，读取成功 '+good+' / 11 个。','fine'):'')+
  (s.teamOK?note('最近检查公开简报 '+when(s.teamOK)+'。','fine'):'')+
  `<div class="mp-catalog">${accounts.map(a=>{
    const report=reports.find(r=>r.id===a.id),articles=rt.mpItems.filter(m=>m.account===a.id)
    const latest=articles[0],summary=report?.state==='ok'?'直连成功':report?.state==='login'?'需登录':report?.state==='empty'?'本次无可识别条目':report?.state==='pause'?'稍后再试':report?.state==='failed'?'读取失败':latest?readingSource(latest):'等待首次读取'
    return `<div class="mp-entry"><button type="button" data-act="mpDetail" data-id="${a.id}"><span class="rowtext"><strong>${esc(a.name)}</strong><span class="meta">${esc(summary)}${report?.checked?'　'+esc(when(report.checked)):''}</span></span><span>${articles.length} 篇 ${icon('ChevronRight',16)}</span></button>${ib('复制'+a.name,'copy',a.name,'Copy')}</div>`
   }).join('')}</div>`+
  (rt.mpItems.length?`<div class="mini-actions">${btn('查看 11 个号的文章','mpNews','*','','btn')}</div>`:'')+
  note('学校栏目中的外链只在能核对发布账号时归入上表。往期收录不代表本轮有更新。','fine')+
  `<div class="mini-actions">${external('查看账号名单依据',sources)}${external('万事通公开简报','https://suat-handbook.netlify.app/briefing')}</div>`
}
function eduView(){
 const s=rt.school||{},visible=local()&&s.visible
 const state=s.busy?'正在处理':({ready:'可预览',waiting:'等待读取',login:'请在原站登录',error:'连接未完成',empty:'未读到数据',landing:'教务首页',selection:'核对学期',noRows:'学期课表为空'})[s.stage]||'未连接'
 const action=(name,key,ico,cls)=>btn(name,'academicAction',key,ico,cls,s.busy?'disabled':'')
 const list=s.records||[]
 if(window.SUAT_NATIVE){
  const mode=({grades:'grades',exams:'exams',rooms:'rooms'})[rt.tab]||'courses'
  const tools=Object.entries(label).map(([key,name])=>btn(name,'openSchool',key,'ExternalLink',mode===key?'btn primary':'btn')).join('')
  return section('在手机上连接教务')+note('在学校页面自行登录，选择学期或查询范围。等表格显示后，点底部的“核对当前页”。')+
   `<div class="mini-actions">${tools}</div>`+
   note('全校开课请在教务菜单中进入查询页。一次只读取当前已展示的结果，其他分页请使用汇总导出文件。登录失败时可在电脑上读取或导入文件。')+
   hint('不读取登录密码。未确认的表格只在内存中保留 15 分钟。学校网页可能保持登录，请在原站退出。','Info')+
   `<div class="mini-actions">${btn('从文件导入','import',({grades:'成绩',exams:'考试',rooms:'教室'})[mode]||'课程','FileUp','btn')}${external('在浏览器打开',school,'link')}</div>`
 }
 return `<div class="spread">${section('学校统一身份认证')}${status(local()?state:'本机服务未连接',s.stage==='ready'?'jade':'slate')}</div>`+
 (!visible?note('在学校原站完成登录，选择学期，分别核对课表、考试和成绩。查询教室排课时请先打开全校开课结果。'):'')+
 (s.note?hint(s.note,'Info',s.stage==='error'?'warn':''):'')+
 `<div class="mini-actions">${local()?action(visible?'回到教务窗口':'打开教务登录','open','ExternalLink',visible?'btn':'btn primary'):external('打开教务原站',school,'btn primary')}
 ${visible?action('同步课表、考试和成绩','sync','RefreshCw','btn primary')+action('读取已打开的表格','scan','FileUp','btn')+action('刷新教务页','reload','RefreshCw','link'):''}
 ${btn('从文件导入','import',rt.tab==='grades'?'成绩':rt.tab==='exams'?'考试':rt.tab==='rooms'?'教室':'课程','FileUp','link')}</div>`+
 (visible?`<div class="mini-actions">${action(s.auto?'暂停自动刷新':'每 15 分钟检查','toggle','Clock','link')}${action('断开并清除预览','close','','link')}</div>`:'')+
 (list.length?section('读取结果')+list.map(r=>row(label[r.mode],r.count+' 行 · '+r.via+' · '+when(r.at)+(r.issues?' · '+r.issues+' 处需核对':''),'academicPreview',r.mode,'CalendarRange',status(r.changed?'有变化':'核对',r.changed?'gold':'jade'))).join(''):'')+
 (s.lastCheck?note('最近检查 '+when(s.lastCheck),'fine'):'')+
 (local()?note('同步时会在本机打开考试与成绩页，并读取所选学期课表（含实验课）。自动刷新只更新预览。预览最多保留 30 分钟，关闭独立窗口后清除。退出账号请在学校原站办理。','fine'):hint('直连需要 Windows 本机服务。手机和离线版可以从文件导入。'))+
 note('分页、筛选会影响读取范围。全校开课表需要包含授课校区和日期时间地点人员。','fine')
}
function redraw(){
 for(const [kind,view] of [['mp',accountsView],['edu',eduView]]){
   const box=$('[data-connector="'+kind+'"]')
   if(!box)continue
   const target=document.activeElement,focus=box.contains(target),a=target?.dataset.act,id=target?.dataset.id
   box.innerHTML=view()
   if(focus)($$('[data-act]',box).find(el=>el.dataset.act===a&&el.dataset.id===id)||$('button:not([disabled])',box))?.focus({preventScroll:true})
 }
}
let lastDetected=0
window.addEventListener('suat-links',()=>{
 redraw()
 const changes=(rt.school?.records||[]).filter(v=>v.changed&&v.at>lastDetected)
 if(!changes.length)return
 lastDetected=Math.max(...changes.map(v=>v.at))
 if(rt.school?.auto&&!document.hidden)toast('已打开的教务数据有变化，请核对后再更新。')
})
async function perform(domain,mode){
 if(!local())return toast('请先运行新版 Windows 服务。')
 if(domain==='accounts'&&mode==='direct'&&!rt.mpStatus.enabled&&!await ask('开启公众号定时读取？','使用独立窗口中的微信读书登录状态，每两小时读取这 11 个账号的可见文章标题、日期及原文链接。可以随时暂停。','开启读取'))return
 if(domain==='education'&&mode==='sync'&&!rt.school.direct&&!await ask('读取本人的教务数据？','在专用浏览器里打开考试和成绩页，读取所选学期课表、实验课、校历和已打开的表格。未保存的预览会被本次结果替换。','读取并预览'))return
 if(domain==='education'&&mode==='toggle'&&!rt.school.auto&&!await ask('定时刷新打开的教务页？','每 15 分钟重新加载已打开的教务查询页，仅更新预览。未保存的筛选可能重置。','开启刷新'))return
 try{
  await api(domain,{mode,consent:true})
  await refresh()
  redraw()
 }catch(e){toast(e.message,'warn')}
}
register({
 matrix:()=>dialog('校园公众号',`<div data-connector="mp">${accountsView()}</div>`,'wide'),
 mpAction:mode=>perform('accounts',mode),
 mpNews:id=>{
   const a=accounts.find(x=>x.id===id)
   rt.mpSelection=id==='originals'?{id,title:'微信原文索引'}:{id:a?.id||'*',title:a?.name||'11 个校园公众号'}
   rt.newsSource=rt.mpSelection.id;rt.newsDate='所有日期';rt.newsFilter='全部';rt.newsQuery='';go('inbox/news')
 },
 mpDetail:id=>{
   const a=accounts.find(v=>v.id===id)
   if(!a)return
   const posts=rt.mpItems.filter(i=>i.account===id)
   const r=accountStatus().sources?.find(s=>s.id===id)
   dialog(a.name,(r?.success?note('最近直连成功 '+when(r.success)):'')+(posts.length?posts.slice(0,48).map(i=>{
     const n=rt.feed.find(x=>publicKey(x.url)===publicKey(i.url))
     return row(i.title,[i.date?(i.channel==='column'?'栏目日期 ':'')+i.date:'发布日期待核',readingSource(i)].join('　'),'news',n?.id||i.id,'BookOpen')
   }).join(''):hint('目前没有收录这个账号的文章。可复制名称到微信查看原文。'))+
    `<div class="mini-actions">${btn('复制名称','copy',a.name,'Copy')}${posts.length?btn('筛选本号文章','mpNews',id,'Search','btn primary'):''}</div>`)
 },
 education:()=>dialog('连接教务',`<div data-connector="edu">${eduView()}</div>`,'wide'),
 openSchool:kind=>{
  if(window.SUAT_NATIVE&&Object.hasOwn(label,kind))window.DailyChannel?.postMessage(JSON.stringify({type:'education',kind}))
 },
 academicAction:mode=>perform('education',mode)
})

