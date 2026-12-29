import {rt,db,save,commit,mark,toggle,fav} from './state.mjs'
import {campus,services,refs,places,placeById,landmarks,building,spotById,evidence,matches,matcher,flat,guessSpot,checklist} from './data.mjs'
import {today,plus,fullDate,shortDate,validDate,weekday,when,id,relative,eventEnd,eventSort,eventTime,scheduleOn,stats,timeNow} from './domain.mjs'
import {$,$$,esc,btn,ib,href,icon,section,status,panel,search,field,form,input,check,select,blank,row,reference,external,dialog,topModal,close,closeAll,did,go,emit,ask,toast,star,register,render,picks,note,hint,safeURL,more,copy} from './ui.mjs'
import {directPlace,facilityNotices} from './place-find.mjs'
import {roomAnswer} from './rooms.mjs'
import {findSpots} from './routes.mjs'
import {clubIndex,papersIndex,mentorMatch} from './explore.mjs'
import {keyOf,messages,specificMail} from './mail-index.mjs'
const guide=campus.handbook
const types={
 service:['办事','service','ClipboardList'],place:['设施','facility','MapPin'],spot:['地图','locate','Map'],resource:['来源','resource','Globe'],book:['手册','book','BookOpen'],
 mentor:['导师','mentor','UserRound'],club:['社团','club','Users'],paper:['论文','paper','Files'],news:['消息','news','Newspaper'],
 mail:['邮件','letter','Mail'],event:['日程','event','CalendarDays'],lead:['跟进','leadDetail','Flag'],post:['互助','post','HeartHandshake'],link:['个人链接','personalLink','Link'],page:['功能','go','LayoutGrid']
}
const labels=Object.fromEntries(Object.entries(types).map(([k,v])=>[k,v[0]]))
const pages=[
 ['study/agenda','我的日程','待办 提醒 空档 日历 时间'],['study/week','周课表','课程 教学 日程 上课 导入 排课'],['study/exams','考试安排','考试 周 期末 考场 座位'],['study/grades','成绩与绩点','GPA 平均分 学分 查询'],['study/rooms','查教室','空教室 自习 教室 空闲'],['study/planner','培养与转专业','专业 培养方案 转系 选课'],['study/tools','学习工具','专注 实验 数据拟合 物理 番茄钟'],
 ['campus/services','校园办事','服务 校园卡 电费 热水 医疗 缴费'],['campus/places','校园设施','自习室 健身 打印 餐厅 讨论间'],['campus/bus','校园巴士','公交 校车 接驳 环线 瑶光 路线 班车 B929 深理工西门 明珠校区 M176 西丽湖地铁站 深理工西丽校区'],['campus/handbook','深理工手册','指南 入学 新生 万事通'],['campus/fresh','新生清单','报到 宿舍 军训'],['campus/life','生活记录','账本 预算 支出 还书 取件 报修 评价'],
 ['map','校园地图','3D 三维 漫游 路线 怎么走 导航'],['explore/events','讲座与活动','学术会议 预告 报名'],['explore/mentors','导师检索','老师 教师 教授 方向 实验室 科研轮转'],['explore/papers','论文检索','OpenAlex 医学 文献 SCI DOI'],['explore/labs','科研与竞赛','公共仪器 共享 培训 大创 实习 机会 交流 升学'],['explore/clubs','社团与院队','组织 志愿者'],['explore/board','同学互助','分享 拼车 求助 约球 组队 搭子 失物招领 二手 闲置'],['explore/trail','我的跟进','申请 进度 计划 笔记'],
 ['inbox/news','校园消息','资讯 公告 通知 新闻'],['inbox/briefs','日报与周报','公众号 万事通 简报'],['inbox/mail','个人邮箱','企业微信 机器人 审批 同步 导入 邮件 EML'],['inbox/todos','邮件待办','截止日期 讲座 识别'],['inbox/subscriptions','我的关注','订阅 关键词'],
 ['me/saved','我的收藏','收藏夹 自定义 链接'],['me/sources','校园数据来源','目录 核对 核验 信息 来源'],['me/settings','设置与备份','导出 恢复 还原 隐私 密码 主题 夜间 深色 审批']
]
const result=(type,key,title,meta='',words='')=>({type,key,title,meta,words})
const serviceItem=r=>result('service',r.id,r.name,r.category,r.body)
const placeItem=p=>result('place',p.id,p.name,[p.area,p.hours,evidence[p.evidence]].filter(Boolean).join('　'),[p.category,p.detail,p.keywords,p.guide,p.campus,p.access,p.window].join(' '))
const newsItem=n=>result('news',n.id,n.title,[n.sourceName,n.event||n.date].filter(Boolean).join('　'),n.group+' '+(n.location||''))
const mentorItem=p=>result('mentor',p.id,p.name,p.school+'　'+p.role,p.tags.join(' ')+' '+p.scope)
const linkItem=r=>result('link',r.id,r.title,safeURL(r.url))
const clubItem=c=>result('club',c.id,c.name,c.unit,c.group)
const resourceItem=r=>result('resource',r.id,r.title,r.category,r.fields||'')
const bookItem=r=>result('book',r.id,r.title,r.category,r.headings.join(' '))
const paperItem=p=>result('paper',p.id,p.title,p.venue||p.authors,[p.authors,p.doi,p.date].join(' '))
const mailItem=m=>result('mail',keyOf(m),m.subject||'邮件无主题',[m.senderName||m.senderEmail,when(m.date)].filter(Boolean).join('　'))
const spotItem=p=>result('spot',p.id,building(p.id),p.label,p.short)
const timetableItem=e=>result('event',e.id,e.title,[e.date,eventTime(e),e.location].filter(Boolean).join('　'),e.kind+' '+e.teacher+' '+e.note)
const searchResults=(q,scope,mail)=>{
 const results=[],match=matcher(q),t=flat(q),now=Date.now(),day=today()
 const add=(item,bonus=0,matched=false)=>{
   if(scope!=='全部'&&scope!==labels[item.type])return
   if(!matched&&!match(item.title,item.meta,item.words))return
   const title=flat(item.title)
   item.score=(title===t?125:title.startsWith(t)?90:title.includes(t)?65:flat(item.meta).includes(t)?42:7)+bonus
   results.push(item)
 }
 pages.forEach(([id,title,words])=>add(result('page',id,title,'',words),22))
 if(scope==='全部'||scope==='日程'){
  const relevant=[]
  for(const e of db.events){
   const item=timetableItem(e)
   if(match(item.title,item.meta,item.words))relevant.push({e,item})
  }
  relevant.sort((a,b)=>eventSort(a.e,b.e))
  for(const {e,item} of relevant)add(item,eventEnd(e)>now?20:0,true)
 }
 services.forEach(s=>add(serviceItem(s),17))
 places.filter(p=>p.evidence!=='model').forEach(p=>add(placeItem(p),19))
 guide.forEach(h=>add(bookItem(h),12))
 db.customLinks.forEach(l=>add(linkItem(l),9))
 if(scope==='全部'||scope==='地图')findSpots(q).forEach(p=>add(spotItem(p),p.main?7:0,true))
 if(scope==='全部'||scope==='导师')campus.people.filter(p=>mentorMatch(q,p)).forEach(p=>add(mentorItem(p),12,true))
 rt.feed.forEach(n=>add(newsItem(n),n.event&&n.event>=day?18:5))
 db.applications.forEach(t=>add(result('lead',t.id,t.title,t.stage+'　'+t.type,t.note),8))
 db.board.filter(p=>!p.hidden).forEach(p=>add(result('post',p.id,p.title,p.type,p.text+' '+p.location),6))
 clubIndex.forEach(c=>add(clubItem(c),11));campus.resources.forEach(r=>add(resourceItem(r)))
 papersIndex().forEach(p=>add(paperItem(p),3))
 if(mail&&(scope==='全部'||scope==='邮件'))for(const m of messages()){
   const i=mailItem(m);i.words=m.body
   add(i,7)
 }
 return results.sort((a,b)=>b.score-a.score)
}
function searchRow(i,saved=false){
 const [kind,act,ico]=types[i.type]
 const descriptor=[kind,i.meta].filter(Boolean).join('　')
 if(!saved)return row(i.title,descriptor,'openFound',i.type+':'+i.key,ico,'','search-hit')
 return `<div class="opportunity">${row(i.title,descriptor,act,i.key,ico)}${star(i.type,i.key)}</div>`
}
function answer(q){
 const text=flat(q)
 const hit=(heading,summary,action,key,label,source)=>`<div class="direct-result">${section(heading)}${note(summary)}<div class="mini-actions">${btn(label,action,key,'ArrowRight','link')}${source?reference(source,'external','查原文'):''}</div></div>`
 const room=roomAnswer(q)
 if(room)return hit(room.title,room.caption,'queryRooms',room.key,'查询教室')
 if(/粘贴通知|群通知|群公告|群消息|通知转日程|提取时间|粘贴公告/.test(text))return hit('从通知提取日程','粘贴通知文字，核对活动、报名或截止时间。','captureNotice','','粘贴通知')
 if(/下一场考试|考试时间|下次考试|什么时候考|还有.{0,5}考试|考场在哪/.test(text)){
  const e=db.events.filter(e=>e.kind==='考试'&&!e.done&&eventEnd(e)>=Date.now()).sort(eventSort)[0]
  return e?hit('下一场考试',e.title+'　'+fullDate(e.date)+'　'+eventTime(e)+'　'+e.location,'event',e.id,'查看考试'):hit('还没有待考记录','请核对或导入个人考试安排。','go','study/exams','查看考试')
 }
 if(/今天|明天|后天|下节课|下一节课|接下来|今日|明日/.test(text)&&/课|什么事|安排|日程|待办|讲座|活动|考试/.test(text)){
   const d=plus(today(),/明天|明日/.test(text)?1:text.includes('后天')?2:0)
   let list=scheduleOn(db.events,d).filter(e=>!e.done)
   if(text.includes('课'))list=list.filter(e=>e.kind==='课程')
   if(text.includes('考试'))list=list.filter(e=>e.kind==='考试')
   if(/下节课|下一节课|接下来/.test(text))list=db.events.filter(e=>(!text.includes('课')||e.kind==='课程')&&!e.done&&eventEnd(e)>Date.now()).sort(eventSort).slice(0,1)
   if(/讲座|活动/.test(text)&&!text.includes('我的')){
    const up=rt.feed.filter(n=>n.event===d&&['讲座','活动'].includes(n.group))
    return hit(relative(d)+'的活动',up.length?up.slice(0,3).map(n=>[n.time,n.title].filter(Boolean).join(' ')).join('，'):'公开目录里未查到日期明确的活动。','go','explore/events','查看讲座与活动')
   }
   return hit(fullDate(list[0]?.date||d),list.length?list.slice(0,3).map(e=>[eventTime(e),e.title,e.location].filter(Boolean).join(' ')).join('，')+(list.length>3?' 等 '+list.length+' 项':''):'个人日程中暂未记录相关安排。','go','study/agenda?date='+(list[0]?.date||d),'查看日程')
 }
 const point=directPlace(q)
 if(point&&!/公交|巴士|校车|下车|有课|上课/.test(text)){
  const toBook=(point.sports&&/怎么约|预约|订场|场次|约球|空场|怎么订/.test(text))
  const key=point.id
  const alert=facilityNotices(point,rt.feed)[0]
  const area=point.campus==='校区待核'?point.area:point.campus+' · '+point.area
  return hit(point.name,[area,point.availability||point.hours||point.window||point.hostHours,alert?'请先核对「'+alert.title+'」':point.detail,toBook?'预约在体适能完成。':''].filter(Boolean).join('　'),toBook?'sports':'facility',key,toBook?'查看预约指引':'查看设施详情',point.source)
 }
 if(/(图书馆|主图|西丽馆|图书室).*(开门|关门|开放|开到|几点|时间|什么时候)|^(主图|图书馆)$/.test(text)){
   const p=placeById[text.includes('明珠')?'mingzhu':text.includes('西丽')?'xili':'mainlib']
   const changes=facilityNotices(p,rt.feed)
   return hit(p.name,[p.hours?'常规开放 '+p.hours:p.availability,changes.length?'有近期调整，请先核对「'+changes[0].title+'」':p.detail].filter(Boolean).join('。'),'facility',p.id,'查看详情',p.source)
 }
 if(/讨论间|研讨间|预约自习|讨论室/.test(text)){
   const p=placeById[text.includes('西丽')?'xilirooms':'rooms']
   return hit(p.name,p.detail,'facility',p.id,'查看预约要求',p.source)
 }
 if(/打印|复印|文印|扫描/.test(text))return hit('自助文印',placeById.print.detail,'service','print','文印指南','l93')
 if(/体适能|体育场馆|场地预约|(?:羽毛球|篮球|网球|乒乓球|排球|足球|健身房).*约|约.*(?:球|体育馆|健身房)|游泳池/.test(text))return hit('体育场馆预约','请在体适能 App 内核对场次与余量。可以在这里记下已预约的时间。','sports','','查看预约指引','book17')
 if(/b929|明珠.{0,7}(?:怎么去|怎么走|公交|巴士|西门|校车|主校区|去光明|回光明|坐车)|(?:去|往|到|回|巴士|校车|西门).{0,6}明珠/.test(text)){
  const back=/明珠.*(?:回|去|往|到|西门|主校区|光明)|(?:回|往|去)深理工西门/.test(text)
  return hit('B929 · 深理工西门与明珠校区','11 月公示的两个方向停站不同，注意区分去程与回程。','cityBus',back?'B929:1':'B929:0','查看公交站序','cityList')
 }
 if(/m176|西丽校区.{0,7}(?:公交|乘车|回程|怎么走|坐车)|(?:公交|巴士|坐车).{0,6}西丽校区/.test(text)){
  return hit('M176 · 西丽校区','11 月公示中只有往前海的方向列出深理工西丽校区站。返程请先核对附近站点。','cityBus',/往深大|从前海|回程/.test(text)?'M176:1':'M176:0','查看两个方向','cityList')
 }
 if(/校车|巴士|环线|班车/.test(text)){
  const t=db.bus.filter(b=>b.date===today()).flatMap(b=>b.times.filter(t=>t>=timeNow()).map(time=>({line:b.line,time}))).sort((a,b)=>a.time.localeCompare(b.time))[0]
  return hit('校内环线巴士',t?'个人时刻表中的下一班为 '+t.line+' 线 '+t.time+'。请以实际发车情况为准。':'可按上车站查看 A、B 线实时站牌。首末班和个人录入的时刻单独列出。','go','campus/bus','查路线与时刻')
 }
 if(/绩点|gpa|学分|成绩单/.test(text)){
  const s=stats(db.grades)
  return hit('本机成绩记录',db.grades.length?'已获 '+s.earned+' 学分。'+(s.gpa===null?'暂无计入绩点的成绩。':'当前加权绩点 '+s.gpa.toFixed(3)+'。'):'尚未录入成绩，支持手动录入或导入表格。','go','study/grades','查看成绩与绩点','book31')
 }
 if(/邮箱|企业微信|机器人审批|邮件同步/.test(text))return hit('个人邮箱',rt.backend&&rt.mail.imap?.connected?'正在自动收信并在本机分类。':rt.mail.readable?'已验证本机收件箱读取权限。':db.profile.waitingApproval?'记录为待学校审批，可先导入邮件文件。':'可检查企业微信授权、导入邮件或选择本机文件夹。','go','inbox/mail','管理邮箱','email')
 const svc=[
  [/借书|还书|续借|借阅|馆藏|借几本|借多久|查书/,'lib'],[/快递|取件|外卖|驿站/,'parcel'],[/报修|坏了|维修|网络故障/,'fix'],
  [/水费|电费|水电|热水|洗澡/,'power'],[/校园卡|一卡通|丢卡|挂失|补卡/,'card'],[/vpn|校外访问|零信任/,'vpn'],[/校园网|wifi|eduroam/,'wifi'],
  [/食堂|餐厅|午饭|晚饭|吃什么|吃饭|咖啡|菜单/,'meals'],[/奖学金|助学金|助学贷款|资助|学费/,'aid'],
  [/心理|辅导室/,'mental'],[/校医院|看病|就诊|医保|校医务室/,'care'],[/地铁|跨校区|西丽校区怎么去/,'travel'],
  [/选课|退课|学籍|休学|复学/,'courses'],[/查重|文献传递|馆际互借|哪里查论文/,'resources'],
  [/实习|就业|出国交流/,'career'],[/社团|志愿服务|院队/,'clubs'],[/报到|军训|新生入学/,'new'],[/校园码|门禁|办事大厅|服务平台/,'campus']
 ].find(([re])=>re.test(text))
 if(svc){const s=services.find(s=>s.id===svc[1]);return hit(s.name,s.body,'service',s.id,'查看办事指引',s.links[0])}
 if(/在哪里|怎么走|怎么去|在哪|从哪|几号楼/.test(text)){
   const id=guessSpot(q)
   if(id)return hit(building(id),'可以查看本地模型中的对应区域。具体房间请以楼内标识为准。','locate',id,'地图定位')
 }
 return ''
}
let searchCount=15,scope='全部',includeMail=false
function searchContent(query){
 const q=query.trim()
 if(!q)return `<div class="search-initial">${section('试试这样问')}
 <div class="topic-tags">${['明天有课吗','下次考试','图书馆几点关门','哪里可以打印','怎么预约羽毛球','校车','OCT','校外访问'].map(s=>btn(s,'tryQuestion',s,'','keyword')).join('')}</div>${section('常用入口')}
 ${pages.filter(([k])=>['study/week','inbox/mail','campus/services','explore/mentors','me/saved'].includes(k)).map(([k,n])=>searchRow(result('page',k,n))).join('')}</div>`
 const all=searchResults(q,'全部',includeMail)
 const groups=new Set(all.map(r=>labels[r.type]))
 const list=scope==='全部'?all:all.filter(i=>labels[i.type]===scope)
 const direct=scope==='全部'?answer(q):''
 return direct+`<div id="result-filter">${picks([['全部','全部 '+all.length],...Array.from(groups)],scope,'searchScope')}</div>`+
 (list.length?list.slice(0,searchCount).map(r=>searchRow(r)).join('')+(list.length>searchCount?`<div class="load-wrap">${btn('更多结果','searchNext','','ChevronDown')}</div>`:''):direct?'':blank('没有匹配项','可缩短关键词，或查看完整的来源目录。',href('校园数据来源','me/sources','Globe','btn'),'SearchX'))
}
function refreshResults(reset=true){
 const input=$('[name=globalQuery]'),box=$('#global-results');if(!input||!box)return
 if(reset)searchCount=15
 box.innerHTML=searchContent(input.value)
 if(reset)box.scrollTop=0
}
function openSearch(){
 searchCount=15;scope='全部';includeMail=false
 const el=dialog('搜索校园',search('globalQuery','搜索课程、地点、通知、导师…','','maxlength="100" autofocus')+
 `<div class="spread search-caveat">${note('只在本机搜索，不上传问题。','fine')}${check('searchMail','含个人邮件',false)}</div><div id="global-results">${searchContent('')}</div>`,'search-dialog')
 el.addEventListener('keydown',e=>{
  if(e.isComposing||e.altKey||e.metaKey||e.ctrlKey)return
  const field=$('[name=globalQuery]',el),buttons=$$('#global-results .direct-result button,#global-results .search-hit',el)
  const i=buttons.indexOf(document.activeElement)
  if(e.key==='Enter'&&e.target===field){e.preventDefault();buttons[0]?.click()}
  else if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   e.preventDefault();const index=i+(e.key==='ArrowDown'?1:-1)
   const target=index<0||index>=buttons.length?field:buttons[index]
   target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'})
  }
 })
}
export function findSaved(key){
 const type=key.split(':')[0],id=key.slice(type.length+1)
 const by=(arr,mapper)=>{const item=arr.find(o=>o.id===id);return item&&mapper(item)}
 switch(type){
  case 'service':return by(services,serviceItem)
  case 'place':return by(places,placeItem)
  case 'spot':return Object.hasOwn(spotById,id)?spotItem(spotById[id]):null
  case 'book':return by(guide,bookItem)
  case 'resource':return Object.hasOwn(refs,id)?resourceItem(refs[id]):null
  case 'mentor':return by(campus.people,mentorItem)
  case 'club':return by(clubIndex,clubItem)
  case 'news':return by(rt.feed,newsItem)||by(db.savedNews,newsItem)
  case 'paper':return by(papersIndex(),paperItem)
  case 'mail':{const m=specificMail(id);return m&&mailItem(m)}
  case 'link':return by(db.customLinks,linkItem)
  default:return null
 }
}
export function savedPage(){
 const list=db.favs.map(key=>[key,findSaved(key)])
 const groups=[...new Set(list.filter(([,i])=>i).map(([,i])=>labels[i.type]))]
 const current=groups.includes(rt.favFilter)?rt.favFilter:'全部'
 const filtered=list.filter(([,i])=>(current==='全部'||i&&labels[i.type]===current)&&(!rt.query||i&&matches(rt.query,i.title,i.meta,i.words)))
 return `<div class="double">${panel(section('收藏夹',status(filtered.length+' 项')),
  `<div class="controls">${search('savedQuery','搜索已收藏的内容',rt.query)}</div>`+picks(['全部',...groups],current,'savedType')+
  (filtered.length?filtered.slice(0,rt.page*32).map(([k,i])=>i?searchRow(i,true):`<div class="spread unresolved">${note('原内容当前不可用')}${btn('移除','removeSaved',k,'X','link')}</div>`).join('')+(filtered.length>rt.page*32?btn('更多收藏','nextSaved','','ChevronDown','link'):''):blank(db.favs.length?'没有匹配项':'收藏常用内容','点击文章、设施或导师旁的书签，即可在这里找到。',btn('去搜索','search','','Search'),'Bookmark')))}
 <aside class="stack">${panel(section('我的常用链接',btn('新增','editLink','','Plus','link')),db.customLinks.map(l=>row(l.title,new URL(l.url).hostname,'personalLink',l.id,'Link')).join('')||note('保存自己的课程网站、书院入口或资料库地址。'))}
 ${panel(section('常用功能'),row('自定义首页','编辑常用入口和顺序','shortcuts','','LayoutGrid')+row('我的关注','管理校园消息关键词','interests','','Bell')+row('我的跟进','导师、论文与报名','go','explore/trail','Flag'))}</aside></div>`
}
export function sourcePage(){
 const genre=rt.sourceGenre||'全部分类'
 const all=campus.resources.filter(r=>(genre==='全部分类'||r.category===genre)&&matches(rt.query,r.title,r.category,r.url,r.fields,r.status))
 const categories=[...new Set(campus.resources.map(r=>r.category))]
 const items=all.slice(0,rt.page*26).map(r=>`<div class="opportunity">${row(r.title,r.category,'resource',r.id,'Globe',status(r.status))}${star('resource',r.id)}</div>`).join('')
 return `<div class="double">${panel(section('校园资源目录',status(all.length+' 项')),
  `<div class="controls">${search('sourceQuery','查名称、栏目或域名',rt.query)}${select('sourceGenre',['全部分类',...categories],genre,'class="compact-select" aria-label="来源分类"')}</div>`+
  (items||blank('没有匹配的来源','请更换关键词或分类。',btn('重置','sourceReset'),'SearchX'))+
  (all.length>rt.page*26?`<div class="load-wrap">${btn('更多来源','nextSaved','','ChevronDown')}</div>`:''))}
  <aside class="stack">${panel(section('收录范围'),note('目录核对日期为 '+fullDate(campus.reviewed)+'。页面可达表示当时看到了公开内容，登录权限和实时状态需到原系统核验。')+note('校内资料、第三方站点和学生整理的指南分别保留原地址。消息页另有 '+(campus.feeds.length+1)+' 个公开栏目或目录的检查记录。')+`<div class="mini-actions">${btn('栏目检查记录','feedSources','','Rss')}${href('学生手册','campus/handbook','BookOpen','link')}</div>`)}
 ${panel(section('数据有误？'),note('可复制原始地址和错误描述，交给来源单位核对。这里不会代你发消息。')+`<div class="mini-actions">${btn('记一条反馈','postEdit','意见反馈','Pencil')}</div>`)}
 </aside></div>`
}
function showResource(id){
 if(!Object.hasOwn(refs,id))return
 const r=refs[id];if(r.headings)return emit('book',id)
 const isFeed=campus.feeds.some(f=>f.id===id)
 const isSchool=/(\.|^)suat-sz\.edu\.cn$/.test(new URL(r.url).hostname)
 const facts=[['来源',new URL(r.url).hostname],['分类',r.category],['公开内容',r.fields],['采集时状态',r.status],['核验备注',r.note],['目录核对',r.status?campus.reviewed:'']]
 dialog('来源详情',section(r.title,star('resource',id))+status(isSchool?'学校域名':'其他来源',isSchool?'jade':'')+
  `<dl class="facts">${facts.filter(([,value])=>value).map(([k,v])=>`<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
  <div class="mini-actions">${external('打开来源',r.url,'btn primary')}${btn('复制地址','copy',r.url,'Copy')}${btn('跟进','resourceLead',id,'Flag')}${isFeed?btn('检查记录','feedSources','','Rss'):''}</div>`)
}
function editLink(id){
 const r=db.customLinks.find(x=>x.id===id)
 dialog(r?'编辑链接':'新增链接',form('customLink',input('id',r?.id||'','hidden')+field('名称',input('title',r?.title||'','text','autofocus required maxlength="90"'),'full')+
 field('网址',input('url',r?.url||'','url','required placeholder="https://…" maxlength="1500"'),'full','请勿保存含个人登录凭据的链接。'),'保存'))
}
register({
 search:openSearch,
 openFound:key=>{const i=key.indexOf(':'),type=key.slice(0,i);if(Object.hasOwn(types,type)){close();emit(types[type][1],key.slice(i+1))}},
 searchScope:v=>{scope=v;refreshResults()},
 tryQuestion:q=>{const box=$('[name=globalQuery]');box.value=q;scope='全部';refreshResults();box.focus()},
 searchNext:()=>{searchCount+=25;refreshResults(false)},
 savedType:v=>{rt.favFilter=v;rt.page=1;render()},
 removeSaved:key=>{if(db.favs.includes(key))emit('star',key)},
 nextSaved:()=>{rt.page++;render()},
 sourceReset:()=>{rt.sourceGenre='全部分类';rt.query='';rt.page=1;render()},
 resource:showResource,
 editLink,
 personalLink:id=>{
  const link=db.customLinks.find(r=>r.id===id);if(!link)return
  dialog('我的链接',section(link.title,star('link',link.id))+note(link.url,'preserve')+`<div class="mini-actions">${external('打开网页',link.url,'btn primary')}${btn('复制','copy',link.url,'Copy')}${btn('编辑','changeLink',id,'Pencil')}${ib('删除','deleteLink',id,'Trash2')}</div>`)
 },
 changeLink:id=>{close();editLink(id)},
 deleteLink:async id=>{
  if(!await ask('删除这个链接？','收藏夹会同步移除这条链接。','删除',true))return
  await commit({customLinks:db.customLinks.filter(l=>l.id!==id),favs:db.favs.filter(k=>k!=='link:'+id)});close();render()
 }
},{
 customLink:async(v,f)=>{
   if(!v.title.trim()||!safeURL(v.url))throw new Error('请填写名称和完整的网址。')
   const key=db.customLinks.find(r=>r.id===v.id)?.id||id()
   await commit({customLinks:[{title:v.title.trim(),url:safeURL(v.url),id:key},...db.customLinks.filter(r=>r.id!==key)]});close();render();toast('链接已保存')
 }
},{
 globalQuery:(v,b,e)=>{if(e.isComposing)return;scope='全部';refreshResults()},
 savedQuery:v=>{rt.query=v;rt.page=1;render()},
 sourceQuery:v=>{rt.query=v;rt.page=1;render()}
},{
 searchMail:(v,b)=>{includeMail=b.checked;scope='全部';refreshResults()},
 sourceGenre:v=>{rt.sourceGenre=v;rt.page=1;render()}
})
window.addEventListener('suat-fav',e=>{
 const {type,id,yes}=e.detail
 if(type==='news'){
  const p=rt.feed.find(x=>x.id===id)
  db.savedNews=db.savedNews.filter(x=>x.id!==id)
  if(yes&&p)db.savedNews.unshift(p)
  save('savedNews')
 }
})

