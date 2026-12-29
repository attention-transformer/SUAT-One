import {followsItem,cleanFollows,followable,soon,freshMatches} from './news-focus.mjs'
import {db,rt,save,commit,api,refresh,mark} from './state.mjs'
import {campus,refs,matches,matcher,flat,places} from './data.mjs'
import {today,fullDate,validDate,shortDate,relative,when,offset,id} from './domain.mjs'
import {resultBlocks,$,$$,esc,icon,btn,ib,href,more,did,blank,dialog,close,toast,ask,section,panel,note,hint,row,reference,external,refsList,register,render,go,status,picks,star,form,field,input,area,select,check,search,download,submit,showError,emit,titlebar,subnav} from './ui.mjs'
import {headline,interested} from './home.mjs'
import {captureButton} from './capture.mjs'
import {isOriginal} from './mp-issues.mjs'
import {directNews,directRefresh,pauseSources,remote} from './sync-manager.mjs'
import {mpPanel} from './connect.mjs'
import {digestButton,mpDigests} from './digest.mjs'
import {mailInbox,mailTasks} from './mail.mjs'
export const newsTabs=[['news','校园消息'],['briefs','日报与周报'],['mail','个人邮箱'],['todos','邮件待办'],['subscriptions','我的关注']]
const suggested=['图书馆','竞赛','讲座','教务','奖学金','创业','书院','计算机','志愿','医保','人工智能','生物医学','科研','夏令营']
const sources=[{id:'book',title:'学生手册简报',url:refs.handbook.url+'briefing'},...campus.feeds]
const fromSource=(n,id)=>id==='originals'?isOriginal(n):id==='*'?!!n.account:n.account===id||n.source===id||n.also?.includes(id)
const categories=['全部','通知','讲座','活动','科研','机会','校园','简报']
export function feedStatus(){
 const f=rt.feedInfo
 return (rt.backend||f?.remote?`<div class="sync-mark">${f?.running?`${icon('RefreshCw')}<span>正在更新 <span id="progress">${f.progress} / ${f.progressTotal||f.count}</span></span>`:f?.checked?`${icon('Clock3')}<span>上次检查 ${esc(when(f.checked))}</span>`:note('尚未联网更新')}</div>`:note('当前为离线快照，最近采集于 '+(campus.snapshotAt||campus.checked)+'。'))+
  (f?.lastError?hint(f.lastError,'TriangleAlert','warn'):'')+
  (f?.reports?.length?note('上次有 '+f.reports.filter(r=>r.count).length+' / '+f.count+' 个来源返回可用条目。','fine'):'')+
  `<div class="mini-actions">${directNews()?btn(f?.running?'暂停更新':'手机更新',f?.running?'pauseFeeds':'phoneNews','','RefreshCw','btn'):rt.backend?btn('检查更新','refreshNews','','RefreshCw','btn',f?.running?'disabled':''):f?.remote?btn('刷新目录','pullHub','','RefreshCw','btn'):btn('连接移动服务','go','me/connect','Smartphone','link')}${btn('来源明细','feedSources','','List','link')}</div>`
}
function sourceDialog(){
 const reports=rt.feedInfo?.reports||[],day=today()
 const rows=sources.map(s=>{
  const check=reports.find(r=>r.id===s.id)
  const items=rt.feed.filter(n=>fromSource(n,s.id))
  const dates=items.map(n=>n.date).filter(v=>validDate(v)&&v<=day).sort()
  const date=dates.at(-1)
  const recent=date&&offset(day,date)<30
  const missed=!!check&&!check.count
  const summary=check?[check.reason||'上次读到 '+check.count+' 条',check.checked?'检查于 '+when(check.checked):'',missed&&check.success?'上次成功 '+when(check.success):'',missed&&(!directNews()||db.phoneAuto)?'将自动重试':''].filter(Boolean).join(' · '):'随包资料'
  return {...s,date,summary,recent,missed,count:items.length}
 })
 const misses=rows.filter(v=>v.missed).length
 const modes=[['','全部栏目'],['recent','近 30 天有日期'],['older','近期日期缺失'],['missed','上次未读到（'+misses+'）']]
 const el=dialog('消息来源明细',
  note('共 '+sources.length+' 个公开栏目和目录。标注日期取自已收录的公开页面，实际发布时间请核对原文。跨栏目转载会合并。')+
  `<div class="source-controls">${search('findSource','查学院、书院或栏目')}${select('sourcePeriod',modes,'','aria-label="检查范围"')}</div>`+
  `<div data-source-count class="fine" role="status"></div><div class="source-list"></div>`+
  note('私密群聊、需登录通知和仅图片内容不在公开栏目中。公众号单独检查。','fine')+
  `<div class="mini-actions">${btn('查看 11 个公众号','matrix','','MessageCircle','btn small')}</div>`)
 const filter=$('[name=sourcePeriod]',el),query=$('[name=findSource]',el)
 const show=()=>{
  const part=filter.value
  const list=rows.filter(r=>(!query.value.trim()||matches(query.value,r.title,r.group||'简报',new URL(r.url).hostname))&&
    (!part||part==='recent'&&r.recent||part==='older'&&!r.recent||part==='missed'&&r.missed))
  $('[data-source-count]',el).textContent='显示 '+list.length+' 个栏目'+(part==='older'?'，包含日期较早或没有完整日期的栏目。':'')
  $('.source-list',el).innerHTML=list.map(s=>`<div><div class="spread">${external(s.title,s.url)}${s.count?btn('查看 '+s.count+' 条','onlySource',s.id,'ChevronRight','link'):''}</div><span class="meta">${esc(s.summary)}　${s.date?'最近标注 '+esc(s.date):'日期待核'}</span></div>`).join('')||
    note(part==='missed'&&!misses&&reports.length?'上次检查每个栏目均有返回。':part==='missed'&&!reports.length?'需要 Windows 版完成一次联网检查。':'没有匹配的栏目，可以调整关键词或筛选范围。')
 }
 filter.addEventListener('change',show)
 query.addEventListener('input',show)
 show()
}
function upcoming(rows){
 const list=soon(rows)
 if(!list.length)return ''
 return panel(section('未来两周',status(list.length+' 条')),list.slice(0,5).map(({n,day,time,kind})=>{
  const own=db.events.find(e=>e.source==='公开消息'&&e.url===n.url)
  const label=offset(day)===0?'今天':offset(day)===1?'明天':shortDate(day)
  return `<div class="story-row"><button class="news-main" type="button" ${did('news',n.id)}><span class="rowtext"><span class="meta">${esc(label)} ${esc(time)}　${esc(kind)}</span><strong>${esc(n.title)}</strong></span></button>${own?ib('查看日程','event',own.id,'CalendarCheck'):ib('添加提醒','newsEvent',n.id,'CalendarPlus')}</div>`
 }).join('')+note('简报相关日期可能是活动结束日。点击标题核对原文，添加时可以调整日期。','fine'))
}
function newsPage(update=false){
 const tab=rt.tab,sub=tab==='subscriptions',brief=tab==='briefs',q=rt.newsQuery||''
 const type=brief?rt.briefType||'全部':sub?'全部':rt.newsFilter
 const origin=tab==='news'&&(sources.find(s=>s.id===rt.newsSource)||rt.mpSelection&&rt.mpSelection.id===rt.newsSource&&rt.mpSelection)
 const read=rt.newsDate==='还未读'?new Set(db.read):null
 const match=matcher(q),day=today()
 const rows=rt.feed.filter(n=>
 (!origin||fromSource(n,origin.id))&&
 (!sub||interested(n))&&
 (brief?n.group==='简报'&&(type==='全部'||(type==='周报'?n.weekly:!n.weekly)):type==='全部'||n.group===type)&&
 (rt.newsDate!=='即将举行'||n.event>=day)&&
 (rt.newsDate!=='近 7 天'||(n.date||n.observed)&&offset(day,n.date||n.observed)>=0&&offset(day,n.date||n.observed)<7)&&
 (rt.newsDate!=='还未读'||!read.has('news:'+n.id))&&
 (rt.newsDate!=='近 30 天'||(n.date||n.observed)&&offset(day,n.date||n.observed)>=0&&offset(day,n.date||n.observed)<30)&&
 (!q||match(n.title,n.location,n.sourceName,n.accountName||'',n.group)))
 const blocks=resultBlocks({
  upcoming:brief?'':upcoming(rows),
  list:`<div class="result-count spread">${note('共 '+rows.length+' 条','fine')}${(q||rt.newsDate!=='所有日期'||type!=='全部')?btn('清除筛选','resetNews','','X','link'):''}</div>`+
    (rows.length?rows.slice(0,rt.newsLimit).map(n=>headline(n,!brief)).join('')+(rows.length>rt.newsLimit?btn('再看 '+Math.min(25,rows.length-rt.newsLimit)+' 条','moreNews','','ChevronDown','link'):''):sub?blank('还没有匹配的消息','设置感兴趣的学院、项目或关键词，匹配时会收进这里。',btn('管理关注','interests','','Plus'),'Bookmark'):blank('没有匹配的条目','试试另一个词或放宽日期范围。',btn('清空筛选','resetNews'),'Search'))
 },update)
 if(update)return
 const feed=panel('',(origin?`<div class="spread source-limit"><strong>${esc(origin.title)}</strong>${btn('查看全部来源','resetNews','','X','link')}</div>${origin.id==='originals'?note('包括学校各栏目链接和已收录的公众号原文。页面标明转载栏目，作者以微信原文为准。','fine'):''}`:'')+`<div class="controls">${search('newsQuery','搜索标题、来源或活动地点',q)}${select('newsAge',brief?['所有日期','近 7 天','近 30 天','还未读']:['所有日期','近 7 天','近 30 天','即将举行','还未读'],rt.newsDate,'aria-label="筛选日期" class="compact-select"')}</div>`+
  (sub?'':picks(brief?['全部','日报','周报']:categories,type,brief?'briefType':'newsKind'))+
  blocks.list)
 const following=cleanFollows(db.profile.followed)
 const right=`<aside class="stack">${blocks.upcoming}${brief?panel(section('万事通团队'),note('这里收录学生手册站点公开发布的简报目录和原文入口。日期会有空缺，公众号文章可能需要在微信中打开。')+refsList(['daily','weekly','handbook'])+btn('查看公众号','matrix','','MessageCircle','link')):panel(section('我的关注',btn('管理','interests','','SlidersHorizontal','link')),db.profile.interests.length||following.length?`${following.length?note('已关注 '+following.length+' 个来源','fine'):''}<div class="keywords">${db.profile.interests.map(w=>btn(w,'wordNews',w,'','pick')).join('')}</div>`:note('选几个关键词，优先找到与你有关的活动和通知。'))}
 ${panel(section('消息来源'),feedStatus()+note((directNews()?db.phoneAuto?'手机在前台时每 6 小时检查一次。':'可用手机直接更新，建议连接无线网络。':rt.backend?'本机服务每 6 小时更新公开目录。':'')+'活动按活动日排列，其他内容按来源日期排列。','fine'))}
 ${panel(section('原站入口'),refsList(['w112','l9','w47','w1916','w328','g9']))}</aside>`
 return (brief?mpPanel()+mpDigests():'')+`<div class="double">${feed}${right}</div>`
}
export function news(){
 if(rt.tab==='briefs'&&rt.newsDate==='即将举行')rt.newsDate='所有日期'
 const controls=rt.tab==='mail'?(rt.backend?reference('email','link','学校邮箱官网'):''):rt.tab==='todos'?href('打开收件箱','inbox/mail','Mail','btn'):(rt.tab==='news'?captureButton():'')+digestButton()+(rt.tab==='subscriptions'?btn('管理关注','interests','','SlidersHorizontal','btn'):'')
 return titlebar('消息中心',controls)+subnav('inbox',newsTabs)+(rt.tab==='mail'?mailInbox():rt.tab==='todos'?mailTasks():newsPage())
}
function retryButton(){
 const f=rt.feedInfo
 if(!directNews()||f?.running||!f?.reports?.length)return ''
 const missing=sources.length-f.reports.filter(r=>r.count).length
 return missing>0?btn('只补读未读到的 '+missing+' 个来源','pullFeeds','incomplete','RefreshCw','btn small'):''
}
function phoneNews(){
 if(!directNews())return
 const running=!!rt.feedInfo?.running
 const text=running?'正在更新 '+rt.feedInfo.progress+' / '+rt.feedInfo.progressTotal:rt.feedInfo?.checked?'上次检查 '+when(rt.feedInfo.checked):'尚未从手机更新'
 const body=section('公开消息',status(db.phoneAuto?'前台自动':'手动'))+
 note('手机会访问 '+campus.feeds.length+' 个校内外栏目、万事通简报及其 GitHub 公开数据。建议使用无线网络。')+
 note('无需登录，无需连接电脑。开启自动更新后，使用 App 时每 6 小时检查一次。暂时读不到的栏目会保留上次内容。')+
 `<p class="fine" data-phone-step role="status">${esc(text)}</p>`+
 (rt.feedInfo?.lastError?hint(rt.feedInfo.lastError,'Info','warn'):'')+
 `<div data-retry-sources>${retryButton()}</div>`+
 `<div class="mini-actions">${btn(running?'暂停更新':'立即更新',running?'pauseFeeds':'pullFeeds','','RefreshCw','btn primary')}${btn(db.phoneAuto?'关闭自动更新':'开启自动更新','phoneAuto','','','link')}${btn('查看来源','feedSources','','','link')}</div>`
 dialog('手机更新',body,'phone-updates')
}
window.addEventListener('suat-data',e=>{
 const step=$('[data-phone-step]')
 if(!step)return
 if(e.detail==='progress')step.textContent='正在更新 '+rt.feedInfo.progress+' / '+rt.feedInfo.progressTotal
 else if(e.detail==='connect'&&!rt.feedInfo?.running){
  const reports=rt.feedInfo?.reports||[]
  step.textContent=rt.feedInfo?.lastError||'已检查 '+reports.length+' 个来源，其中 '+reports.filter(r=>r.count).length+' 个有内容。'
  const pause=step.parentNode.querySelector('[data-act=pauseFeeds]')
  if(pause){pause.dataset.act='pullFeeds';pause.textContent='立即更新'}
  const retry=step.parentNode.querySelector('[data-retry-sources]')
  if(retry)retry.innerHTML=retryButton()
 }
})
register({
 phoneNews,
 phoneAuto:async()=>{
  if(!directNews())return
  db.phoneAuto=!db.phoneAuto
  const ok=await save('phoneAuto')
  close();render()
  toast(!ok?'本次设置未能持久保存':db.phoneAuto?'已开启前台自动更新':'已改为手动更新')
  if(db.phoneAuto)directRefresh()
 },
 pauseFeeds:()=>{if($('[data-phone-step]'))close();pauseSources()},
 pullFeeds:async mode=>{
  if($('[data-phone-step]'))close()
  if(remote.busy)return toast('正在更新，请稍候')
  const incomplete=mode==='incomplete'
  toast(incomplete?'开始补读，离开应用将暂停':'开始读取公开栏目，离开应用将暂停')
  const done=await directRefresh(true,incomplete)
  const f=rt.feedInfo
  toast(f?.lastError||(done?'已更新，'+f.reports.filter(r=>r.count).length+' 个来源返回可用消息':'刚刚检查过，请间隔 1 分钟再试'))
 },
 newsKind:k=>{rt.newsFilter=k;rt.newsLimit=25;render()},
 briefType:k=>{rt.briefType=k;rt.newsLimit=25;render()},
 moreNews:()=>{rt.newsLimit+=25;render()},
 resetNews:()=>{rt.newsSource='';rt.newsDate='所有日期';rt.newsFilter='全部';rt.briefType='全部';rt.newsQuery='';rt.newsLimit=25;render()},
 onlySource:id=>{
  if(!sources.some(s=>s.id===id))return
  rt.newsSource=id;rt.newsQuery='';rt.newsFilter='全部';rt.newsDate='所有日期';go('inbox/news')
 },
 wordNews:q=>{rt.newsSource='';rt.newsQuery=q;rt.newsFilter='全部';rt.newsDate='所有日期';go('inbox/news')},
 refreshNews:async()=>{
  const {started,feed}=await api('feed/update',{})
  rt.feedInfo=feed;toast(started?'正在按栏目更新公开消息':feed.running?'已经在更新':'刚刚已检查，稍后再试');render()
 },
 feedSources:sourceDialog,
 interests:()=>{
  const active=db.profile.interests,following=cleanFollows(db.profile.followed)
  const channels=mp=>followable.filter(a=>!!a.mp===mp).sort((a,b)=>Number(following.includes(b.id))-Number(following.includes(a.id))).map(a=>check('follow',a.title,following.includes(a.id),a.id)).join('')
  const el=dialog('管理关注',form('interests',`<details class="full"><summary>公众号与公开栏目　<span data-follow-count>已关注 ${following.length} 个</span></summary>
   <div class="follow-filter">${search('findFollow','搜索公众号、学院或栏目','','maxlength="64" enterkeyhint="search"')}
   <span class="fine" role="status" data-follow-result></span></div>
   <div class="keyword-options follow-list">${channels(true)}</div>
   <details data-follow-more><summary>校内外公开栏目与简报</summary><div class="keyword-options follow-list">${channels(false)}</div></details></details><div class="full keyword-options">${suggested.map(x=>check('interest',x,active.includes(x),x)).join('')}</div>`+
   field('其他关键词',area('keywords',active.filter(k=>!suggested.includes(k)).join('，'),'maxlength="420" placeholder="例如 光学成像、数学建模"'),'full','用逗号或换行分隔。只匹配标题、来源、地点和类型。')+
   `<div class="full">${check('notice','页面打开时提醒新匹配的近期消息',db.profile.newsAlert)}</div>`,'保存关注'))
  const find=$('[name=findFollow]',el),more=$('[data-follow-more]',el)
  const rows=new Map(followable.map(a=>[a.id,flat([a.title,a.group,a.mp?'公众号':'公开栏目'].join(' '))]))
  const checks=$$('[name=follow]',el)
  let expanded=false,filtering=false
  const update=()=>{
   const term=flat(find.value)
   if(term&&!filtering)expanded=more.open
   let shown=0,others=0,count=0
   for(const item of checks){
    const visible=rows.get(item.value).includes(term)
    item.closest('label').hidden=!visible
    if(item.checked)count++
    if(visible){shown++;if(more.contains(item))others++}
   }
   if(term)more.open=!!others
   else if(filtering)more.open=expanded
   more.hidden=!!term&&!others
   filtering=!!term
   $('[data-follow-count]',el).textContent='已关注 '+count+' 个'
   $('[data-follow-result]',el).textContent=!term?'':shown?'找到 '+shown+' 个来源，已勾选的其他来源会保留。':'没有匹配的来源，试试书院名或简称。'
  }
  find.addEventListener('input',update)
  find.addEventListener('focus',()=>requestAnimationFrame(()=>{
   if(document.activeElement!==find)return
   const viewport=$('.dialog-body',el)
   const start=viewport.getBoundingClientRect().top
   const field=find.closest('.follow-filter').getBoundingClientRect()
   if(field.top<start+8)viewport.scrollTop-=start+8-field.top
  }))
  find.addEventListener('keydown',e=>{
   if(e.key==='Enter'&&!e.isComposing)e.preventDefault()
   if(e.key==='Escape'&&find.value){e.preventDefault();e.stopPropagation();find.value='';update()}
  })
  el.addEventListener('change',e=>{if(e.target.name==='follow')update()})
 }
},{
 interests:async(v,f,fd)=>{
   const next=[...new Set([...fd.getAll('interest'),...v.keywords.split(/[,，、\n]/).map(s=>s.trim()).filter(Boolean)])]
   if(next.length>32)throw new Error('请将关注项控制在 32 个以内。')
   const profile={...db.profile,followed:cleanFollows(fd.getAll('follow')),interests:next,newsAlert:!!v.notice}
   await commit({profile,alertedNews:rt.feed.filter(n=>followsItem(n,profile)).map(x=>x.id)})
   close();render();toast('关注已更新')
 }
},{newsQuery:v=>{rt.newsQuery=v;rt.newsLimit=25;newsPage(true)}},{newsAge:v=>{rt.newsDate=v;rt.newsLimit=25;newsPage(true)}})
window.addEventListener('suat-data',e=>{
 if(!['sync','connect','shared'].includes(e.detail)||!db.profile.newsAlert||!db.profile.interests.length&&!db.profile.followed?.length)return
 const recent=freshMatches(rt.feed,db.profile,db.alertedNews)
 if(!recent.length)return
 db.alertedNews=[...recent.map(n=>n.id),...db.alertedNews].slice(0,3000)
 save('alertedNews');toast('新收录 '+recent.length+' 条近期关注消息','',{text:'查看',act:'go',id:'inbox/subscriptions'})
})
