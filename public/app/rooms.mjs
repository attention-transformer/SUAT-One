import {rt,db,api,commit} from './state.mjs'
import {guessSpot,periods,places} from './data.mjs'
import {today,timeNow,fullDate,shortDate,validDate,min,hhmm} from './domain.mjs'
import {studyWindows,roomDirectory,withPersonal,matchRooms,normalizeQuery,roomSearch,placeName,unique} from './room-query.mjs'
import {$,btn,did,check,icon,esc,row,form,select,field,options,input,note,status,dialog,hint,section,panel,ask,mapButton,worldButton,render,register,reference,external,go} from './ui.mjs'
import {openEvent} from './agenda.mjs'

const current=()=>rt.roomHistory||withPersonal(db.rooms?.slots?.length?{...db.rooms,info:db.roomsInfo||{}}:roomDirectory,db.events)
const timedData=data=>!!(data.slots.length||data.personal?.length)
const clockGrid=data=>data.info.source==='history'?periods:db.profile.periods
const listBlocks=values=>[['','全部楼栋'],...values]
const times=[['period','按节次'],['clock','按起止时间']]
const kinds=[['all','全部地点'],['regular','普通房号'],['clear','普通房号中未见排课']]
const sourceName={directory:'教务往期地点目录',history:'往期全校开课表',education:'教务页面所列排课',file:'本机导入的开课表'}
function queryForm(data,result){
 const {q,buildings,campus}=result,grid=clockGrid(data),byTime=q.mode==='clock'
 const ranges=grid.map(([a,b],i)=>[i+1,'第 '+(i+1)+' 节'])
 const periods=field('开始节次',select('start',ranges,q.start),'period-field'+(byTime?' is-off':''))+field('结束节次',select('end',ranges,q.end),'period-field'+(byTime?' is-off':''))
 const clock=field('开始时间',input('from',q.from,'time'),'clock-field'+(byTime?'':' is-off'))+field('结束时间',input('until',q.until,'time'),'clock-field'+(byTime?'':' is-off'))
 const timed=timedData(data)
 const searchTime=data.slots.length&&data.info.source!=='history'?btn('找连续自习时段','findStudyTime','','Clock','btn'):''
 const quick=timed?searchTime+btn('现在起 1 小时','hourRoom','','Clock','link')+btn('下一节','nowPeriod','','','link'):''
 const fields=field('校区',select('campusRoom',campus,q.campus))+field('教学楼',select('block',listBlocks(buildings),q.block))+
 (timed?field('日期',input('date',q.date,'date','required'))+field('按什么时间查',select('roomMode',times,q.mode))+periods+clock:'')+
 field('楼名或房号',input('query',q.query,'search','placeholder="如 104" maxlength="50"'))+field('地点范围',select('kindRoom',data.slots.length?kinds:kinds.slice(0,2),q.kind))
 return form('findRooms',fields+(timed?`<output class="full room-clock" aria-live="polite" ${byTime?'hidden':''}>所选节次　${esc(q.from)}–${esc(q.until)}</output>`:''),timed?'查询排课':'查找地点',quick)
}
const perPage=12
function sourceActions(data,r){
 const archive=rt.roomHistory?btn('返回当前资料','endHistory','','ArrowLeft','link'):rt.backend&&rt.roomHistoryAvailable?btn('查看往期排课','seeHistory','','CalendarDays','link'):''
 const dated=data.slots.length&&r.beyond&&validDate(r.info.first)&&validDate(r.info.last)
 const near=dated&&(r.q.date<r.info.first?r.info.first:r.info.last)
 const jump=near?btn('查看 '+near,'roomDate',near,'CalendarDays','link'):''
 return `<div class="mini-actions room-links">${btn('数据依据','roomSource','','Info','link')}${jump}${archive}</div>`
}
// Local service discovery can finish after someone starts filling the form.
window.addEventListener('suat-data',event=>{
 if(!['connect','offline'].includes(event.detail)||rt.view!=='study'||rt.tab!=='rooms')return
 const links=$('.room-find .room-links')
 if(!links)return
 const focus=links.contains(document.activeElement)?document.activeElement.dataset.act:''
 const data=current()
 links.outerHTML=sourceActions(data,run(data,rt.room||{date:today()}))
 if(focus)Array.from(document.querySelectorAll('.room-links [data-act]')).find(el=>el.dataset.act===focus)?.focus({preventScroll:true})
})
function evidence(data,r){
 const {info,stale,off,beyond,weekend,dayCount}=r
 const own=data.personal?.length?'本次在个人课表和考试中匹配到 '+r.personalCount+' 个时段。':''
 if(!data.slots.length)return hint('这里有 '+data.rooms.length+' 个往期教学地点。'+own+'需要全校开课表才能筛选未见排课的教室。个人无课无法证明教室空闲。','School')
 const lines=[]
 if(own)lines.push(own)
 if(info.source==='history')lines.push('正在查看本机往期记录。')
 if(beyond)lines.push(validDate(info.first)&&validDate(info.last)?'所选日期超出排课范围，资料覆盖 '+info.first+' 至 '+info.last+'。':'缺少可核实的排课日期。')
 else if(off)lines.push('所选日期在停课清单中。')
 else if(!dayCount)lines.push('所选楼栋在当天没有记录。')
 else if(weekend)lines.push('周末调课须另外核实。')
 if(stale&&info.source!=='history')lines.push('导入时间已超过 7 天或无法核实。')
 if(info.missing)lines.push(info.missing+' 段排课缺少地点或未能解析。')
 if(info.missingDates)lines.push(info.missingDates+' 个课次缺少唯一日期，未计入。')
 if(info.source==='education')lines.push((info.exactCalendar?'已采用同学期的教务日期对照。':'按已核对的本机校历换算。')+'只统计已加载的开课行。')
 const warning=lines.length>Number(!!own)
 lines.push('未见排课无法确认空闲，考试、借用和门禁请另行核实。')
 return hint(lines.join(''),'Info',warning?'warn':'')
}
const clock=s=>s.from+'–'+s.until
const slotText=s=>(s.personal?'个人'+s.personal+'　':'')+(s.start?'第 '+s.start+(s.start===s.end?'':'–'+s.end)+' 节　':'')+clock(s)
function studyForm(){
 const data=current(),grid=clockGrid(data)
 const {q}=normalizeQuery(fromForm(queryFields($('form[data-form=findRooms]'))),data.rooms,grid)
 const earliest=q.date===today()&&q.from<timeNow()?timeNow():q.from
 const end=grid.at(-1)[1]>q.until?grid.at(-1)[1]:q.until
 const choices=minutes=>minutes.map(n=>[n,n+' 分钟'])
 const scope=[q.campus,q.block,q.query].filter(Boolean).join('　')
 const fields=field('日期',input('date',q.date,'date','required min="'+today()+'"'),'full')+
  field('最早开始',input('from',earliest,'time','required'))+field('最晚结束',input('until',end,'time','required'))+
  field('连续时长',select('span',choices([30,45,60,90,120,150,180]),60))+field('上下课前后预留',select('turn',choices([0,5,10,15]),5))+
  `<div class="full">${check('personal','避开我的其他课程和考试',true)}${check('building','也列出只有同楼当天记录的房间')}</div>`
 const el=dialog('找连续自习时段',note(scope+' · 普通房号。按整段时间查找，默认只看当天有排课证据的房间。')+
  form('studyWindow',fields,'查找时段')+'<div aria-live="polite" data-window-result></div>')
 el.querySelector('form').dataset.scope=JSON.stringify({campus:q.campus,block:q.block,query:q.query})
}
function showStudyOptions(v,f){
 const scope=JSON.parse(f.dataset.scope),data=current()
 const result=run(data,{...scope,kind:'regular',mode:'clock',date:v.date,from:v.from,until:v.until})
 if(result.q.campus!==scope.campus||result.q.block!==scope.block)throw Error('排课范围已更新，请重新选择。')
 const found=studyWindows(result,{duration:v.span,buffer:v.turn,events:v.personal?db.events:[],includeBuilding:!!v.building})
 const root=$('[data-window-result]',f.parentElement)
 const details=found.slots.slice(0,12).map(w=>{
  const {room:r}=w
  const key=JSON.stringify([r.campus,r.building,r.room,v.date,w.from,w.until])
  const facts=w.level===2?'仅同楼当天有记录':[w.prior?'上节至 '+w.prior:'',w.following?'下节从 '+w.following:''].filter(Boolean).join('，')
  return row(w.from+'–'+w.until+'　'+placeName(r),facts,'roomDetail',key,'Building2')
 }).join('')
 root.innerHTML=section('未见排课的时段',status(found.slots.length+' 处'))+
  (found.reason?hint(found.reason,'Info','warn'):note('已核对 '+found.rooms+' 个房号。每间列最早一段，优先前后都有排课记录的房间。'+(found.slots.length>12?'显示前 12 处，可按楼栋或房号缩小范围。':''))+evidence(data,result)+details)
 root.scrollIntoView({block:'start'})
}
function resultRow(r,q){
 const raw=JSON.stringify([r.campus,r.building,r.room,q.date,q.from,q.until])
 const detail=r.clashes.length?r.clashes.map(clock).join('、'):r.next?'下一课 '+r.next.from+'，距起点 '+r.gap+' 分钟':r.sameDay?'此后无排课记录':r.campus
 const kind=r.other?'专用或其他场地 · ':r.state==='gap'||r.state==='partial'?r.all.some(a=>a.start)?'本室当天有记录 · ':'仅同楼有记录 · ':''
 return `<button class="row room-hit" type="button" ${did('roomDetail',raw)}><span class="rowtext"><strong>${esc(placeName(r))}</strong><span class="meta">${esc(kind+detail)}</span></span>${status(r.label,r.clashes.length?'gold':'slate')}${icon('ChevronRight',16)}</button>`
}
function sourcePanel(data,r){
 const {info,rows}=r,dir=info.source==='directory'
 const title=sourceName[info.source]||sourceName.file
 const count=data.rooms.filter(p=>p.building!=='其他教学场地').length
 const block=`<dl class="facts"><dt>来源</dt><dd>${esc(title)}</dd><dt>${dir||r.historical?'导出时间':'导入时间'}</dt><dd>${esc(info.imported||'待核对')}</dd><dt>地点</dt><dd>${count} 间教室或专用房，${data.rooms.length-count} 处其他场地</dd>${!dir?`<dt>排课</dt><dd>${data.slots.length} 个时段</dd><dt>日期范围</dt><dd>${esc(info.first)} 至 ${esc(info.last)}</dd>`:''}</dl>`
 const help=(info.files>1?note('合并了 '+info.files+' 张同学期开课表，重复排课只算一次。'):'')+
 `<details class="room-guide" ${dir?'open':''}><summary>如何补全排课</summary>${note('在教务系统打开「全校开课查询」，选择学期与校区。导出时保留「授课校区」和「日期时间地点人员」。')}${note('同学期若有本科、研究生等多份表，可在「导入教室排课」中一次选中，合并后查询。多个开课页须显示同一学期。打开同学期的个人课表后点「同步课表、考试和成绩」，可同时读取教务日期对照。')}</details>`
 const clear=db.rooms&&!rt.roomHistory?btn('清除导入记录','clearRooms','','Trash2','text-danger'):''
 return panel(section('数据依据'),block+help+`<div class="mini-actions">${external('教务系统','https://jw.suat-sz.edu.cn/')}${btn('学期设置','term','','','link')}${clear}</div>`,'room-source')
}
function run(data,input){
 return matchRooms(data,input,clockGrid(data),data.info.source==='history'?[]:db.profile.exclusions)
}
function resultList(rows,q){
 if(!rows.length)return note(q.kind==='clear'?'没有同楼当天有记录且本时段未见排课的普通房号。可以查看全部地点。':'没有匹配的房间。可换楼栋或清除房号再试。')
 const shown=Math.min(rows.length,rt.roomLimit||perPage)
 const next=Math.min(rows.length-shown,perPage)
 const more=next?`<div class="room-more">${note('已列出 '+shown+' / '+rows.length+' 处')}${btn('再看 '+next+' 处','roomMore','','ChevronDown','btn small')}</div>`:''
 return rows.slice(0,shown).map(v=>resultRow(v,q)).join('')+more
}
function reveal(el,always=false){
 if(!el)return
 if(!el.matches('button'))el.tabIndex=-1
 el.focus({preventScroll:true})
 const rect=el.getBoundingClientRect()
 const top=$('#header').getBoundingClientRect().bottom
 const nav=$('.topbar nav')
 const bottom=getComputedStyle(nav).position==='fixed'?nav.getBoundingClientRect().top:innerHeight
 if(always||rect.top<top||rect.bottom>bottom-64)el.scrollIntoView({block:'start'})
}
function showRooms(query){
 rt.room=query;rt.roomLimit=perPage;render()
 reveal($('.room-results .section'))
}
export function roomPage(){
 const data=current(),timed=timedData(data)
 const r=run(data,rt.room||{date:today()}),{q,rows}=r
 const query=panel(section(timed?'按时段查教室':'查教学地点',q.block?mapButton(guessSpot(q.campus+' '+q.block)):''),queryForm(data,r)+evidence(data,r)+sourceActions(data,r),'room-find')
 const heading=timed?shortDate(q.date)+'　'+clock(q):'往期地点'
 const result=panel(section(heading,status(rows.length+' 处')),`<div class="room-list">${resultList(rows,q)}</div>`,'room-results')
 const library=panel(section('自习与讨论',reference('libBooking','link','预约主图讨论间')),
  '<div class="mini-actions">'+btn('自习地点','studySpaces','自习','LibraryBig')+btn('书院空间','studySpaces','书院','School')+btn('讨论间规则','studySpaces','研讨','Presentation')+'</div>','room-library')
 const covered=!!(data.slots.length&&!r.beyond&&!r.stale)
 return `<div class="double"><div class="stack">${covered?'':library}${query}${result}</div><aside class="stack">${covered?library:''}${sourcePanel(data,r)}</aside></div>`
}
export function roomAnswer(text){
 const data=current(),search=roomSearch(text,data.rooms)
 if(!search)return null
 let result
 try{result=run(data,search)}catch{return {title:'核对教室查询时段',caption:'请在同一天内选择起止时间。',key:'{}'}}
 const {q,rows,beyond,off,dayCount}=result
 const ruled=rows.filter(r=>r.clashes.some(s=>s.personal)).length
 const candidates=rows.filter(r=>!r.other&&['gap','partial'].includes(r.state))
 let caption
 if(ruled&&(beyond||off||!dayCount||!data.slots.length))caption='个人课程或考试占用 '+ruled+' 处，其余房间缺少排课依据。'
 else if(!data.slots.length)caption='往期目录匹配 '+rows.length+' 处。查看排课需要连接教务或导入开课表。'
 else if(beyond||off||!dayCount)caption='这一天缺少可用排课依据，无法判断房间空闲。'
 else if(!rows.length)caption='当前资料中没有匹配的房号。'
 else if(candidates.length)caption=candidates.slice(0,3).map(placeName).join('、')+' 等 '+candidates.length+' 处未见排课，实际占用待核实。'
 else caption='匹配 '+rows.length+' 处，其中 '+rows.filter(r=>r.state==='occupied').length+' 处有排课。'
 return {title:'教室 · '+shortDate(q.date)+' '+clock(q),caption:(data.slots.length&&result.caution?'排课资料有限。':'')+caption,key:JSON.stringify(q)}
}
const queryFields=f=>Object.fromEntries(new FormData(f).entries())
function fromForm(v){
 return {campus:v.campusRoom,block:v.block,kind:v.kindRoom,query:v.query,mode:v.roomMode,date:v.date||today(),from:v.from,until:v.until,start:v.start,end:v.end}
}
function updateRange(f){
 const output=$('.room-clock',f)
 if(!output)return
 output.hidden=f.elements.roomMode.value==='clock'
 const a=+f.elements.start.value,b=+f.elements.end.value,grid=clockGrid(current())
 output.textContent=a>b?'结束节次早于开始节次':'所选节次　'+grid[a-1][0]+'–'+grid[b-1][1]
}
document.addEventListener('change',event=>{
 const f=event.target.form
 if(f?.dataset.form==='findRooms'&&['roomMode','start','end'].includes(event.target.name))updateRange(f)
})
function quickRoom(next){
 const f=$('form[data-form=findRooms]'),v=fromForm(queryFields(f)),grid=clockGrid(current()),time=timeNow()
 v.date=today()
 if(next){
  const i=grid.findIndex(([a])=>a>=time)
  if(i<0)throw Error('今天已没有下一节课。请选择其他日期。')
  v.mode='period';v.start=v.end=i+1
 }else{
  if(min(time)+60>=1440)throw Error('距离午夜不足一小时，请分两天查询。')
  v.mode='clock';v.from=time;v.until=hhmm(min(time)+60)
 }
 showRooms(normalizeQuery(v,current().rooms,grid).q)
}
register({
 studySpaces:group=>{
  const list=places.filter(p=>p.evidence==='school'&&(group==='书院'?p.area.includes('书院')&&['研讨','自习','活动'].includes(p.category):
   (group==='研讨'?['rooms','xilirooms']:['mainlib','xili','yg-水贝书屋','yg-四海书吧']).includes(p.id)))
  const heading={自习:'找自习地点',研讨:'讨论间使用规则',书院:'书院空间与借用'}
  const intro=group==='书院'?'按书院公布的设施收录。点开查看联系方式或登记说明，开放与余量请向书院确认。':'选择地点，查看开放时间、使用规则和官方来源。'
  dialog(heading[group],note(intro)+list.map(p=>row(p.name,[p.area,p.hours||p.category].join(' · '),'facility',p.id,'MapPin')).join(''))
 },
 findStudyTime:studyForm,
 hourRoom:()=>quickRoom(false),nowPeriod:()=>quickRoom(true),
 roomSource:()=>reveal($('.room-source .section'),true),
 roomDate:date=>{const data=current(),v=fromForm(queryFields($('form[data-form=findRooms]')));showRooms(normalizeQuery({...v,date},data.rooms,clockGrid(data)).q)},
 roomMore:()=>{
  const {rows,q}=run(current(),rt.room||{date:today()}),shown=rt.roomLimit||perPage
  rt.roomLimit=shown+perPage
  const list=$('.room-list')
  list.innerHTML=resultList(rows,q)
  reveal(list.querySelectorAll('.room-hit')[shown])
 },
 queryRooms:raw=>{const q=JSON.parse(raw);rt.roomLimit=perPage;rt.room=validDate(q.date)?q:null;go('study/rooms')},
 async seeHistory(){
  const {history}=await api('rooms/history')
  if(!history)throw Error('没有找到可读取的往期记录。')
  rt.roomPrevious=rt.room
  rt.roomHistory={...globalThis.CampusSchedule.normalizeData({slots:history.slots}),info:history.info}
  rt.roomLimit=perPage;rt.room={date:history.info.last};render();reveal($('.room-find .section'),true)
 },
 endHistory:()=>{rt.roomHistory=null;rt.room=rt.roomPrevious||null;rt.roomPrevious=null;rt.roomLimit=perPage;render();reveal($('.room-find .section'),true)},
 clearRooms:async()=>{if(!await ask('删除教室排课快照？','个人课程会保留。','删除',true))return;await commit({rooms:null,roomsInfo:null});rt.room=null;rt.roomLimit=perPage;render()},
 roomDetail:raw=>{
   const [campus,building,room,date,from,until]=JSON.parse(raw)
   const text=campus+' '+placeName({building,room}),spot=guessSpot(text)
   const r=run(current(),{campus,block:building,date,from,until,mode:'clock'})
   const item=r.rows.find(v=>v.building===building&&v.room===room)
   const summary=item?.all?.map(s=>note(slotText(s))).join('')||note(current().slots.length?'没有该房间当天的排课记录。':'仅有历史地点资料。')
   dialog(text,section(fullDate(date),status(item?.label||'待核实'))+note('所选时段　'+from+'–'+until)+summary+hint('无法确认实时空闲或借用权限。'+(item?.other?'该场地可能有专门使用要求。':'')+'楼宇定位仅供参考。')+`<div class="mini-actions">${mapButton(spot)}${worldButton(spot)}${btn('记入日程','planRoom',raw,'CalendarPlus')}</div>`)
 },
 planRoom:raw=>{const [campus,building,room,date,start,end]=JSON.parse(raw);openEvent({kind:'活动',date,start,end,location:campus+' '+placeName({building,room})})}
},{
 studyWindow:showStudyOptions,
 findRooms(v){const d=current();showRooms(normalizeQuery(fromForm(v),d.rooms,clockGrid(d)).q)}
},{},{
 campusRoom:(v,el)=>{const buildings=unique(current().rooms.filter(r=>r.campus===v).map(r=>r.building));el.form.elements.block.innerHTML=options(listBlocks(buildings),'')},
 roomMode:(v,el)=>{
  const f=el.form
  for(const item of f.querySelectorAll('.period-field,.clock-field'))item.classList.toggle('is-off',item.classList.contains('clock-field')!==(v==='clock'))
  if(v==='clock'){const grid=clockGrid(current());f.elements.from.value=grid[+f.elements.start.value-1][0];f.elements.until.value=grid[+f.elements.end.value-1][1]}
 }
})
