import {db,rt,save,api,fav,toggle} from './state.mjs'
import {campus,clubs,bibliography,refs,flat,matches} from './data.mjs'
import {today,plus,validDate,when,fullDate,shortDate,relative,weekday,timeNow,offset,hasOverlap,cleanEvent} from './domain.mjs'
import {resultBlocks,$,$$,esc,icon,asset,btn,ib,href,more,did,blank,dialog,topModal,close,ask,toast,copy,section,panel,note,hint,row,external,reference,refsList,register,render,go,status,picks,star,form,field,input,area,select,check,search,download,submit,safeURL,mapButton,emit,titlebar,subnav} from './ui.mjs'
import {openEvent} from './agenda.mjs'
import {headline,interested} from './home.mjs'
import {boardPage,trailPage,editLead,trackList} from './community.mjs'
export const exploreTabs=[['events','讲座与活动'],['mentors','导师'],['papers','论文'],['labs','科研与竞赛'],['clubs','社团'],['board','同学互助'],['trail','我的跟进']]
const mx=()=>rt.page*18
const loadMore=n=>mx()<n?`<div class="load-wrap">${btn('再看 '+Math.min(18,n-mx())+' 项','expMore','','ChevronDown')}</div>`:''
const allSchools=Array.from(new Set(campus.people.map(p=>p.school)))
const allScopes=Array.from(new Set(campus.people.map(p=>p.scope)))
const mentorById=id=>campus.people.find(p=>p.id===id)
const interests=['医学影像','OCT','大模型','机器人','神经科学','人工智能','材料','药物','芯片']
const relatedTerms={OCT:['光学相干断层','光学相干层析'],医学影像:['医学成像','图像重建'],大模型:['语言模型','LLM'],人工智能:['人工智能','机器学习','深度学习','AI'],机器人:['具身智能'],芯片:['集成电路','微电子']}
const termsFor=q=>[q,...(relatedTerms[q]||Object.entries(relatedTerms).filter(([k,v])=>v.some(word=>flat(q)===flat(word))).map(([k])=>k))]
export const mentorMatch=(q,p)=>termsFor(q.trim()).some(t=>matches(t,p.name,p.role,p.school,p.scope,...p.tags))
const mentorUrl=p=>p?.url||p?.via||''
const interestButtons=(tags,action)=>`<div class="topic-tags">${tags.map(t=>btn(t,action,t,'','keyword')).join('')}</div>`
const rawRef=id=>refs[id]
const references=(ids,title)=>panel(section(title),ids.map(id=>refs[id]?row(refs[id].title,'','resource',id,'ArrowUpRight'):'').join(''))
const leadsPanel=()=>panel(section('我的跟进',more('全部记录','explore/trail')),trackList(4))
const currentTalks=()=>rt.feed.filter(r=>['讲座','活动'].includes(r.group))
function overlapEvent(n){
 if(!n.event||!n.time)return null
 try{
  const e=cleanEvent({date:n.event,title:n.title,start:n.time,end:n.end})
  return db.events.find(x=>!x.done&&n.url!==x.url&&hasOverlap(e,x))
 }catch{return null}
}
const notOver=n=>n.event>today()||n.event===today()&&(!n.end||n.end>timeNow())
function eventTile(n){
 const conflict=overlapEvent(n),added=db.events.some(x=>x.url===n.url&&x.source==='公开消息')
 return `<div class="lecture-row"><button type="button" class="lecture-link" ${did('news',n.id)}>
 <time datetime="${esc(n.event)}"><span>${esc(n.event.slice(5,7))}月</span><strong>${esc(n.event.slice(8))}</strong><span>${esc(weekday(n.event))}</span></time>
 <span class="lecture-desc"><span class="meta">${esc(n.time||'时间待核')}${n.end?' – '+esc(n.end):''}${added?status('已加入','jade'):conflict?status('时间冲突','gold'):''}</span>
 <strong>${esc(n.title)}</strong><span class="meta">${icon('MapPin',15)}${esc(n.location||n.sourceName)}</span></span>
 </button>${added?star('news',n.id):ib('加入日程','newsEvent',n.id,'CalendarPlus')}</div>`
}
function eventPage(update=false){
 const filter=rt.eventFilter||'最近发布'
 const talks=currentTalks().filter(n=>matches(rt.query,n.title,n.sourceName,n.location,n.group))
 const up=talks.filter(n=>n.event&&notOver(n)).sort((a,b)=>(a.event+a.time).localeCompare(b.event+b.time))
 const visible=talks.filter(n=>filter==='最近发布'||filter===n.group||(filter==='有时间地点'&&n.time&&n.location)||(filter==='我的关注'&&interested(n)))
 const blocks=resultBlocks({upcoming:
  section('即将举行',status(up.length+' 场',up.length?'jade':''))+
  (up.length?up.map(eventTile).join(''):note(rt.query?'暂无匹配且已确认日期的预告。':'公开目录里暂无日期明确的预告。可查看下面的活动消息。'))+
  note('只把确认过活动日期的消息列在这里。参加条件和临时变更需查看原文。','fine'),list:
 (visible.length?visible.slice(0,mx()).map(r=>headline(r)).join('')+loadMore(visible.length):blank('没有匹配的消息','试试其他主题，或调整关注范围。',btn('管理关注','interests','','Bell'),'CalendarSearch'))},update)
 if(update)return
 const body=`<div class="controls">${search('exploreQuery','搜索讲座主题、主办单位或地点',rt.query)}</div>`+blocks.upcoming
 const feed=picks(['最近发布','讲座','活动','有时间地点','我的关注'],filter,'eventFilter')+blocks.list
 return `<div class="double"><div class="stack">${panel('',body,'event-index')}${panel(section('活动消息',more('消息中心','inbox/news')),feed)}</div><div class="stack">
 ${panel(section('安排我的时间'),row('找空档','按照我的课表查空闲时段','findTime','','CalendarSearch')+row('关注活动主题',db.profile.interests.join('、')||'按关键词筛选校园消息','interests','','Bell')+row('组队参加','与同学分享一份活动邀请','postEdit','活动组队','Users'))}
 ${leadsPanel()}${references(['w51','siatlecture','l11','w284','w2924'],'常用活动栏目')}</div></div>`
}
function mentorList(update=false){
 const filters=rt.filters
 const school=filters.ms||'',scope=filters.mt||'',marked=!!filters.monly
 const list=campus.people.filter(p=>(!school||p.school===school)&&(!scope||scope===p.scope)&&(!marked||fav('mentor',p.id))&&mentorMatch(rt.query,p))
 const content=list.length?list.slice(0,mx()).map(p=>`<div class="person-line">
  <button type="button" class="person-btn" ${did('mentor',p.id)}>
    <span class="person-title"><strong>${esc(p.name)}</strong><span class="meta">${esc(p.role||p.scope)}</span></span>
    <span class="person-college">${esc(p.school)}${p.scope==='校外导师'?status('校外'):''}</span>
    <span class="meta">${esc(p.tags.slice(0,4).join('　')||'研究方向见个人主页')}</span>
  </button>${star('mentor',p.id)}</div>`).join('')+loadMore(list.length):
 blank('没有匹配的导师','部分主页没有提取到方向标签，可以减少筛选条件或查原目录。',btn('清除筛选','mentorReset'),'Users')
 const blocks=resultBlocks({count:note('找到 '+list.length+' 条导师记录'),list:content},update)
 if(update)return
 const listHead=`<div class="controls mentor-filters">${search('exploreQuery','教师姓名、学院或方向',rt.query)}${select('mentorSchool',[['','全部院系'],...allSchools],school,'aria-label="选择院系" class="compact-select"')}${select('mentorScope',[['','全部导师'],...allScopes],scope,'aria-label="导师类别" class="compact-select"')}</div>
 <div class="spread list-marks">${blocks.count}${check('mentorsSaved','只看收藏',marked)}</div>`
 return `<div class="double"><div>${panel('',listHead+blocks.list,'directory-panel')}</div><aside class="stack">
 ${panel(section('研究方向',btn('清除筛选','mentorReset','','','link')),interestButtons(interests,'mentorTopic')+note('方向词来自公开主页，近义词会一起匹配。关键词仅供检索，招生资格和课题详情请查教师原页。','fine'))}
 ${leadsPanel()}${panel(section('导师目录'),note('整理自研招网的 '+campus.people.length+' 条校内外导师记录。有 '+campus.people.filter(p=>p.tags.length).length+' 条提取到方向关键词。')+refsList(['w336','w337','w2850','w2851','book29']))}</aside></div>`
}
function showMentor(key){
 const p=mentorById(key);if(!p)return
 const tracking=db.applications.find(t=>t.url&&t.url===mentorUrl(p))
 const similar=campus.people.filter(r=>r.id!==key).map(r=>[r,r.tags.filter(t=>p.tags.includes(t)).length]).filter(([r,n])=>n>=2).sort((a,b)=>b[1]-a[1]).slice(0,3)
 dialog('导师资料',section(p.name,star('mentor',p.id))+note([p.school,p.role,p.scope].filter(Boolean).join('　'))+
   (p.tags.length?section('主页关键词')+interestButtons(p.tags,'mentorTopic'):note('未提取研究关键词，请从个人主页核对研究方向。'))+
   `<div class="mini-actions">${external('查看教师主页',p.url,'btn primary')}${tracking?btn('已有跟进','leadDetail',tracking.id,'Flag'):btn('加入跟进','mentorLead',p.id,'Flag')}${btn('检索相关论文','mentorPaper',p.id,'Files')}</div>`+
   note('请以主页为准核对招生情况。论文检索按姓名筛选，可能有重名。','fine')+
   (similar.length?section('方向相关的老师')+similar.map(([r,n])=>row(r.name,r.school+'　'+n+' 个共同关键词','mentorReplace',r.id,'UserRound')).join(''):'')+`<div class="references">${external('研招网目录',p.via)}${reference('book29')}</div>`)
}
const paperLink=p=>p?.doi&&/^10\.\d{4,9}\/\S+$/i.test(p.doi)?'https://doi.org/'+p.doi:p?.url
export function papersIndex(){
 return [...new Map([...rt.papers.items,...bibliography.items,...db.savedPapers].map(p=>[p.id,p])).values()]
}
const paperBy=id=>papersIndex().find(p=>p.id===id)
const cite=p=>[p.authors,p.title,p.venue,p.date,paperLink(p)].filter(Boolean).join('. ')
const openAccess=p=>p.access?status('开放获取','jade'):''
const dateNote=p=>p.date&&p.date>today()?'预排刊期 '+p.date:p.date||'日期未标明'
function publication(p){
 return `<div class="publication"><button type="button" ${did('paper',p.id)}><strong lang="en">${esc(p.title)}</strong><span class="meta">${esc(p.authors)}</span><span class="meta">${esc(dateNote(p))}${p.venue?'　'+esc(p.venue):''}${openAccess(p)}</span></button>${star('paper',p.id)}</div>`
}
const sources=[['suat','深理工 · OpenAlex'],['all','全部机构 · OpenAlex'],['medical','医学 · Europe PMC']]
function papersPage(update=false){
 const f=rt.filters,query=rt.paperQuery||''
 const current=rt.papers,items=f.library?papersIndex().filter(p=>fav('paper',p.id)):current.items
 const visible=items.filter(p=>(!f.oa||p.access)&&matches(rt.query,p.title,p.venue,p.authors,p.date,p.doi))
 const feedback=rt.paperError?hint(rt.paperError,'TriangleAlert','warn'):''
 const lookup=`<form data-form="paperLookup" class="lookup-form">
 <div class="controls">${search('paperTerms','关键词或研究者姓名',query,'maxlength="100"')}${select('paperSource',sources,rt.paperSource||'suat','class="compact-select" aria-label="选择论文库"')}
 <button type="submit" class="btn primary" ${rt.paperLoading?'disabled':''}>${icon(rt.paperLoading?'RefreshCw':'Search')}${rt.paperLoading?'检索中':'联网检索'}</button></div>
 <div class="error" role="alert" hidden></div></form>`+
 feedback+note(rt.backend?'联网检索时，关键词会提交给所选的公开数据库。未联网时可筛选随附的深理工题录。':'离线版可按下方筛选框查题录。使用 Windows 本机服务可在这里联网检索。','fine')+
 `<div class="mini-actions">${btn('恢复本地题录','paperReset','','RotateCcw','link')}${external('OpenAlex','https://openalex.org/')}${external('Europe PMC','https://europepmc.org/')}</div>`
 const filter=`<div class="controls">${search('exploreQuery','在当前结果中筛选',rt.query)}${check('openAccess','开放获取',f.oa)}${check('libraryOnly','只看收藏',f.library)}</div>`
 const blocks=resultBlocks({count:status(visible.length+' 篇'),list:
 (visible.length?visible.slice(0,mx()).map(publication).join('')+loadMore(visible.length):blank('暂无匹配题录','可缩短检索词或试试英文论文题目。',btn('重置','paperReset'),'Files'))},update)
 if(update)return
 const list=section(f.library?'收藏的论文':current.source+' 题录',blocks.count)+filter+
 (f.library?'':note(when(current.at)+' 收录快照。数据库命中 '+Number(current.total||0).toLocaleString('zh-CN')+' 条，当前载入 '+items.length+' 篇。日期采用数据库刊期。','fine'))+
 blocks.list
 return `<div class="double"><div class="stack">${panel(section('查找论文'),lookup)}${panel('',list)}</div><aside class="stack">
 ${references(['l2','l35','l24','l16','l17','l15'],'图书馆支持')}${leadsPanel()}
 ${panel(section('题录与全文'),note('作者显示可能截短。引用前请在出版社页面核对作者、卷期和页码。开放获取依据数据库标记，全文权限由来源决定。'))}
 </aside></div>`
}
function paperDetail(id){
 const p=paperBy(id);if(!p)return toast('未找到此题录')
 const t=db.applications.find(t=>t.url===paperLink(p))
 dialog('论文题录',`<div class="paper-title"><h3 lang="en">${esc(p.title)}</h3>${star('paper',p.id)}</div>`+note(p.authors)+
 `<dl class="facts"><dt>来源</dt><dd>${esc(p.venue||'未标明')}</dd><dt>刊期</dt><dd>${esc(dateNote(p))}</dd>${p.doi?`<dt>DOI</dt><dd>${esc(p.doi)}</dd>`:''}</dl>
 <div class="mini-actions">${external(p.doi?'出版社页面':'题录页面',paperLink(p),'btn primary')}${p.doi?external('数据库原页',p.url,'btn'):''}${btn('复制题录','paperCopy',id,'Copy')}
 ${t?btn('阅读笔记','leadDetail',t.id,'NotebookPen'):btn('开始阅读记录','paperLead',id,'NotebookPen')}</div>`+
 note('作者与刊期可能不完整。正式引用前请核对原文。','fine'))
}
const researchGroups=[
 ['科研平台',['lab','lab1','reg','lab28','lab26','lab6','lab8','w1123','w1311','w1518','w215','w20','w24','w25','w269','ibhe']],
 ['竞赛与实习',['w1916','w1913','mathmodel','cx','credit','chip','w1210','w1419','bmejob','labjob','w1222','w1526','camp','siati','w2916']],
 ['升学与交流',['w332','w333','w44','camp97','camp98','camp99','camp100','siatm','w40','w41','coop']],
 ['研究团队',['w146','w1411','w132','w156','w177','w1610','w1611','w1612','w1613','w2315','w2320','w2325','w2330','w2335','w266','w226','w2112']],
 ['科研成果',campus.resources.filter(r=>r.category==='科研与产业').map(r=>r.id)]
]
function labs(update=false){
 const group=researchGroups.find(([g])=>g===rt.labGroup)||researchGroups[0]
 const show=group[1].map(rawRef).filter(r=>r&&matches(rt.query,r.title,r.fields,r.category))
 const rows=show.map(r=>`<div class="opportunity">${row(r.title,r.status,'resource',r.id,'ArrowUpRight')}${ib('加入跟进','resourceLead',r.id,'Flag')}${star('resource',r.id)}</div>`).join('')
 const projects=rt.feed.filter(n=>n.group==='机会'&&matches(rt.query,n.title,n.sourceName))
 const blocks=resultBlocks({list:(rows||blank('此分类没有匹配项','试试切换分类，或查看下方机会消息。','','FlaskConical')),announcements:
 (projects.slice(0,mx()).map(n=>headline(n)).join('')||note('没有匹配的公开消息。'))+loadMore(projects.length)},update)
 if(update)return
 return `<div class="double"><div class="stack">${panel('',picks(researchGroups.map(g=>g[0]),group[0],'labIndex')+`<div class="controls">${search('exploreQuery','搜索平台、仪器、竞赛与团队',rt.query)}</div>`+
 (group[0]==='科研平台'?hint('可查看公开设备和平台资料。培训、预约、收费与可用机时请登录对应平台核实。','Microscope'):'')+
 blocks.list)}
 ${panel(section('竞赛与招募消息'),note('包含往期公告和结果，当前是否开放需查原文。','fine')+blocks.announcements)}</div>
 <aside class="stack">${leadsPanel()}${references(['book29','w336','lab1','l2'],'开始科研轮转')}</aside></div>`
}
export const clubIndex=clubs.map((c,i)=>({...c,id:'club-'+i,group:/队$/.test(c.name)?'院队':'社团'}))
function clubPage(update=false){
 const list=clubIndex.filter(c=>matches(rt.query,c.name,c.unit,c.group))
 const blocks=resultBlocks({count:status(list.length+' 项'),list:
 (list.length?list.map(c=>`<div class="opportunity">${row(c.name,c.unit+' · '+c.group,'club',c.id,/足球|篮球|排球|羽毛球|乒乓|户外/.test(c.name)?'Volleyball':'Users')}${star('club',c.id)}</div>`).join(''):blank('没有匹配的社团','可以查看其他书院公开目录。','','Users'))},update)
 if(update)return
 return `<div class="double">${panel(section('曙光书院社团与院队',blocks.count),
 note('已整理的公开条目。招新时间、资格和其他书院的社团可在相关入口查看。','fine')+
 `<div class="controls">${search('exploreQuery','找社团或院队',rt.query)}</div>`+
 blocks.list)}
 <div class="stack">${panel(section('约同学一起去'),note('写一条招新或活动邀请，保存后自行转发。')+`<div class="mini-actions">${btn('写邀请','postEdit','社团招新','Pencil','btn primary')}${href('同学互助','explore/board','Users','link')}</div>`)}
 ${references(['book44','w27','w287','w2910','w2914','w2916','w2922','w3021'],'书院与志愿服务')}</div></div>`
}
const views={events:eventPage,mentors:mentorList,papers:papersPage,labs,clubs:clubPage,board:boardPage,trail:trailPage}
export function explore(){
 return titlebar('探索',rt.tab==='trail'?'':href('我的跟进','explore/trail','Flag','btn'))+subnav('explore',exploreTabs)+views[rt.tab]()
}
function firstPage(){rt.page=1;render()}
function selectMentorTopic(term=''){
 rt.query=term;rt.filters.ms='';rt.filters.mt='';rt.filters.monly=false
 for(const d of $$('dialog[open]'))d.close()
 if(rt.tab!=='mentors')go('explore/mentors')
 else{firstPage();window.scrollTo({top:0,behavior:'instant'})}
}
let paperRequest=0
register({
 expMore:()=>{rt.page++;render()},
 eventFilter:v=>{rt.eventFilter=v;firstPage()},
 mentor:showMentor,mentorTopic:selectMentorTopic,
 mentorReplace:key=>{close();showMentor(key)},
 mentorReset:()=>selectMentorTopic(),
 mentorLead:id=>{const p=mentorById(id);editLead({title:p.name+' · '+p.school,url:mentorUrl(p),type:'导师与课题组',note:p.tags.join('、')})},
 mentorPaper:key=>{
  const p=mentorById(key);rt.paperSource='suat';rt.paperQuery=p.name.replace(/^[\u3400-\u9fff·\s]+/u,'')||p.name
  go('explore/papers')
 },
 paper:paperDetail,paperCopy:id=>copy(cite(paperBy(id))),
 paperLead:id=>{const p=paperBy(id);editLead({title:p.title,type:'论文阅读',url:paperLink(p),note:cite(p)+'\n\n研究问题\n\n方法与证据\n\n我的疑问\n'})},
 paperReset:()=>{paperRequest++;rt.papers=bibliography;rt.paperSource='suat';rt.paperQuery='';rt.paperLoading=false;rt.paperError='';rt.query='';rt.filters.library=false;rt.filters.oa=false;firstPage()},
 labIndex:g=>{rt.labGroup=g;rt.query='';firstPage()},
 resourceLead:id=>{const r=refs[id];if(r)editLead({title:r.title,type:r.category==='竞赛与机会'?'竞赛与项目':'科研与实验室',url:r.url})},
 newsLead:id=>{const n=rt.feed.find(n=>n.id===id);if(n)editLead({title:n.title,url:n.url,type:n.group==='机会'?'竞赛与项目':'其他',note:n.sourceName})},
 club:id=>{
  const c=clubIndex.find(c=>c.id===id)
  if(c)dialog('社团与院队',section(c.name,star('club',id))+note(c.unit+' · '+c.group)+`<div class="mini-actions">${external('查看书院介绍',c.url,'btn primary')}${btn('加入跟进','clubLead',id,'Flag')}${btn('设提醒','clubEvent',id,'CalendarPlus')}</div>`+note('以上是书院公开目录。活动和招新情况请向组织方确认。','fine'))
 },
 clubLead:id=>{const c=clubIndex.find(c=>c.id===id);if(c)editLead({title:c.name,type:'社团',url:c.url})},
 clubEvent:id=>{const c=clubIndex.find(c=>c.id===id);if(c)openEvent({title:'了解'+c.name+'招新',kind:'待办',date:today(),url:c.url})}
},{
 paperLookup:async(v,f)=>{
  if(!rt.backend)throw new Error('本机服务未连接。可先在已有题录中筛选。')
  const seq=++paperRequest
  rt.paperQuery=v.paperTerms.trim();rt.paperSource=v.paperSource;rt.paperLoading=true;rt.paperError='';render()
  try{
   const result=await api('papers',{q:rt.paperQuery,scope:v.paperSource})
   if(seq!==paperRequest)return
   rt.papers=result;rt.filters.library=false;rt.filters.oa=false
   if(rt.tab==='papers'){rt.query='';rt.page=1}
  }catch(e){if(seq===paperRequest)rt.paperError='公开数据库暂时没有响应。已保留原有题录，请稍后重试。'}
  finally{if(seq===paperRequest){rt.paperLoading=false;if(rt.view==='explore'&&rt.tab==='papers')render()}}
 }
},{
 exploreQuery:v=>{rt.query=v;rt.page=1;views[rt.tab](true)},paperTerms:v=>rt.paperQuery=v
},{
 mentorSchool:v=>{rt.filters.ms=v;firstPage()},mentorScope:v=>{rt.filters.mt=v;firstPage()},
 mentorsSaved:(v,b)=>{rt.filters.monly=b.checked;firstPage()},openAccess:(v,b)=>{rt.filters.oa=b.checked;firstPage()},
 libraryOnly:(v,b)=>{rt.filters.library=b.checked;firstPage()},paperSource:v=>rt.paperSource=v
})
window.addEventListener('suat-fav',e=>{
 const {type}=e.detail
 if(type==='paper'){
   if(rt.filters.library&&rt.tab==='papers')render()
 }
 if(type==='mentor'&&rt.filters.monly&&rt.tab==='mentors')render()
})

