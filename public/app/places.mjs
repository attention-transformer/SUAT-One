import {rt,db,save,fav} from './state.mjs'
import {places,placeById,building,evidence,refs,services,campus,matches} from './data.mjs'
import {id,today,timeNow,plus,shortDate,fullDate,eventSort,eventEnd,validDate,validTime,offset} from './domain.mjs'
import {resultBlocks,$,$$,esc,icon,btn,ib,href,asset,more,did,blank,dialog,topModal,close,closeAll,ask,toast,copy,section,panel,note,hint,row,reference,external,refsList,register,render,go,status,showError,picks,star,form,field,input,area,select,check,search,download,submit,eventRow,emit,worldButton,mapButton} from './ui.mjs'
import {openEvent} from './agenda.mjs'
import {directPlace,placeMode,scorePlace,facilityNotices} from './place-find.mjs'
import {scanControls,reserveReminder} from './reserve-ui.mjs'
import {bookingLimit} from './booking-tools.mjs'
import {reservationSlot} from './reservation.mjs'
import {myRatings} from './life.mjs'
const colors={school:'jade',student:'',press:'blue',model:'gold'}
const categoryIcons={'运动':'Volleyball','自习':'BookOpen','研讨':'Presentation','活动':'Users','生活':'House','餐饮':'Utensils','办事':'WalletCards'}
const categories=['全部','自习','研讨','运动','餐饮','生活','办事','活动']
const categoryList=['全部校区',...new Set(places.map(p=>p.campus))]
const sources=[['all','全部来源'],['school','校方资料'],['press','公开报道'],['student','学生手册']]
const dates=p=>p.checked||(p.evidence==='student'?campus.checked:p.evidence==='model'?'':campus.reviewed)
const tag=p=>status(evidence[p.evidence],colors[p.evidence])
const method=p=>p.method||(p.evidence==='model'?'未确认场地对应关系':p.sports?'到体适能核对':p.booking?'图书馆预约系统':p.id==='xilirooms'?'查看预约二维码':p.guide&&p.category!=='办事'?'按原指引申请':'需向管理单位确认')
const rowFor=p=>`<div class="place-row">
  <button class="place-open" type="button" ${did('facility',p.id)}>
    <span class="place-kind">${icon(categoryIcons[p.category],20)}</span>
    <span class="rowtext"><strong>${esc(p.name)}</strong><span class="meta">${esc([p.campus,p.area].join('　'))}</span></span>
    <span class="place-evidence">${tag(p)}${p.availability?`<span>${esc(p.availability)}</span>`:p.hours?`<span>${esc(p.hours.length>16?'有时段说明':p.hours)}</span>`:p.sports||p.booking?`<span>${esc(method(p))}</span>`:''}</span>
  </button>${star('place',p.id)}</div>`
