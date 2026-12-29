import {rt,db,commit,fav,changeSet} from './state.mjs'
import {services,places,placeById,refs,campus,checklist,matches} from './data.mjs'
import {today,fullDate,shortDate,eventEnd,eventSort} from './domain.mjs'
import {resultBlocks,$,$$,esc,icon,btn,ib,href,more,did,blank,dialog,topModal,close,ask,toast,copy,section,panel,note,hint,row,reference,external,refsList,register,render,go,status,picks,star,form,field,input,area,select,check,search,download,submit,eventRow,emit,mapButton,worldButton,titlebar,subnav,asset} from './ui.mjs'
import {openEvent} from './agenda.mjs'
import {busPage} from './bus.mjs'
import {lifePage} from './life.mjs'
import {placesPage} from './places.mjs'
export const campusTabs=[['services','校园办事'],['places','查设施'],['bus','校园巴士'],['handbook','学生手册'],['fresh','新生清单'],['life','生活记录']]
const categories=[...new Set(services.map(a=>a.category))]
const groupActions={
 ledger:['记水电支出','ledger','水电','Wallet'],repair:['跟进报修','repairTicket','','Wrench'],pickup:['记取件','pickup','','Package'],eat:['选择餐厅','eat','','Utensils'],sport:['查预约指引','sports','','Volleyball'],returnBook:['记还书日','returnBook','','CalendarPlus'],
 study:['查我的课表','go','study/week','CalendarDays'],clubs:['找社团','go','explore/clubs','Users'],fresh:['整理报到清单','go','campus/fresh','ListChecks'],mail:['进入邮箱','go','inbox/mail','Mail'],bus:['查校园巴士','go','campus/bus','BusFront']
}
const extras={card:['复制小程序名称','copy','深圳理工大学服务平台','Copy'],power:['到期提醒','charge','','Bell'],wifi:['报修指引','service','fix','Wrench'],parcel:['查取件点','showParcels','','MapPin'],resources:['查论文','go','explore/papers','Files'],courses:['学业规划','go','study/planner','BookOpen'],aid:['添加申请记录','trackLead','','Flag'],career:['找机会','go','explore/labs','Flag'],campus:['复制小程序名称','copy','深圳理工大学服务平台','Copy'],fix:['复制小程序名称','copy','深圳理工大学服务平台','Copy'],lib:['讨论间','facility','rooms','Presentation'],study:['查排课','go','study/rooms','School']}
const refRow=r=>r.headings?row(r.title,'学生手册','book',r.id,'BookOpen'):r.id?row(r.title,new URL(r.url).hostname,'resource',r.id,'Globe'):external(r.title,r.url)
const actionButton=(a,cls='btn')=>a?btn(a[0],a[1],a[2],a[3],cls):''
function showService(id){
 const s=services.find(r=>r.id===id)
 if(!s)return
 const p=placeById[s.place],doit=groupActions[s.action]
 const general=s.links.filter(k=>refs[k]&&!refs[k].headings)
 const chapters=s.links.filter(k=>refs[k]?.headings)
 const firstLink=general.find(k=>['portal','email','vpn','opac','libBooking','l93','l2','w3213'].includes(k))
 const resources=general.filter(k=>k!==firstLink)
 const body=section(s.name,star('service',s.id))+note(s.body)+
 `<div class="mini-actions">${firstLink?reference(firstLink,'btn primary'):''}${actionButton(doit,firstLink?'btn':'btn primary')}${actionButton(extras[s.id])}${s.id==='power'?btn('水电费分摊','utilities','','Zap'):''}</div>`+
 (p?section('相关设施')+row(p.name,p.area,'facility',p.id,'MapPin'):'')+
 (resources.length?section('相关入口')+`<div class="ref-lines">${resources.map(id=>reference(id)).join('')}</div>`:'')+
 (chapters.length?section('学生手册')+chapters.map(k=>refRow(refs[k])).join(''):'')+
 note('进入校方网站或小程序后，按官方要求登录办理。','fine')
 dialog(s.category,body)
}
function servicesPage(update=false){
 const category=rt.serviceGroup||'全部'
 const list=services.filter(s=>(category==='全部'||s.category===category)&&matches(rt.query,s.name,s.category,s.body,...s.links.map(k=>refs[k]?.title))&&(!rt.filters.starServices||fav('service',s.id)))
 const cards=categories.map(group=>{
   const own=list.filter(s=>s.category===group)
   return own.length?`<section class="service-group">${section(group)}<div class="service-grid">${own.map(s=>
    `<button type="button" class="service-choice" ${did('service',s.id)}>${icon(s.icon,22)}<strong>${esc(s.name)}</strong>${icon('ChevronRight',16)}</button>`).join('')}</div></section>`:''
 }).join('')
 const blocks=resultBlocks({list:cards||blank('暂无匹配的服务','可以试试常用简称，或清除筛选。',btn('清除筛选','clearServices'),'SearchX')},update)
 if(update)return
 const control=`<div class="controls">${search('campusQuery','搜索办事，如电费、补卡',rt.query)}${select('serviceMobile',['全部',...categories],category,'class="service-mobile" aria-label="办事类别"')}${check('starServices','只看收藏',rt.filters.starServices)}</div>`+
 picks(['全部',...categories],category,'serviceGroup')
 const context=`<div class="service-feature"><img src="${asset('library')}" alt="校内图书馆的校园模型"><div><h2>借阅与自习</h2>
 <span>主图常规开放　08:30–22:30</span></div></div>`+
 `<div class="service-feature-body">${row('主图讨论间','预约与签到规则','facility','rooms','Presentation')+row('还书提醒','根据个人借阅记录设置','returnBook','','CalendarPlus')+row('查教室','核对课表覆盖范围','go','study/rooms','School')}</div>`
 return `<div class="double"><div>${panel('',control+blocks.list,'directory-panel')}</div>
 <aside class="stack">${panel('',context,'illustrated-service')}
 ${panel(section('常用入口'),`<div class="ref-lines">${['portal','email','opac','libBooking','vpn','handbook'].map(k=>reference(k)).join('')}</div>`)}
 ${panel(section('还没找到？'),row('查设施','按校区和信息来源筛选','go','campus/places','MapPin')+row('浏览全部来源',campus.resources.length+' 项校园资源','go','me/sources','Globe'))}</aside></div>`
}
const groups=[...new Set(campus.handbook.map(g=>g.category))]
const chapterLinks={book17:['sport'],book18:['card'],book20:['print'],book21:['card'],book22:['parcel'],book23:['wifi'],book24:['campus'],book25:['power'],book26:['vpn'],book27:['courses'],book29:['resources'],book31:['courses'],book34:['new'],book35:['new'],book36:['travel'],book38:['fix'],book40:['care'],book41:['travel'],book42:['meals'],book43:['mental'],book44:['clubs'],book47:['mail']}
function chapter(id){
 const book=campus.handbook.find(h=>h.id===id);if(!book)return
 const links=chapterLinks[id]||[]
 dialog('手册目录',section(book.title,star('book',id))+note('深理工手册 · 万事通团队整理')+
 `<ul class="headings">${book.headings.map(s=>`<li>${esc(s)}</li>`).join('')}</ul>
 <div class="mini-actions">${external('阅读全文',book.url,'btn primary')}${btn('复制原文地址','copy',book.url,'Copy')}</div>`+
 (links.length?section('本地办事指引')+links.map(k=>{const s=services.find(s=>s.id===k);return row(s.name,s.category,'bookService',k,s.icon)}).join(''):'')+note('本地保留文章索引和部分小标题，更新内容请以原文为准。','fine'))
}
function handbook(update=false){
 const f=rt.handbookGroup||'全部'
 const books=campus.handbook.filter(r=>(f==='全部'||f===r.category)&&matches(rt.query,r.title,r.category,...r.headings))
 const list=books.map(r=>`<div class="opportunity">${row(r.title,r.headings.slice(0,3).join(' · ')||r.category,'book',r.id,'BookOpen')}${star('book',r.id)}</div>`).join('')
 const blocks=resultBlocks({list:list||blank('没找到这个主题','可在全部来源中继续搜索。',btn('全局搜索','search','','Search'),'SearchX'),count:note(books.length+' 个目录条目')},update)
 if(update)return
 return `<div class="double">${panel('',`<div class="controls">${search('campusQuery','查手册标题及小节',rt.query)}</div>`+
 picks(['全部',...groups],f,'bookSection')+`<div class="spread list-marks">${blocks.count}${reference('handbook','external','手册原站')}</div>`+blocks.list,'directory-panel')}
 <aside class="stack">${panel(section('新生常用'),row('入学清单','保存个人准备进度','go','campus/fresh','ListChecks')+row('校园通知与简报','学生团队整理的日报和周报','go','inbox/briefs','Newspaper')+row('校内办事','按场景查询','go','campus/services','Building2'))}
 ${panel(section('内容说明'),note('万事通团队维护的学生指南，页面收录 '+campus.handbook.length+' 条目录和部分小标题。点击章节可前往原文。')+note('办理时间、政策和收费可能调整，需再核对学校当期通知。')+refsList(['handbook','portal','w328']))}</aside></div>`
}
const readyLinks=[['通知','resource','w328'],['证件','book','book18'],['住宿','book','book38'],['校园卡','service','card'],['服务平台','service','campus'],['上网','service','wifi'],['设施','go','campus/places'],['军训','book','book34'],['课表','go','study/week'],['社团','go','explore/clubs']]
const checklistHint=done=>done===checklist.length?'清单已完成，记得再核对报到通知。':'按个人情况勾选，进度会保留在本机。'
function fresh(){
 const done=db.checklist.length
 const p=`<div class="fresh-progress"><div><h2>入学准备</h2>${note(checklistHint(done))}</div><strong>${done}<span> / ${checklist.length}</span></strong></div>
 <progress class="fresh-meter" max="${checklist.length}" value="${done}" aria-label="报到准备"></progress>`
 const rows=checklist.map((task,i)=>{
  const [label,action,key]=readyLinks[i]
  return `<div class="fresh-row ${db.checklist.includes(i)?'checked':''}">${check('checklistItem',task,db.checklist.includes(i),i)}<div class="acts">${btn(label,action,key,'','link')}${ib('设提醒','freshEvent',i,'CalendarPlus')}</div></div>`
 }).join('')
 return `<div class="double">${panel('',p+rows+`<div class="mini-actions">${btn('重置进度','clearChecklist','','RotateCcw','link',done?'':'hidden')}</div>`)}
 <aside class="stack">${panel(section('报到资料'),note('根据手册和常见办事流程整理。录取通知书随附要求、新生系统和学校当期公告优先。')+refsList(['w328','book35','book34','book33']))}
 ${panel(section('到校之后'),row('校园卡与缴费','挂失、补办和充值','service','card','CreditCard')+row('查宿舍水电','微信小程序与提醒','service','power','Zap')+row('查看校历','核对课程和放假安排','term','','CalendarRange')+row('找同学','制作互助邀请','go','explore/board','Users'))}</aside></div>`
}
const views={services:servicesPage,places:placesPage,bus:busPage,handbook,fresh,life:lifePage}
export function campusPage(){
 return titlebar('校园生活',rt.tab==='life'?btn('到访记录','allRatings','','Star'):btn('场馆预约','sports','','Volleyball'))+subnav('campus',campusTabs)+views[rt.tab]()
}
register({
 service:showService,
 serviceGroup:v=>{rt.serviceGroup=v;render()},clearServices:()=>{rt.query='';rt.serviceGroup='全部';rt.filters.starServices=false;render()},
 book:chapter,bookService:key=>{close();showService(key)},bookSection:v=>{rt.handbookGroup=v;render()},
 freshEvent:i=>openEvent({title:checklist[+i],kind:'待办',date:today(),source:'校园生活'}),
 clearChecklist:async()=>{if(await ask('重置报到进度？','取消现有勾选，已经创建的日程会保留。','重置')){await commit({checklist:[]});render()}}
},{},{campusQuery:v=>{rt.query=v;rt.page=1;views[rt.tab](true)}},{
 serviceMobile:v=>{rt.serviceGroup=v;render()},
 starServices:(v,b)=>{rt.filters.starServices=b.checked;render()},
 checklistItem:(v,b)=>{
  if(b.checked===db.checklist.includes(+v))return
  changeSet('checklist',+v)
  const done=db.checklist.length
  b.closest('.fresh-row').classList.toggle('checked',b.checked)
  $('.fresh-progress strong').firstChild.textContent=String(done)
  $('.fresh-progress p').textContent=checklistHint(done)
  $('.fresh-meter').value=done
  $('[data-act=clearChecklist]').hidden=!done
 }
})
window.addEventListener('suat-fav',e=>{if(rt.tab==='services'&&rt.filters.starServices)render()})

