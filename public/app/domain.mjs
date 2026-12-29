import {gradePoints,guessSpot,kinds,periods,spotById,flat} from './data.mjs'
export const pad=n=>String(n).padStart(2,'0')
export const cst=(t=Date.now())=>new Date(Number(t)+28800000).toISOString().slice(0,19)
export const today=()=>cst().slice(0,10)
export const timeNow=()=>cst().slice(11,16)
export const validDate=d=>typeof d==='string'&&/^(?:19|20|21)\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d
export const validTime=t=>typeof t==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t)
export function plus(d,n=1){return new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10)}
export const offset=(a,b=today())=>Math.round((Date.parse(a)-Date.parse(b))/86400000)
export const dayIndex=d=>(new Date(d).getUTCDay()+6)%7
export const weekStart=d=>plus(d,-dayIndex(d))
export const weekday=d=>'周'+'一二三四五六日'[dayIndex(d)]
export const shortDate=d=>validDate(d)?Number(d.slice(5,7))+'月'+Number(d.slice(8,10))+'日':'日期待核'
export const fullDate=d=>validDate(d)?d.slice(0,4)+'年'+shortDate(d)+' '+weekday(d):'日期待核'
export const relative=(d,b=today())=>({0:'今天',1:'明天',2:'后天','-1':'昨天'})[offset(d,b)]||((d?.slice(0,4)!==b.slice(0,4))?d?.slice(0,4)+'年':'')+shortDate(d)
export const when=t=>t&&Number.isFinite(+new Date(t))?cst(+new Date(t)).slice(0,16).replace('T',' '):'尚无记录'
export const min=t=>validTime(t)?Number(t.slice(0,2))*60+Number(t.slice(3)):0
export const hhmm=n=>pad(Math.floor(n/60)%24)+':'+pad(n%60)
export const timestamp=(d,t)=>Date.parse(d+'T'+(t||'00:00')+':00+08:00')
export const eventStart=e=>timestamp(e.date,e.start)
export const eventEnd=e=>timestamp(e.endDate||e.date,e.end||(e.start||'23:59'))+(e.end?0:60000)
export const relevant=(e,d)=>e.date<=d&&(e.endDate||e.date)>=d&&!(e.endDate===d&&e.date!==d&&e.end==='00:00')
const byTitle=new Intl.Collator('zh-CN').compare
export const eventSort=(a,b)=>a.date.localeCompare(b.date)||(a.start||'').localeCompare(b.start||'')||byTitle(a.title,b.title)
export const eventTime=e=>!e.start?'全天':e.start+(e.end?'–'+(e.endDate&&e.date!==e.endDate?shortDate(e.endDate)+' ':'')+e.end:'')
export const scheduleOn=(arr,d)=>arr.filter(e=>relevant(e,d)).sort(eventSort)
export const id=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2)
const str=(v,n=200)=>String(v??'').trim().slice(0,n)
export function cleanEvent(row){
 if(!row||typeof row!=='object'||!str(row.title))throw new Error('请填写名称。')
 const date=str(row.date),start=str(row.start),end=str(row.end),endDate=str(row.endDate)||date
 if(!validDate(date)||!validDate(endDate)||endDate<date||offset(endDate,date)>366)throw new Error('请核对日期，单次安排最长为一年。')
 if(start&&!validTime(start)||end&&(!start||!validTime(end)))throw new Error('时间应为 24 小时制，例如 09:15。')
 if(end&&date===endDate&&end<=start)throw new Error('结束时间要晚于开始时间，跨夜请修改结束日期。')
 const location=str(row.location)
 const place=row.place==='-'?'-':typeof row.place==='string'&&Object.hasOwn(spotById,row.place)?row.place:guessSpot(location)
 return {id:str(row.id,96)||id(),title:str(row.title,210),kind:kinds.includes(row.kind)?row.kind:'其他',date,endDate,start,end,location,place,
  note:str(row.note,5000),source:str(row.source,160),url:str(row.url,1200),group:str(row.group,140),done:row.done===true,allDay:!start,lead:[-1,0,5,10,15,30,60,120,720,1440,2880,10080].includes(+row.lead)&&row.lead!==''?+row.lead:-1,
  ...(row.termExam===true&&row.kind==='考试'&&row.source==='教务直连'&&str(row.term,60)?{termExam:true}:{}),
  ...(row.termCourse===true&&row.kind==='课程'&&row.source==='教务直连'&&str(row.term,60)?{termCourse:true}:{}),
  teacher:str(row.teacher,100),term:str(row.term,60),seat:str(row.seat,80),section:str(row.section,150),uid:str(row.uid,240)}
}
export function duplicateKey(e){return JSON.stringify([e.kind,flat(e.title),e.date,e.endDate||e.date,e.start||'',e.end||'',flat(e.location||''),flat(e.section||''),flat(e.seat||''),flat(e.teacher||'')])}
// Reconciliation is available only for a complete, explicitly selected school semester.
export function missingTermCourses(incoming,current){
 if(!incoming.length||!incoming[0]?.term||incoming.some(e=>!e.termCourse||e.term!==incoming[0].term||e.kind!=='课程'||!e.start||!e.end))return []
 const keys=new Set(incoming.map(duplicateKey))
 return current.filter(e=>e.termCourse&&e.source==='教务直连'&&e.kind==='课程'&&!e.done&&e.term===incoming[0].term&&!keys.has(duplicateKey(e)))
}
export function hasOverlap(a,b){
 if(a.id&&b.id&&a.id===b.id||a.done||b.done||!a.start||!b.start)return false
 return eventStart(a)<eventEnd(b)&&eventStart(b)<eventEnd(a)
}
export function overlapping(e,others){return others.filter(o=>hasOverlap(o,e))}
export function repeated(every,entry,until,times=0){
 const e=cleanEvent(entry)
 if(!every)return [e]
 const step=Number(every)
 if(![1,7,14].includes(step))throw new Error('请检查重复周期。')
 if(!times&&(!validDate(until)||until<e.date))throw new Error('重复结束日期不能早于第一次安排。')
 const count=times||Math.floor(offset(until,e.date)/step)+1
 if(count>370||count<1)throw new Error('一次最多生成 370 次安排。')
 const group=id()
 return Array.from({length:count},(_,i)=>({...e,id:i?id():e.id,group,date:plus(e.date,step*i),endDate:plus(e.endDate,step*i)}))
}
export function previewImport(incoming,current){
 const keys=new Set(current.map(duplicateKey)), uids=new Set(current.map(e=>e.uid).filter(Boolean))
 const fresh=[],duplicates=[],conflicts=[],sameDay=new Map()
 const span=e=>{
  const arr=[e.date]
  if(e.start&&e.endDate>e.date)for(let d=plus(e.date);d<=e.endDate;d=plus(d))arr.push(d)
  return arr
 }
 const insert=e=>{
   if(!e.start||e.done)return
   for(const day of span(e)){
    if(!sameDay.has(day))sameDay.set(day,[])
    sameDay.get(day).push(e)
   }
 }
 for(const e of current)insert(e)
 for(const row of incoming){
  const e=cleanEvent(row),key=duplicateKey(e)
  if(keys.has(key)||e.uid&&uids.has(e.uid)){duplicates.push(e);continue}
  keys.add(key);if(e.uid)uids.add(e.uid)
  const set=[...new Set(span(e).flatMap(d=>sameDay.get(d)||[]))]
  const clash=overlapping(e,set)
  if(clash.length)conflicts.push({event:e,with:clash})
  insert(e);fresh.push(e)
 }
 return {fresh,duplicates,conflicts}
}
export function courseEvents(courses,periodGrid=periods){
 return courses.flatMap(course=>{
  const group=id()
  return course.slots.map(s=>{
   const location=[s.campus,s.building+(s.room?'-'+s.room:'')].filter(Boolean).join(' ')
   const start=periodGrid[s.start-1]?.[0],end=periodGrid[s.end-1]?.[1]
   if(!validTime(start)||!validTime(end))throw new Error('请先核对节次时间。')
   return cleanEvent({title:course.title,section:course.section,kind:'课程',group,date:s.date,start,end,location,source:'教务导出',lead:15,note:'第 '+s.start+(s.end===s.start?'':'–'+s.end)+' 节'})
  })
 })
}
export function grade(raw){
 const title=str(raw.title,150),credits=Number(raw.credits),letter=str(raw.letter).toUpperCase()
 if(!title||!Number.isFinite(credits)||credits<=0||credits>100||!Object.hasOwn(gradePoints,letter))throw new Error('请核对课程名称、学分和等级。')
 const points=letter==='自填'?Number(raw.points):gradePoints[letter]
 if(letter==='自填'&&(str(raw.points)===''||!Number.isFinite(points)||points<0||points>4.3))throw new Error('自填绩点须在 0 到 4.3 之间。')
 return {id:str(raw.id,96)||id(),title,term:str(raw.term,60),credits,letter,points,pass:!['F','PF-F','待出分'].includes(letter)&&points!==0,coursework:str(raw.coursework,120),midterm:str(raw.midterm,40),finalExam:str(raw.finalExam,40),overall:str(raw.overall,40),category:str(raw.category,40),omit:raw.omit===true}
}
export const gradeKey=g=>flat(g.title)+'|'+flat(g.term)
export function planGrades(rows,current){
 const fresh=[],duplicates=[],updates=[],consumed=new Set(),lookup=new Map()
 for(const g of current){
  const k=gradeKey(g)
  if(!lookup.has(k))lookup.set(k,[])
  lookup.get(k).push(g)
 }
 for(const g of rows){
  const key=gradeKey(g),found=lookup.get(key)||[]
  if(consumed.has(key)){duplicates.push(g);continue}
  consumed.add(key)
  if(!found.length){fresh.push(g);continue}
  const old=found[0]
  if(found.length!==1||old.letter!=='待出分'||g.letter==='待出分'||old.credits!==g.credits){duplicates.push(g);continue}
  const item={...g,id:old.id,omit:g.omit||old.omit}
  for(const field of ['coursework','midterm','finalExam','overall','category'])item[field]=item[field]||old[field]||''
  updates.push(item)
 }
 return {fresh,duplicates,updates}
}
export function stats(rows){
 let earned=0,weight=0,total=0
 for(const r of rows){
  if(r.omit)continue
  if(r.pass)earned+=r.credits
  if(r.points!==null){weight+=r.credits;total+=r.credits*r.points}
 }
 return {earned:+earned.toFixed(4),weight:+weight.toFixed(4),total,gpa:weight?total/weight:null}
}
export function targetGrade(rows,goal,credits){
 const {weight,total}=stats(rows)
 return credits>0?(goal*(weight+credits)-total)/credits:null
}
export function regression(points){
 const n=points.length
 if(n<2||points.some(p=>p.length!==2||p.some(v=>!Number.isFinite(v))))throw new Error('请至少输入两组有效的 x 与 y。')
 const sum=f=>points.reduce((s,[x,y])=>s+f(x,y),0)
 const mx=sum(x=>x)/n,my=sum((_,y)=>y)/n
 const xx=sum(x=>(x-mx)**2),xy=sum((x,y)=>(x-mx)*(y-my)),yy=sum((_,y)=>(y-my)**2)
 if(!xx)throw new Error('所有 x 相同，无法拟合斜率。')
 const slope=xy/xx,intercept=my-slope*mx,r2=yy?Math.min(1,xy**2/(xx*yy)):null
 const se=n>2?Math.sqrt(sum((x,y)=>(y-slope*x-intercept)**2)/((n-2)*xx)):null
 return {n,mx,my,slope,intercept,r2,se}
}
export function freeTime(events,day,from='08:00',to='22:00',length=30,blocks=[]){
 const a=min(from),b=min(to)
 if(!validDate(day)||!validTime(from)||!validTime(to)||a>=b||length<1)throw new Error('请核对日期、时间范围和最短时长。')
 const busy=events.filter(e=>!e.done&&relevant(e,day)).map(e=>[e.date<day?0:min(e.start),!e.start||e.endDate>day?1440:e.end?min(e.end):min(e.start)+1])
 for(const pair of blocks){
  if(!validTime(pair[0])||!validTime(pair[1])||min(pair[1])<=min(pair[0]))throw new Error('忙碌时段请写成 09:00-10:00，每行一段。')
  busy.push(pair.map(min))
 }
 let start=a;const gaps=[]
 for(const [x,y] of busy.sort((i,j)=>i[0]-j[0])){
  if(start>=b)break
  if(Math.min(b,x)-start>=length)gaps.push([hhmm(start),hhmm(Math.min(b,x))])
  start=Math.max(y,start)
 }
 if(b-start>=length)gaps.push([hhmm(start),hhmm(b)])
 return gaps
}
export function bestBus(line,start,end){
 const a=line.stops.indexOf(start)
 if(a<0||!start||!end||start===end)return null
 const b=line.stops.indexOf(end,a+1)
 if(b<0)return null
 return {id:line.id,stops:line.stops.slice(a,b+1),steps:b-a,unknown:line.stops.slice(a,b).includes(null)}
}
export function parseTimetable(text){
 const times=String(text).trim().split(/[\s,，、;；]+/).filter(Boolean).map(x=>x.replace('：',':').replace(/^(\d):/,'0$1:'))
 if(!times.length||!times.every(validTime))throw new Error('请按 07:50 08:10 这样的格式填写时刻。')
 return [...new Set(times)].sort()
}
