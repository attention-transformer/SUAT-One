'use strict'
// SUAT timetable export. Only timetable fields and the selected semester's calendar
// leave the official page. No identity information, login material or whole response is persisted.
function isoDate(s){
 if(typeof s!=='string')return ''
 const date=s.slice(0,10)
 return /^20\d\d-\d\d-\d\d$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date?date:''
}
function time(s){
 const m=String(s??'').trim().match(/^(\d{1,2}):?(\d{2})(?::\d\d)?$/)
 if(!m||+m[1]>23||+m[2]>59)return ''
 return m[1].padStart(2,'0')+':'+m[2]
}
const str=v=>String(typeof v==='object'&&v?v.nameZh||v.nameCn||v.name||'':v??'').trim().replace(/\s+/g,' ').slice(0,130)
const safeId=v=>/^[1-9]\d{0,8}$/.test(String(v))?String(v):''
const days=(week,dow)=>7*(week-1)+dow-1
function calendar(semester={}){
 const known=new Map(),conflicts=new Set()
 for(const cell of (Array.isArray(semester.dateWeekComparisons)?semester.dateWeekComparisons:[]).slice(0,550)){
  const week=Number(cell?.week),dow=Number(cell?.weekdayNum),date=isoDate(cell?.date_)
  if(!Number.isInteger(week)||week<1||week>53||!Number.isInteger(dow)||dow<1||dow>7||!date)continue
  const key=days(week,dow)
  if(known.has(key)&&known.get(key)!==date)conflicts.add(key)
  known.set(key,date)
 }
 const first=isoDate(semester.startDate),last=isoDate(semester.endDate)
 return (w,d)=>{
  const n=days(w,d)
  if(conflicts.has(n))return {date:'',reason:'日历冲突'}
  if(known.has(n))return {date:known.get(n),exact:true}
  // Incomplete comparison tables may omit a cancelled class. Never fill such holes.
  if(known.size||!first||new Date(first).getUTCDay()!==1)return {date:'',reason:known.size?'缺少日期对照':'学期起点待核'}
  const date=new Date(Date.parse(first)+n*86400000).toISOString().slice(0,10)
  return last&&date>last?{date:'',reason:'超出学期'}:{date,estimated:true}
 }
}
const labels=['课程名称','日期','开始时间','结束时间','节次','地点','教师','教学班','学期','备注']
function courseGrid(raw,semester={}){
 const candidates=[raw,raw?.data,raw?.result]
 const main=candidates.find(x=>Array.isArray(x?.studentTableVms)||Array.isArray(x?.activities))
 if(!main)return null
 const tables=Array.isArray(main.studentTableVms)?main.studentTableVms:[main]
 if(tables.length!==1||!Array.isArray(tables[0]?.activities))return null
 const table=tables[0]
 const sem=semester==null?{}:semester
 const ownSemester=main.semester||table.semester||{}
 if(safeId(sem.id)&&safeId(ownSemester.id)&&String(sem.id)!==String(ownSemester.id))return null
 const config={...ownSemester,...sem}
 const when=calendar(config)
 const grid=table.timeTableLayout?.courseUnitList||main.timeTableLayout?.courseUnitList||[]
 const hours=new Map()
 for(const unit of Array.isArray(grid)?grid:[]){
  if(unit&&Number.isInteger(+unit.indexNo))hours.set(+unit.indexNo,[time(unit.startTime),time(unit.endTime)])
 }
 const rows=[],missing={},seen=new Set()
 let estimates=0
 const skip=(key,n=1)=>{missing[key]=(missing[key]||0)+n}
 for(const item of table.activities.slice(0,12500)){
  if(!item||typeof item!=='object'||item.cancelled===true||item.canceled===true)continue
  const title=str(item.courseName||item.lessonName||item.course)
  const start=+item.startUnit,end=+item.endUnit||start
  const block=Number.isInteger(start)&&Number.isInteger(end)&&start>=1&&end>=start&&end<=12?start+'-'+end:''
  const a=time(item.startTime)||hours.get(start)?.[0]||'',b=time(item.endTime)||hours.get(end)?.[1]||''
  if(!title||(!(a&&b)&&!block)||a&&b&&a>=b){skip('名称或时段不全');continue}
  const week=Number(item.weekday)
  const explicit=isoDate(item.date||item.scheduleDate||item.teachDate||item.lessonDate)
  const weekList=Array.isArray(item.weekIndexes)?[...new Set(item.weekIndexes.slice(0,53).map(Number))]:[]
  if(!explicit&&(!weekList.length||!Number.isInteger(week)||week<1||week>7)){skip('缺少日期或周次');continue}
  const building=str(item.building||item.buildingName),room=str(item.room||item.roomName)
  const address=[str(item.campus||item.campusName),building&&room.startsWith(building)?'':building,room].filter(Boolean).join(' ')
  const teachers=Array.isArray(item.teachers)?item.teachers.map(str).filter(Boolean).join('、'):str(item.teacherName||item.teachers)
  for(const w of explicit?[0]:weekList){
    if(!explicit&&(!Number.isInteger(w)||w<1||w>53)){skip('周次无效');continue}
    const d=explicit?{date:explicit}:when(w,week)
    if(!d.date){skip(d.reason);continue}
    if(d.estimated)estimates++
    const remark=[item.experiment?'实验课':'',w?'第 '+w+' 周':'',d.estimated?'由学期周一推算，需核对调停课':''].filter(Boolean).join(' · ')
    const record=[title,d.date,a&&b?a:'',a&&b?b:'',block,address,teachers,str(item.lessonCode||item.section),str(config.nameZh||config.name||item.semesterName),remark]
    const key=JSON.stringify(record)
    if(!seen.has(key)){seen.add(key);rows.push(record)}
    if(rows.length>12500)throw Error('too-many')
  }
 }
 const warnings=Object.entries(missing).map(([k,n])=>k+'，跳过 '+n+' 项')
 if(estimates)warnings.push(estimates+' 个时段按学期第一周推算，请核对调课和停课日期。')
 rows.sort((x,y)=>x[1].localeCompare(y[1])||x[2].localeCompare(y[2]))
 return {rows:rows.length?[labels,...rows]:[],warnings,estimates}
}
// Executed only on the selected course page in the dedicated, signed-in browser.
// The term must be one of the school's options, never an ID supplied by our client.
async function readCoursePage(){
 if(location.origin!=='https://jw.suat-sz.edu.cn'||!/^\/student\/for-std\/course-table(?:\/|$)/.test(location.pathname))return {issue:'page'}
 if(document.querySelector('input[type=password]'))return {issue:'login'}
 const option=document.querySelector('#allSemesters option:checked')
 const key=option?.value?.trim()
 if(!/^[1-9]\d{0,8}$/.test(key||''))return {issue:'semester'}
 const selection=()=>document.querySelector('#allSemesters option:checked')?.value?.trim()
 const get=async path=>{
  const res=await fetch(path,{credentials:'same-origin',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(10500),headers:{Accept:'application/json'}})
  if(res.type==='opaqueredirect'||[401,403].includes(res.status)||/^text\/html/i.test(res.headers.get('Content-Type')||''))return {issue:'login'}
  if(!res.ok||!/^application\/json/i.test(res.headers.get('Content-Type')||'')||Number(res.headers.get('Content-Length'))>9000000)return null
  return res.json()
 }
 const basic=(obj,keys)=>Object.fromEntries(keys.filter(k=>['number','string','boolean'].includes(typeof obj?.[k])).map(k=>[k,obj[k]]))
 const name=v=>typeof v==='string'?v.slice(0,130):typeof v?.nameZh==='string'?v.nameZh.slice(0,130):''
 let source=Array.isArray(window.semesters)?window.semesters.find(s=>String(s?.id)===key):null
 if(!source?.dateWeekComparisons?.length){
  const extended=await get('/student/ws/semester/get/'+key).catch(()=>null)
  if(extended?.issue==='login')return extended
  if(extended&&String(extended.id)===key)source=extended
 }
 if(selection()!==key)return {issue:'change'}
 const semester={id:key,nameZh:(option.textContent||'').trim().slice(0,70),...basic(source,['startDate','endDate'])}
 if(Array.isArray(source?.dateWeekComparisons))semester.dateWeekComparisons=source.dateWeekComparisons.slice(0,550).map(d=>basic(d,['week','weekdayNum','date_']))
 const base='/student/for-std/course-table/semester/'+key+'/print-data'
 const data=await get(base+'?semesterId='+key+'&hasExperiment=true')
 if(selection()!==key)return {issue:'change'}
 if(data?.issue==='login')return data
 if([data?.semester?.id,data?.semesterId,data?.studentTableVms?.[0]?.semester?.id].some(id=>id!=null&&String(id)!==key))return {issue:'change'}
 if(!Array.isArray(data?.studentTableVms)||data.studentTableVms.length!==1)return {issue:'format'}
 const table=data.studentTableVms[0]
 if(!Array.isArray(table.activities)||!table.activities.length)return {issue:'empty'}
 if(table.activities.length>12500)return {issue:'size'}
 const sourceGrid=table.timeTableLayout?.courseUnitList
 const courseUnitList=Array.isArray(sourceGrid)?sourceGrid.slice(0,40).map(v=>basic(v,['indexNo','startTime','endTime'])):[]
 const activities=table.activities.map(a=>({
  ...basic(a,['courseName','lessonName','lessonCode','weekday','date','startUnit','endUnit','startTime','endTime','experiment','cancelled','canceled']),
  campus:name(a.campus),building:name(a.building),room:name(a.room),
  teachers:Array.isArray(a.teachers)?a.teachers.slice(0,18).map(name):[],
  weekIndexes:Array.isArray(a.weekIndexes)?a.weekIndexes.slice(0,53).filter(n=>typeof n==='number'||typeof n==='string'&&/^\d{1,2}$/.test(n)):[]
 }))
 return {semester,activities,timeTableLayout:{courseUnitList}}
}
module.exports={courseGrid,calendar,readCoursePage}