function placeButtons(p){
 if(p.evidence==='model')return `<div class="mini-actions">${mapButton(p.spot,'查看模型视点')}${worldButton(p.spot)}</div>`
 if(p.availability)return `<div class="mini-actions">${reference('opac','btn primary','查馆藏')}${btn('查看主馆','facility','mainlib','BookOpen')}${btn('查看西丽馆','facility','xili','BookOpen')}</div>`
 const first=['yg-laundry','dawn-玉兔洗衣房'].includes(p.id)?btn('取衣提醒','laundryTime',p.id,'Clock','btn primary'):p.sports?btn('预约指引','sports',p.id,'Volleyball','btn primary'):p.booking?reference(p.booking,'btn primary','去官方预约'):p.id==='xilirooms'?reference(p.source,'btn primary','查看预约二维码'):p.category==='餐饮'?btn('记餐费','ledger','三餐','Wallet'):p.id.startsWith('parcel-')?btn('记取件','pickup',p.id,'Package'):p.id==='mainlib'?btn('查讨论间','facility','rooms','Presentation'):p.id==='xili'?btn('查讨论间','facility','xilirooms','Presentation'):p.id.includes('borrow')||p.id.includes('return')?btn('记还书','returnBook',p.id,'BookOpen'):''
 return `<div class="mini-actions">${first}${btn(p.sports||p.booking||p.id==='xilirooms'?'记已约时间':'加日程','placeAppointment',p.id,'CalendarPlus')}
 ${p.booking||p.id==='xilirooms'?btn('读取预约结果','pasteReservation',p.id,'ClipboardList'):''}
 ${mapButton(p.spot)}${worldButton(p.spot)}${p.spot?btn('路线参考','routeTo',p.spot,'Route','link'):''}</div>`
}
function facility(id){
 const p=placeById[id]
 if(!p?.name)return toast('未找到对应设施。')
 const source=refs[p.source],allLinks=[p.source,...p.links||[],...p.sports?['book17']:[]].filter(Boolean)
 const library=p.source.startsWith('l')&&p.source!=='lab'
 const location=[p.campus,p.area].join('　')
 const publicDetail=p.evidence!=='model'
 const alerts=facilityNotices(p,rt.feed)
 const bulletins=alerts.length?section('近期调整，请先核对')+alerts.map(n=>row(n.title,n.date+'　'+n.sourceName,'news',n.id,'Bell')).join(''):''
 const points=p.points?`<dl class="facts point-facts">${p.points.map(([area,...facts])=>`<dt>${esc(area)}</dt><dd>${facts.map(esc).join('<br>')}</dd>`).join('')}</dl>`:''
 const guide=section(p.name,star('place',p.id))+
  `<div class="place-meta">${tag(p)}<span>${esc(location)}</span></div>`+
  `<dl class="facts place-facts"><dt>${p.availability?'馆方说明':p.hours?'常规时间':p.window?'参考时段':p.hostHours?'所在馆舍':'常规时间'}</dt><dd>${esc(p.availability||p.hours||p.window||p.hostHours||'未查到可靠时间表')}</dd>
   ${p.access?`<dt>使用条件</dt><dd>${esc(p.access)}</dd>`:''}
   <dt>使用方式</dt><dd>${esc(method(p))}</dd>
   ${p.sports||p.category==='研讨'||p.booking?'<dt>实时余量</dt><dd>未接入，需在预约系统核实</dd>':''}
   ${p.phone?`<dt>${esc(p.contact||(library?'图书馆':'书院咨询'))}</dt><dd><a class="link" href="tel:${esc(p.phone)}">${icon('Phone',15)}${esc(p.phone)}</a></dd>`:''}
  </dl>`+bulletins+note(p.detail)+points+(p.guide?hint(p.guide,p.sports?'Smartphone':'Info'):'')+
  placeButtons(p)+(p.spot?note('地图定位到「'+building(p.spot)+'」附近的模型视点。请按现场标识确认房间和入口。','fine'):'')
 const proof=section('资料依据')+
  (source?referencesFor(allLinks)+(p.locationSource?note(p.locationSource==='ygArrival'?'楼栋和设施依据袁庚书院的入住指南或书院页面。':'书院楼号据学生手册。房间名称按书院页面或相关报道列出。','fine'):'')+note('资料整理于 '+dates(p)+'。仅说明来源曾提到这项设施，临时闭馆、用途变化和借用资格请以最新通知为准。','fine'):hint('仅在模型里找到对应视点，不计入可核实设施。','TriangleAlert','warn'))
 const records=publicDetail?section('个人到访',btn('记一次','reviewPlace',id,'Star','link'))+`<div data-ratings="${esc(p.id)}">${myRatings(p.id)}</div>`:''
 const feedback=btn('记录信息纠错','placeFeedback',id,'MessageCircle','link')
 dialog(p.category+'设施',guide+proof+records+`<div class="mini-actions">${feedback}</div>`,'place-dialog')
}
const referencesFor=ids=>`<div class="ref-lines">${[...new Set(ids)].map(key=>reference(key)).join('')}</div>`
const verified=places.filter(p=>p.evidence!=='model')
const mealOptions=places.filter(p=>p.category==='餐饮'&&/餐厅|食堂|咖啡/.test(p.name)&&!p.name.includes('休闲'))
function eat(){
 const history=db.ratings.filter(r=>mealOptions.some(p=>p.id===r.place))
 const choice=mealOptions.slice().sort((a,b)=>(history.find(t=>t.place===b.id)?.score||0)-(history.find(t=>t.place===a.id)?.score||0))
 dialog('今天吃什么',note('按你最近一次评分排序。菜单、价格和开门时间请在企业微信或现场核对。')+
  `<div class="mini-actions">${btn('查用餐时段','chooseHours','餐饮','Clock')}</div><div id="meal-draw"></div>`+choice.map(p=>{
    const review=history.find(r=>r.place===p.id)
    return row(p.name,p.area,'facility',p.id,'Utensils',review?status('我的评分 '+review.score+' / 5','jade'):tag(p))
  }).join('')+`<div class="mini-actions">${btn('随机选一家食堂','randomMeal','','RefreshCw','btn primary')}${btn('记一笔','ledger','三餐','Wallet')}${reference('book42','link')}</div>`)
}
function sports(id){
 const chosen=placeById[id]?.sports?placeById[id]:null
 const available=places.filter(p=>p.sports)
 const booked=db.events.filter(e=>!e.done&&e.kind==='预约'&&e.source==='体适能记录'&&eventEnd(e)>=Date.now()).sort(eventSort)
 const steps=[['打开体适能 App','使用学校允许的账号登录，确认学校和校区。'],['在场馆预约中核对场次','查看场地、日期、资格、时段和取消规定。'],['在 App 内确认结果','确认预约成功后，可在这里保存时间，设置出发提醒。']]
 dialog('体育场馆预约',
  section(chosen?.name||'在体适能完成预约',status('余量未接入','gold'))+
  `<ol class="action-steps">${steps.map(([k,v],i)=>`<li><span>${i+1}</span><div><strong>${esc(k)}</strong>${note(v)}</div></li>`).join('')}</ol>`+
  hint('本页无法占位、查询实时空场或代为取消。所有预约结果以体适能校内页面为准。','Smartphone')+
  `<div class="mini-actions">${btn('记录已约时间','placeAppointment',chosen?.id||'sports','CalendarPlus','btn primary')}${btn('读取预约结果','pasteReservation',chosen?.id||'sports','ClipboardList')}${btn('提醒我去预约','sportReminder',chosen?.id||'','Bell')}${chosen&&chosen.spot?mapButton(chosen.spot):''}</div>`+
  (booked.length?section('已记录的预约')+booked.slice(0,5).map(e=>eventRow(e,true)).join(''):'')+
  `<details><summary>有来源的运动场地（${available.length}）</summary>${available.map(p=>row(p.name,p.area,'sportPlace',p.id,'Volleyball',tag(p))).join('')}</details>`+
  note('场地报道无法确认本学期能否预约。学生手册提供体适能使用指引。','fine')+refsList(['book17','sports']))
}
function pasteReservation(id){
 const p=placeById[id],sport=id==='sports'||p?.sports
 if(!sport&&!p?.booking&&id!=='xilirooms')return
 const system=sport?'体适能':'图书馆预约系统'
 const body=input('facilityId',id,'hidden')+scanControls()+
  field('日期、时段和场地',area('confirmation','','required autofocus maxlength="4000" placeholder="使用日期：2026-12-28&#10;使用时段：19:00–20:00&#10;地点：'+(sport?'羽毛球馆 3 号场':'图书馆 302 讨论间')+'"'),'full','从预约结果或截图中复制文字，每次只填一个场次。请删去姓名、学号和入场码。')+
  `<div class="full">${check('confirmed','我已在'+system+'确认预约成功',false,'yes','required')}</div>`+
  note('文字仅在本页识别。下一步可修改日期、地点和提醒，确认后才加入日程。','full fine')
 dialog('读取预约结果',form('readReservation',body,'识别并核对',btn('返回','close')),'editor')
}
function placeAppointment(id,slot=null){
 const p=placeById[id],sport=id==='sports'||p?.sports
 const reserve=sport||p?.booking||p?.id==='xilirooms'||p?.category==='研讨'
 if(!sport&&!p)return
 const date=slot?.date||today()
 openEvent({title:sport?'运动预约'+(p?' · '+p.name:''):p.name,date,place:p?.spot||'-',kind:reserve?'预约':p.category==='餐饮'?'生活':'活动',
  start:slot?.start||'',end:slot?.end||'',location:slot?.location||(p?[p.campus==='校区待核'?'':p.campus,p.area==='具体场地待核'?'':p.area].filter(Boolean).join(' '):''),
  source:sport?'体适能记录':reserve?'预约记录':'校园生活',
  note:(slot?.inferred?'年份按当前日期推算，请核对。\n':'')+(sport?'按体适能成功记录核对场地编号和时段。取消或改期请在 App 内操作。':reserve?'以预约系统确认为准，请按时签到。':''),lead:15})
}
function directoryNote(){
 return panel(section('怎么看资料'),
  `<dl class="facts provenance"><dt>${status('校方资料','jade')}</dt><dd>学校或院馆官网、指南中有记录。</dd>
  <dt>${status('公开报道','blue')}</dt><dd>有校外报道，准确位置与开放情况可能待核。</dd>
  <dt>${status('学生手册')}</dt><dd>由同学整理，点位和流程可能变化。</dd></dl>`+
  note('目录按用途收录，可能有同一楼宇的多项服务。条目数不能当作独立场馆的数量。','fine')+
  `<div class="mini-actions">${check('showModel','显示仅有模型线索的视点',rt.filters.model===true)}</div>`)
}
export function placesPage(update=false){
 const f=rt.filters,area=f.campus||'全部校区',category=f.placeCat||'全部',source=f.proof||'all'
 const all=f.model?places:verified
 const direct=rt.query?directPlace(rt.query):null
 const shown=all.filter(p=>(area==='全部校区'||p.campus===area)&&(category==='全部'||category===p.category)&&(source==='all'||p.evidence===source)&&(!f.favPlaces||fav('place',p.id))&&placeMode(p,f.placeMode)).map(p=>({p,rank:scorePlace(rt.query,p,direct)})).filter(r=>r.rank).sort((a,b)=>b.rank-a.rank).map(r=>r.p)
 const results=shown.length?shown.slice(0,rt.page*18).map(rowFor).join('')+(shown.length>rt.page*18?`<div class="load-wrap">${btn('更多设施','expMore','','ChevronDown')}</div>`:''):blank('没有查到相关设施','可以更换关键词或放宽校区和来源条件。',btn('恢复全部','resetPlaces'),'SearchX')
 const blocks=resultBlocks({list:results,count:note(shown.length+' 条记录')},update)
 if(update)return
 const head=`<div class="controls place-filters">${search('campusQuery','搜场馆、楼栋、服务或房间',rt.query)}${select('placeCampus',categoryList,area,'aria-label="校区" class="compact-select"')}${select('placeProof',sources,source,'aria-label="来源类型" class="compact-select"')}</div>`+picks(categories,category,'placeCategory')+
 `<div class="spread list-marks">${blocks.count}${select('findByUse',[['all','全部用途'],['hours','有时段说明'],['book','有预约指引'],['phone','有咨询电话']],f.placeMode||'all','aria-label="查询条件" class="compact-select"')}${check('savedPlaces','只看收藏',f.favPlaces)}</div>`
 const booking=panel(section('预约与使用'),row('按时间查设施','查饭点、阅览和便民服务时段','chooseHours','','Clock')+row('体育场馆','前往体适能核对场次','sports','','Volleyball')+row('主图讨论间','预约规则与官方入口','facility','rooms','Presentation')+row('西丽讨论间','静音舱与预约说明','facility','xilirooms','BookOpen')+row('查教室排课','用导入的开课表筛选','go','study/rooms','School'))
 return `<div class="double"><div>${panel('',head+blocks.list,'directory-panel')}</div><aside class="stack">${booking}${directoryNote()}
 ${panel(section('按场景找'),row('找餐厅与咖啡','参考个人到访记录','eat','','Utensils')+row('取快递与外卖','查柜点和驿站位置','showParcels','','Package')+row('查图书馆文印','校内网络与刷卡操作','service','print','Printer')+row('楼栋用途速查','按楼号找服务','facility','buildings','Building2')+row('AED 点位速查','2026 年 5 月记录，现场核对','facility','aed','HeartPulse'))}</aside></div>`
}
register({
 facility,eat,sports,pasteReservation,placeAppointment:id=>placeAppointment(id),
 placeCategory:v=>{rt.filters.placeCat=v;rt.page=1;render()},
 sportPlace:id=>{close();facility(id)},
 sportReminder:reserveReminder,
 placeFeedback:(key,b)=>{const p=placeById[key];emit('postEdit','意见反馈');const f=$('[data-form=editPost]',topModal());if(f){f.elements.title.value='位置核对 · '+p.name;f.elements.location.value=p.area}},
 showParcels:()=>dialog('快递与外卖',note('点位来自学生手册，实际取件地点以通知为准。')+places.filter(p=>p.id.startsWith('parcel-')).map(p=>row(p.name,p.area,'facility',p.id,'Package')).join('')+refsList(['book22'])),
 randomMeal:()=>{
  const box=$('#meal-draw'),all=mealOptions.filter(p=>/餐厅|食堂/.test(p.name)&&p.id!==box.dataset.last)
  const p=all[Math.floor(Math.random()*all.length)];box.dataset.last=p.id
  box.innerHTML=hint('这次试试「'+p.name+'」。出发前先确认是否营业。','Utensils')+btn('查看详情','facility',p.id,'ArrowRight','link')
 },
 resetPlaces:()=>{Object.assign(rt.filters,{campus:'全部校区',placeCat:'全部',proof:'all',placeMode:'all',favPlaces:false,model:false});rt.query='';rt.page=1;render()}
},{
 async readReservation(v,f){
  if(v.confirmed!=='yes')return showError('请先在原系统确认预约成功。',f)
  let slot
  try{slot=reservationSlot(v.confirmation)}catch(e){
   if(e.constructor!==Error)throw e
   return showError(e,f)
  }
  const warning=bookingLimit(v.facilityId,slot)
  if(warning&&!await ask('核对图书馆预约规则',warning+'。请以预约系统的成功回执为准。','已核对，继续'))return
  closeAll();placeAppointment(v.facilityId,slot)
 }
},{},{
 findByUse:v=>{rt.filters.placeMode=v;rt.page=1;render()},
 placeCampus:v=>{rt.filters.campus=v;rt.page=1;render()},placeProof:v=>{rt.filters.proof=v;rt.page=1;render()},
 savedPlaces:(v,b)=>{rt.filters.favPlaces=b.checked;rt.page=1;render()},
 showModel:(v,b)=>{rt.filters.model=b.checked;rt.page=1;render()}
})
window.addEventListener('suat-fav',e=>{if(rt.view==='campus'&&rt.tab==='places'&&e.detail.type==='place'&&rt.filters.favPlaces)render()})

