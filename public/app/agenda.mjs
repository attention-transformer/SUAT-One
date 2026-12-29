import {reveal} from './motion.mjs'
import {termRange,termAdvice} from './terms.mjs'
import {swipeWeeks} from './week-swipe.mjs'
import {editSafely,applyAction,undoEvent} from './event-editor.mjs'
import {db,rt,save,updateProfile,commit,checkpoint} from './state.mjs'
import {kinds,spotById,landmarks,guessSpot,building,colors,periods} from './data.mjs'
import {today,timeNow,hhmm,plus,validDate,validTime,shortDate,fullDate,weekStart,weekday,dayIndex,relative,id,cleanEvent,offset,eventTime,eventSort,scheduleOn,eventStart,eventEnd,hasOverlap,overlapping,duplicateKey,repeated,previewImport,min,freeTime} from './domain.mjs'
import {$,$$,esc,attr,icon,btn,ib,href,more,did,blank,dialog,topModal,close,ask,toast,download,submit,form,field,input,area,select,check,reference,external,section,subnav,panel,note,hint,row,titlebar,mapButton,worldButton,render,go,emit,register,mount,eventRow,week,chooseDay,dayPager,status,picks} from './ui.mjs'
import {toICS,csv} from './imports.mjs'
export const tabs=[['agenda','日程'],['week','周课表'],['exams','考试'],['grades','成绩与绩点'],['rooms','教室与自习'],['planner','培养与转专业'],['tools','学习工具']]
export const addBtn=(name='新建日程',kind='',cls='btn primary')=>btn(name,'new',kind,'Plus',cls)
export const importBtn=(name='导入课表',mode='课程',cls='btn')=>btn(name,'import',mode,'FileUp',cls)
const event=id=>db.events.find(e=>e.id===id)
const labelFor=e=>e.kind==='考试'?'考试':e.kind==='课程'?'课程':'日程'
const reminders=[[-1,'不提醒'],[0,'准时'],[5,'提前 5 分钟'],[10,'提前 10 分钟'],[15,'提前 15 分钟'],[30,'提前半小时'],[60,'提前 1 小时'],[120,'提前 2 小时'],[720,'提前 12 小时'],[1440,'提前 1 天'],[2880,'提前 2 天'],[10080,'提前 1 周']]
export function openEvent(draft={}){
 const editing=!!draft.id&&!!event(draft.id),kind=draft.kind||'待办'
 const d=draft.date||rt.date||today()
 const e={title:'',date:d,start:'',end:'',location:'',note:'',lead:kind==='考试'?60:15,...draft}
 const isOther=e.place&&e.place!=='-'&&!landmarks.some(p=>p.id===e.place)&&spotById[e.place]
 const choices=[['','按地点名称匹配'],['-','不关联地图'],...(isOther?[[e.place,building(e.place)]]:[]),...landmarks.map(p=>[p.id,p.name])]
 const formBody=field('名称',input('title',e.title,'text','required autofocus maxlength="210" placeholder="课程、考试或要做的事"'),'full')+
 field('类型',select('kind',kinds,kind))+field('日期',input('date',e.date,'date','required min="1900-01-01" max="2199-12-31"'))+
 field('开始时间',input('start',e.start,'time'))+field('结束时间',input('end',e.end,'time'))+
 `<div class="full" data-period ${kind==='课程'?'':'hidden'}>${select('periodPreset',[['','按节次填入时间'],...db.profile.periods.map(([a,b],i)=>[i+1,'第 '+(i+1)+' 节　'+a+'–'+b])],'','aria-label="开始节次"')} ${select('periodCount',[[1,'单节'],[2,'连续两节'],[3,'连续三节'],[4,'连续四节']],2,'aria-label="连续节数"')}</div>`+
 field('地点',input('location',e.location,'text','maxlength="160" placeholder="例如 天枢3号楼1141"'))+
 field('地图位置',select('place',choices,e.place||''))+
 `<div class="full" data-match></div>`+
 field('提前提醒',select('lead',reminders,e.lead??15))+
 (!editing?field('重复',select('every',[[0,'仅一次'],[1,'每天'],[7,'每周'],[14,'每两周']],0)):'')+
 `<div class="full" data-until hidden>${field('重复至',input('until',validDate(db.profile.lastDate)&&db.profile.lastDate>d?db.profile.lastDate:plus(d,105),'date'))}</div>`+
 `<div class="full" data-term ${['课程','考试'].includes(kind)?'':'hidden'}>${field('学期',input('term',e.term||'','text','maxlength="60" placeholder="按教务表填写，例如 2026 秋"'))}</div>`+
 `<div class="full" data-seat ${kind==='考试'?'':'hidden'}>${field('座位号',input('seat',e.seat||'','text','maxlength="80" placeholder="以准考证为准"'))}</div>`+
 `<div class="full" data-teacher ${kind==='课程'?'':'hidden'}>${field('教师',input('teacher',e.teacher||'','text','maxlength="100"'))}</div>`+
 `<details class="full" ${e.note||e.endDate&&e.endDate!==d?'open':''}><summary>备注与跨日安排</summary>
 ${field('备注',area('note',e.note,'maxlength="5000"'))}${field('结束日期',input('endDate',e.endDate&&e.endDate!==d?e.endDate:'','date'),'','当天结束可留空。')}</details>`+
 `<div class="full" data-conflicts></div>`+
 note(window.SUAT_NATIVE?'请在应用「我的」里开启日程提醒。系统省电设置可能影响通知。':rt.backend&&rt.alarms?.supported?'在「我的 → 日程提醒」里可开启 Windows 后台提醒。也可以导出到系统日历。':'页面内提醒需保持页面开启。保存后可导出到系统日历。','full fine')
 const el=dialog(editing?'编辑'+labelFor(e):'新建'+(kind==='待办'?'日程':kind),form('eventEditor',formBody,editing?'保存修改':'加入日程',btn('取消','close')),'editor')
 const f=$('form',el)
 f.draft=e
 f.base=editing?cleanEvent(draft):null
 const sync=()=>{
   const location=f.elements.location.value
   const place=f.elements.place.value||guessSpot(location)
   $('[data-match]',f).innerHTML=spotById[place]?note('将定位到'+building(place)+'附近的模型视点。楼层与房号以原文为准。','fine'):location&&place!=='-'?note('没有匹配到可靠视点，可手动选择附近楼宇。','fine'):''
   $('[data-until]',f).hidden=!Number(f.elements.every?.value||0)
   $('[data-period]',f).hidden=f.elements.kind.value!=='课程'
   $('[data-teacher]',f).hidden=f.elements.kind.value!=='课程'
   $('[data-term]',f).hidden=!['课程','考试'].includes(f.elements.kind.value)
   $('[data-seat]',f).hidden=f.elements.kind.value!=='考试'
   let conflict=''
   try{
    const data=Object.fromEntries(new FormData(f))
    const item=cleanEvent({...e,...data,title:data.title||'待确认'})
    const hits=overlapping(item,db.events)
    if(hits.length)conflict=hint('与 '+hits.map(h=>h.title+' '+eventTime(h)).join('、')+' 重叠。保存时需确认。','TriangleAlert','warn')
   }catch{}
   $('[data-conflicts]',f).innerHTML=conflict
 }
 f.addEventListener('input',ev=>{
  if(ev.target.name==='location'&&e.location&&f.elements.place.value===e.place)f.elements.place.value=''
  if(['periodPreset','periodCount'].includes(ev.target.name)&&f.elements.periodPreset.value){
   const start=+f.elements.periodPreset.value-1,count=+f.elements.periodCount.value
   f.elements.start.value=db.profile.periods[start][0];f.elements.end.value=db.profile.periods[Math.min(11,start+count-1)][1]
  }
  sync()
 });sync()
}
export function showEvent(key){
 const e=event(key)
 if(!e)return toast('这条日程已被移除')
 const linked=spotById[e.place],conflict=overlapping(e,db.events)
 const siblings=e.group?db.events.filter(a=>a.group===e.group).length:0
 const out=`<div class="summary-heading">${status(e.kind,colors[e.kind])}<h3>${esc(e.title)}</h3></div>
 <dl class="facts"><dt>日期</dt><dd>${esc(fullDate(e.date))}${e.endDate&&e.endDate!==e.date?' 至 '+esc(fullDate(e.endDate)):''}</dd>
 <dt>时间</dt><dd>${esc(eventTime(e))}</dd>
 ${[['地点',e.location],['教师',e.teacher],['教学班',e.section],['学期',e.term],['座位',e.seat],['来源',e.source],['提醒',e.start?reminders.find(r=>r[0]===e.lead)?.[1]:'全天日程']].filter(row=>row[1]).map(([a,b])=>`<dt>${a}</dt><dd>${esc(b)}</dd>`).join('')}</dl>
 ${e.note?`<p class="prose">${esc(e.note)}</p>`:''}${e.url?external('打开原始通知',e.url):''}
 ${conflict.length?hint('时间重叠　'+conflict.map(c=>c.title).join('、'),'TriangleAlert','warn'):''}
 ${linked?`<div class="mini-actions">${mapButton(e.place,'查看'+building(e.place))}${worldButton(e.place)}${btn('路线参考','routeTo',e.place,'Route','btn')}</div>`:''}
 <div class="mini-actions">${btn('编辑','editEvent',key,'Pencil')}${btn('系统日历','oneICS',key,'CalendarPlus')}${btn(e.done?'恢复':'完成','finish',key,'Check')}</div>
 <div class="formend spread">${btn('删除本次','deleteOne',key,'Trash2','text-danger')}${siblings>1?btn('管理同组 '+siblings+' 项','series',e.group,'Layers','link'):''}</div>`
 dialog('日程详情',out).eventBase=structuredClone(e)
}
export async function addEvents(rows,label='日程'){
 const {fresh,duplicates,conflicts}=previewImport(rows,db.events)
 if(!fresh.length){toast('这些安排已经在日程里了');return false}
 if(duplicates.length||conflicts.length){
  const info=conflicts.slice(0,4).map(c=>c.event.date+' '+c.event.title+' 与 '+c.with[0].title+' 重叠').join('\n')
  if(!await ask('核对日程','拟加入 '+fresh.length+' 项，跳过重复 '+duplicates.length+' 项，有 '+conflicts.length+' 项时间重叠。'+(info?'\n'+info:''),'仍然加入'))return false
 }
 db.events=[...db.events,...fresh].sort(eventSort)
 const yes=await save('events')
 if(yes)toast(label+'已加入，共 '+fresh.length+' 项')
 return true
}
function sharedCalendarFile(events){
 try{
   if(typeof navigator.share!=='function'||typeof navigator.canShare!=='function')return null
   const file=new File([toICS(events)],'深理日常.ics',{type:'text/calendar'})
   return navigator.canShare({files:[file]})?file:null
 }catch{return null}
}
function calendarRange(v){
 const mon=weekStart(rt.date)
 return db.events.filter(e=>(v.done||!e.done)&&(v.kind==='全部'||e.kind===v.kind)&&(
  v.range==='all'||(v.range==='week'?e.endDate>=mon&&e.date<=plus(mon,6):v.range==='seven'?e.endDate>=today()&&e.date<=plus(today(),6):e.endDate>=today())))
}
export function saveCalendar(events,name='深理日常'){
 if(!events.length)return toast('当前范围没有日程')
 download(name+'.ics',toICS(events),'text/calendar;charset=utf-8')
}
function monthSheet(){
 const d=rt.date,start=d.slice(0,7)+'-01',first=weekStart(start),last=new Date(Date.UTC(+d.slice(0,4),+d.slice(5,7),0)).getUTCDate()
 const days=Array.from({length:Math.ceil((dayIndex(start)+last)/7)*7},(_,i)=>plus(first,i))
 return `<div class="month-head">${ib('上个月','monthShift','-1','ChevronLeft')}<h2>${d.slice(0,4)} 年 ${Number(d.slice(5,7))} 月</h2>${ib('下个月','monthShift','1','ChevronRight')}</div><div class="month">
 ${[...'一二三四五六日'].map(v=>`<small>${v}</small>`).join('')}
 ${days.map(x=>`<button class="month-day ${x.slice(0,7)!==d.slice(0,7)?'outside':''} ${x===d?'selected':''} ${x===today()?'today':''}" ${did('day',x)} aria-label="${x}" aria-pressed="${d===x}">${Number(x.slice(-2))}${db.events.some(e=>!e.done&&e.date===x)?'<i></i>':''}</button>`).join('')}</div>`
}
function agendaRows(d){
 const rows=scheduleOn(db.events,d)
 return rows.length?rows.map(e=>eventRow(e)).join(''):blank('这天还没有安排','可以导入课程，或单独记一件事。',addBtn('添加安排','待办','btn')+importBtn())
}
function upcoming(d){
 const up=db.events.filter(e=>!e.done&&e.date>d).slice(0,5)
 return up.length?panel(section('接下来'),up.map(e=>eventRow(e,true)).join('')):''
}
function dayPage(){
 const d=rt.date
 const open=db.events.filter(e=>!e.done&&['待办','作业','还书'].includes(e.kind)&&eventEnd(e)<Date.now())
 return `<div class="double">
 <div class="stack">${panel(section(shortDate(d)+' '+weekday(d),dayPager(d)),week(d)+'<div id="agenda-rows">'+agendaRows(d)+'</div>')}
 ${open.length?panel(section('未完成的待办',status(open.length+' 项','gold')),open.map(e=>eventRow(e,true)).join('')):''}
 <div id="agenda-next" class="stack-slot">${upcoming(d)}</div>
 </div>
 <aside class="stack">${panel('',monthSheet())}${panel(section('日历工具'),row('导入课表或日历','Excel、CSV、ICS','import','课程','FileUp')+row('导出到系统日历','在手机上接收日程提醒','calendarExport','','CalendarPlus')+row('学期与节次','校历、上课时间、停课日','term','','Settings2')+row('粘贴通知','提取活动、报名和截止时间','captureNotice','','ClipboardList')+row('找共同空档','按忙碌时段比较','findTime','','Clock'))}</aside></div>`
}
function mobileRows(d){
 const scope=rt.scope||'课表与考试'
 return db.events.filter(e=>e.date===d&&(scope==='全部日程'||e.kind==='课程'||e.kind==='考试')).map(e=>eventRow(e)).join('')||
  blank(scope==='全部日程'?'当天还没有安排':'当天没有课程或考试','切换日期或补充自己的安排。',scope==='全部日程'?addBtn('新建日程','待办','btn'):addBtn('添加课程','课程','btn'))
}
const mobileWeek=d=>week(d)+'<p class="fine swipe-tip">左右滑动换周，点日期查看当天安排</p><div class="week-day">'+mobileRows(d)+'</div>'
export function changeStudyDate(previous){
 const d=rt.date
 if(rt.tab==='agenda'){
  const target=$('#agenda-rows')
  if(!target)return false
  const card=target.closest('.panel')
  chooseDay(card,d)
  $('.section h2',card).textContent=shortDate(d)+' '+weekday(d)
  target.innerHTML=agendaRows(d)
  $('#agenda-next').innerHTML=upcoming(d)
  if(d.slice(0,7)!==previous.slice(0,7))$('.month').closest('.panel').innerHTML=monthSheet()
  else for(const el of $$('.month-day')){
   const chosen=el.dataset.id===d
   if(chosen!==el.classList.contains('selected')){
    el.classList.toggle('selected',chosen);el.setAttribute('aria-pressed',String(chosen))
   }
  }
  reveal(target)
  return true
 }
 if(rt.tab!=='week'||weekStart(previous)!==weekStart(d))return false
 const pane=$('.mobile-week'),card=pane.closest('.panel')
 chooseDay(card,d)
 const control=$('.date-pick',card)
 control.firstChild.textContent=shortDate(d)
 $('input',control).value=d
 for(const el of $$('.calendar-grid [data-date]',card)){
  const active=el.dataset.date===d
  el.classList.toggle('chosen',active)
  if(el.matches('button'))el.setAttribute('aria-pressed',String(active))
 }
 const body=$('.week-day',pane)
 body.innerHTML=mobileRows(d)
 reveal(body)
 return true
}
function weekPage(){
 const mon=weekStart(rt.date),dates=Array.from({length:7},(_,i)=>plus(mon,i))
 const scope=rt.scope||'课表与考试'
 const rows=db.events.filter(e=>e.date>=mon&&e.date<=dates[6]&&(scope==='全部日程'||e.kind==='课程'||e.kind==='考试'))
 const {week:weekNumber,phase}=termRange(db.profile,mon)
 const term=weekNumber?'第 '+weekNumber+' 周':''
 const context=term||(phase==='after'?'排课止于 '+db.profile.lastDate:phase==='before'?'排课始于 '+db.profile.weekOne:'请核对学期日期')
 const renderCourse=e=>`<button type="button" ${did('event',e.id)} class="class-block ${colors[e.kind]}"><small>${esc(eventTime(e))}</small><strong>${esc(e.title)}</strong>${e.location?`<span>${esc(e.location)}</span>`:''}${overlapping(e,rows).length?'<em>时间重叠</em>':''}</button>`
 const bands=[['全天',e=>!e.start],['上午',e=>e.start&&e.start<'12:00'],['下午',e=>e.start>='12:00'&&e.start<'18:00'],['晚上',e=>e.start>='18:00']]
 const table=`<div class="calendar-grid"><div class="week-title">${term||'时段'}</div>${dates.map(d=>`<button ${did('day',d)} data-date="${d}" aria-pressed="${d===rt.date}" class="week-title ${d===rt.date?'chosen':''}">${weekday(d)} <b>${Number(d.slice(8))}</b></button>`).join('')}
 ${bands.filter(([n,f])=>n!=='全天'||rows.some(f)).map(([name,f])=>`<span class="period-name">${name}</span>${dates.map(d=>{const set=rows.filter(e=>e.date===d&&f(e));return `<div data-date="${d}" class="week-cell ${d===rt.date?'chosen':''}">${set.map(renderCourse).join('')}${!set.length?ib(d+' '+name+'添加课程','newSlot',d+'|'+name,'Plus','cell-add'):''}</div>`}).join('')}`).join('')}</div>`
 const mobile='<div class="week-window"><div class="mobile-week">'+mobileWeek(rt.date)+'</div></div>'
 return panel(section(shortDate(mon)+' – '+shortDate(dates[6]),dayPager(rt.date,true)),
 `<div class="spread controls">${picks(['课表与考试','全部日程'],scope,'weekScope')}<div class="acts">${status(context,term?'slate':'gold')}${btn('学期设置','term','','Settings2','link')}${btn('导出','calendarExport','','Download','link')}</div></div>`+
 table+mobile+note(rows.length?'按开始时间分组，点开安排可查看地点与提醒。':'本周没有符合条件的安排，可导入课表或点空白格添加。','fine desktop-week-tip'))
}
mount.study=()=>{
 const pane=$('.mobile-week')
 if(pane)swipeWeeks(pane,delta=>mobileWeek(plus(rt.date,delta)),delta=>emit('week',String(delta)))
}
function examSet(){
 const exams=db.events.filter(e=>e.kind==='考试')
 const terms=[...new Set(exams.map(e=>e.term||'未填学期'))].reverse()
 const term=terms.includes(rt.examTerm)?rt.examTerm:'全部学期'
 return {terms,term,items:exams.filter(e=>term==='全部学期'||(e.term||'未填学期')===term)}
}
function examsPage(){
 const {terms,term,items}=examSet(),now=Date.now()
 const soon=items.filter(e=>eventEnd(e)>now&&!e.done),past=items.filter(e=>eventEnd(e)<=now||e.done)
 const filter=terms.length?`<div class="spread exam-filter">${select('examTerm',['全部学期',...terms],term,'aria-label="筛选考试学期" class="compact-select"')}${note('待考 '+soon.length+' 场　已结束 '+past.length+' 场','fine')}</div>`:''
 return `<div class="double"><div class="stack">${panel(section('考试安排',btn('导入','import','考试','FileUp','link')),filter+(soon.length?soon.map(e=>`<div class="exam-row"><div class="exam-left"><b>${offset(e.date)<=0?'今天':offset(e.date)+' 天'}</b><span>${esc(shortDate(e.date))}</span></div><div><button class="bare" ${did('event',e.id)}><strong>${esc(e.title)}</strong></button>${note((e.term?e.term+'　':'')+weekday(e.date)+'　'+eventTime(e)+'　'+(e.location||'地点待确认')+(e.seat?'　座号 '+e.seat:''))}<div class="acts">${mapButton(e.place,'定位','link')}${btn('提醒','oneICS',e.id,'Bell','link')}</div></div>${ib('编辑考试','editEvent',e.id,'Pencil')}</div>`).join(''):blank('还没有待考科目','从考试导出表导入，或按准考证填入时间、考场与座位。',addBtn('添加考试','考试'),'GraduationCap')))}
 ${past.length?panel(section('已结束'),past.slice().reverse().map(e=>eventRow(e,true)).join('')):''}</div>
 <aside class="stack">${panel(section('考前核对'),note('考场、证件与准入要求请按准考证及最新通知逐项核对。')+refsForExams()+row('导出考试日历','把倒计时带到手机','examExport','','CalendarPlus')+row('查看考试邮件','筛选本机已接入邮件','queryMail','考试','Mail'))}</aside></div>`
}
const refsForExams=()=>`<div class="references">${reference('portal')}${reference('w39')}${reference('cet')}</div>`
export function study(renderExtra){
 const active=rt.tab
 return titlebar('学业',(['week','exams','grades','rooms'].includes(active)?btn('连接教务','education','','RefreshCw'):'')+(active==='grades'?btn('记录成绩','newGrade','','Plus','btn primary'):active==='rooms'?importBtn('导入教室排课','教室','btn primary'):['planner','tools'].includes(active)?btn('学期设置','term','','Settings2'):importBtn('导入',active==='exams'?'考试':'课程')+addBtn(active==='week'?'添加课程':active==='exams'?'添加考试':'新建日程',active==='week'?'课程':active==='exams'?'考试':'')))+subnav('study',tabs)+
  (active==='agenda'?dayPage():active==='week'?weekPage():active==='exams'?examsPage():renderExtra())
}
function editTerm(){
 const p=db.profile
 const periods=p.periods.map(([s,e],i)=>`<div class="period-editor"><span>第 ${i+1} 节</span>${input('from'+i,s,'time',`required aria-label="第${i+1}节开始"`)}<span>至</span>${input('to'+i,e,'time',`required aria-label="第${i+1}节结束"`)}</div>`).join('')
 dialog('学期与节次',hint(termAdvice(p))+`<div class="references">${reference('w39','external','查看学校最新校历')}${reference('w3958','external','2026 年秋季校历')}</div>`+form('termEditor',
 field('第一周周一',input('weekOne',p.weekOne,'date','required'))+field('排课截止日',input('lastDate',p.lastDate,'date','required'))+
 field('不排课的日期',area('exclusions',p.exclusions.join('\n'),'placeholder="每行一个日期，如 2026-10-01"'),'full')+
 `<details class="full"><summary>每天的节次时间</summary>${periods}</details>`+
 note('只影响以后导入和新建的课程，已保存的日程不会被自动改写。','full fine'),'保存学期'))
}
register({
 new:(kind,b,obj)=>openEvent(obj||{kind:kind||'待办'}),
 newSlot:pair=>{const [date,band]=pair.split('|'),index={上午:0,下午:4,晚上:8}[band];openEvent({date,kind:'课程',start:db.profile.periods[index][0],end:db.profile.periods[index+1][1]})},
 event:showEvent,
 editEvent:key=>{const e=event(key);if(topModal())close();if(e)openEvent(e)},
 undoEvent,
 finish:key=>applyAction('toggle',topModal()?.eventBase||event(key)),
 async deleteOne(key){
  const sheet=topModal(),e=sheet?.eventBase||event(key)
  if(!e||!await ask('删除这条安排？',e.title+'　'+fullDate(e.date),'删除',true))return
  await applyAction('delete',e,sheet)
 },
 series:group=>{
  const set=db.events.filter(e=>e.group===group)
  dialog('同组安排',note('此操作仅影响这个重复组或教学班。')+`<div class="mini-actions">${btn('移除今天起的安排','deleteSeries',group,'Trash2','btn')}${btn('移除整组','deleteSeriesAll',group,'Trash2','text-danger')}</div>`+set.map(e=>eventRow(e,true)).join(''))
 },
 deleteSeries:key=>deleteSeries(key,false),deleteSeriesAll:key=>deleteSeries(key,true),
 oneICS:key=>{const e=event(key);if(e)saveCalendar([e],e.title.replace(/[\\/:*?"<>|]/g,'_'))},
 examExport:()=>saveCalendar(examSet().items,'考试安排'),
 calendarExport:()=>dialog('导出日历',form('exportCalendar',field('范围',select('range',[['future','今天及以后'],['seven','从今天起 7 天'],['week','所选周'],['all','全部记录']],'future'),'full')+field('类型',select('kind',['全部',...kinds],'全部'),'full')+check('done','包含已完成')+note('文件含地点和备注，请妥善保管。导入后由系统日历处理提醒，日程有变化时请相应更新。','full'),'导出 ICS',sharedCalendarFile([])?btn('系统分享','shareCalendar','','ArrowUpRight'):'')),
 shareCalendar:async(_,b)=>{
  const rows=calendarRange(Object.fromEntries(new FormData(b.closest('form'))))
  if(!rows.length)return toast('请选择有记录的时间范围。')
  const file=sharedCalendarFile(rows)
  if(!file)return toast('系统无法分享这个日历，请使用导出 ICS。')
  try{await navigator.share({files:[file]})}catch(e){if(e.name!=='AbortError')toast('没有完成分享，可改用导出 ICS。')}
 },
 weekScope:v=>{rt.scope=v;render()},
 monthShift:d=>{const ref=new Date(rt.date.slice(0,7)+'-01T00:00:00Z');ref.setUTCMonth(ref.getUTCMonth()+Number(d));rt.date=ref.toISOString().slice(0,10);render()},
 term:editTerm,
 findTime:()=>dialog('找共同空档',form('freeTime',field('日期',input('day',rt.date,'date','required'))+field('至少几分钟',input('duration',45,'number','required min="5" max="720"'))+field('最早开始',input('from','08:00','time','required'))+field('最晚结束',input('to','22:00','time','required'))+field('同伴的忙碌时段',area('blocks','','placeholder="09:00-10:30&#10;13:20-15:10"'),'full','合并多人的忙碌时间，每行一段。不会向同伴公开你的日程。'),'查找空档')+'<div id="slots"></div>'),
 fillSlot:pair=>{const [date,start,end]=pair.split('|');openEvent({date,start,end,kind:'活动'})}
},{
 async eventEditor(v,f){
  const origin=f.draft
  const row=cleanEvent({...origin,...v,termCourse:false,termExam:false,term:['课程','考试'].includes(v.kind)?v.term:'',lead:v.start?v.lead:-1,seat:v.kind==='考试'?v.seat:'',teacher:v.kind==='课程'?v.teacher:''})
  if(f.base){
   const saved=await editSafely(f.base,row,f)
   if(!saved)return
   if(saved.copy){
    if(!await addEvents([saved.copy]))return
   }else{
    row.date=saved.date;toast('修改已保存')
   }
  }else if(!await addEvents(repeated(Number(v.every),row,v.until)))return
  rt.date=row.date;f.closest('dialog').close();render()
 },
 async termEditor(v){
  if(!validDate(v.weekOne)||dayIndex(v.weekOne)!==0)throw new Error('第一周起始日需要是周一。')
  if(!validDate(v.lastDate)||v.lastDate<v.weekOne||offset(v.lastDate,v.weekOne)>366)throw new Error('请核对排课截止日。')
  const excluded=v.exclusions.split(/[\s,，]+/).filter(Boolean)
  if(excluded.some(d=>!validDate(d)))throw new Error('停课日期格式应为 YYYY-MM-DD。')
  const grid=periods.map((_,i)=>[v['from'+i],v['to'+i]])
  if(grid.some(([a,b],i)=>!validTime(a)||!validTime(b)||a>=b||i&&a<grid[i-1][1]))throw new Error('节次时间不能倒置或重叠。')
  await updateProfile({weekOne:v.weekOne,lastDate:v.lastDate,exclusions:excluded,periods:grid})
  close();render();toast('已更新学期设置')
 },
 exportCalendar(v){
  const events=calendarRange(v)
  if(!events.length)throw new Error('请选择有记录的时间范围。')
  saveCalendar(events);close()
 },
 freeTime(v){
  const blocks=v.blocks.trim().split(/\n/).filter(Boolean).map(s=>s.trim().split(/\s*[-—–至~]\s*/))
  const slots=freeTime(db.events,v.day,v.from,v.to,+v.duration,blocks)
  $('#slots').innerHTML=section(slots.length+' 段可用时间')+slots.map(([a,b])=>row(a+'–'+b,(min(b)-min(a))+' 分钟','fillSlot',[v.day,a,hhmm(min(a)+Number(v.duration))].join('|'))).join('')+note('仅比较这里的日程与填写的时段。选择后可按最短时长新建活动。','fine')
 }
},{},{examTerm:v=>{rt.examTerm=v;render()}})
async function deleteSeries(group,all){
 const guard=checkpoint(),test=e=>e.group===group&&(all||e.date>=today()),count=db.events.filter(test).length
 if(!count)return toast('没有要删除的安排')
 if(!await ask('移除 '+count+' 项安排？','删除后无法自动恢复。','确认移除',true))return
 await commit({events:db.events.filter(e=>!test(e))},guard)
 for(const d of $$('dialog[open]'))d.close()
 render();toast('已移除 '+count+' 项安排')
}
