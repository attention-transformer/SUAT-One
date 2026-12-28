import ICAL from 'ical.js'
import {cleanEvent,cst,grade,id,validTime,validDate,plus,offset,today,pad} from './domain.mjs'
import {kinds,periods} from './data.mjs'
function dateCell(v){
 const s=String(v??'').trim()
 if(/^\d{5}(\.\d+)?$/.test(s))return plus('1899-12-30',Math.floor(Number(s)))
 const m=s.match(/^(\d{4})[./年-](\d{1,2})[./月-](\d{1,2})日?/)
 return m?[m[1],pad(m[2]),pad(m[3])].join('-'):s
}
function timeCell(v){
 const s=String(v??'').trim().replace('：',':')
 if(!s)return ''
 if(/^0\.\d+$/.test(s)){const n=Math.round(Number(s)*1440)%1440;return pad(Math.floor(n/60))+':'+pad(n%60)}
 const m=s.match(/(?:^|[ T])(\d{1,2}):(\d\d)/)
 return m?pad(m[1])+':'+m[2]:s
}
export function readCSV(text){
 const first=text.replace(/^\ufeff/,'').split(/\r?\n/,1)[0]
 const delim=first.includes('\t')?'\t':first.includes(',')?',':';'
 const rows=[];let row=[],col='',quote=false
 text=text.replace(/^\ufeff/,'').replace(/\r\n?/g,'\n')
 for(let i=0;i<text.length;i++){
  const c=text[i]
  if(c==='"'){
   if(quote&&text[i+1]==='"'){col+='"';i++}
   else if(quote||!col)quote=!quote
   else col+=c
  }else if(!quote&&c===delim){row.push(col.trim());col=''}
  else if(!quote&&c==='\n'){row.push(col.trim());if(row.some(Boolean))rows.push(row);row=[];col=''}
  else col+=c
 }
 if(quote)throw new Error('表格里有未闭合的引号。')
 row.push(col.trim());if(row.some(Boolean))rows.push(row)
 if(rows.length>30000)throw new Error('请分批导入，每批不超过三万行。')
 return rows
}
// A common school layout combines the date, interval, hall and seat number in one cell.
export function examBlock(text){
 const s=String(text||'').normalize('NFKC').replace(/[;；\r\n\s]+/g,' ').trim()
 if(!s)return null
 const date=s.match(/20\d\d[年./-]\d{1,2}[月./-]\d{1,2}日?/)
 const ranges=Array.from(s.matchAll(/(?:^|\D)(\d{1,2}:\d\d)(?::\d\d)?\s*(?:至|到|[-~–—−])\s*(\d{1,2}:\d\d)(?::\d\d)?(?!\d)/g))
 if(!date||ranges.length!==1)throw Error('请核对考试时间地点，需有一个日期和完整的起止时刻。')
 const range=ranges[0],start=timeCell(range[1]),end=timeCell(range[2])
 if(!validTime(start)||!validTime(end)||start>=end)throw Error('请核对考试起止时间。')
 const seat=s.match(/(?:座位(?:号|号码)?|座号)\s*[:#]?\s*\(?([A-Za-z0-9-]{1,14})\)?/i)?.[1]||''
 const rest=s.slice(range.index+range[0].length).split(/座(?:位|号)|姓名|学号|监考|考生|身份证|手机|电话|备注|考务|状态|准考证/)[0]
 const location=rest.replace(/^[\s,)()、。.:/-]*(?:(?:考试)?(?:地点|考场|教室)\s*:?\s*)?/,'').replace(/[\s,、.:/(]+$/,'').trim()
 if(location.length>120||/\d{11}/.test(location))throw Error('考试地点内容过长，请核对原文。')
 return {date:dateCell(date[0]),start,end,seat,location}
}
export function tableRows(rows,mode='日程',grid=periods){
 const ix=rows.slice(0,10).findIndex(r=>r.some(v=>/^(课程名称|课名|课程名|课程|标题|名称|事项|科目|考试科目|title|name|subject|course)$/i.test(String(v).trim())))
 if(ix<0)throw new Error('需要“名称”或“课程名称”列。使用教学班筛课请选全校开课文件。')
 const header=rows[ix].map(x=>String(x||'').trim().toLowerCase().replace(/[\s*]/g,''))
 const data=[],errors=[]
 for(const [j,row] of rows.slice(ix+1).entries()){
  if(!row.some(x=>String(x??'').trim()))continue
  const v=(keys)=>{for(const k of keys.split(' ')){const item=row[header.indexOf(k)];if(item!=null&&String(item).trim())return String(item).trim()}return ''}
  try{
   const title=v('课程名称 课名 课程名 课程 标题 名称 事项 科目 考试科目 title name subject course')
   if(mode==='成绩'){
    // The transcript uses dashes for unreleased results. Ignore those per
    // column, without treating zero, a letter suffix or arbitrary text as empty.
    let pending=false
    const field=(keys,track=false)=>{
     for(const key of keys.split(' ')){
      const raw=v(key)
      if(!raw)continue
      if(/^(?:[-‐‑‒–—―－−]+|待出分|未出分|待公布|未公布|待发布|未发布|未录入)$/.test(raw)){
       if(track)pending=true
       continue
      }
      return raw
     }
     return ''
    }
    const letter=field('等级 成绩等级 等级成绩 五级制 五级制成绩 最终成绩 总评成绩 成绩 grade letter',true).replace('＋','+').replace('－','-').toUpperCase()
    const points=field('绩点 课程绩点 学分绩点值 绩点数 gpa points',true)
    const pf=/P\/?F|二级制|通过制/i.test(v('计分方式 考核方式 评分方式 制式'))
    const coursework=field('过程成绩 平时成绩 平时分 平时 过程分 coursework'),midterm=field('期中成绩 期中分 期中 midterm'),finalExam=field('期末成绩 期末考试成绩 期末分 期末 final'),overall=field('总评成绩 总评分数 总评 百分制成绩 总成绩 overall')||(/^\d+(?:\.\d+)?$/.test(letter)?letter:'')
    const code=!letter&&!points&&(pending||coursework||midterm||finalExam)&&!overall?'待出分':letter==='通过'||letter==='合格'?'P':letter==='不通过'||letter==='不合格'||letter==='F'&&pf?'PF-F':/^[A-DFP][+-]?$/.test(letter)?letter:points?'自填':letter
    data.push(grade({title,term:v('学年学期 学期 term semester'),category:v('类别 课程性质 课程类别 category')||v('修读性质 考试性质'),credits:v('学分 credits credit'),letter:code,points,coursework,midterm,finalExam,overall,omit:/^(是|1|true|yes)$/i.test(v('是否排除 排除 omit'))}))
   }else{
    const isExam=mode==='考试'||header.includes('考试时间')||header.includes('考试时间地点')||header.includes('时间地点')&&mode==='日程'
    if(isExam&&/取消|作废|撤销|免考|停考/.test(v('状态 考试状态')))throw Error('该场考试已取消、免考或失效，未加入日程。')
    const block=isExam?examBlock(v('时间地点 考试时间地点 考试时间及地点')):null
    const stamp=v('考试时间 上课时间 起止时间 时间')
    const range=stamp.match(/\d{1,2}[:：]\d\d/g)||[]
    const period=v('节次 上课节次 第几节').match(/\d+/g)||[]
    const rawKind=v('类型 分类 kind type')
    const kind=kinds.includes(rawKind)?rawKind:isExam?'考试':mode==='课程'?'课程':'其他'
    const start=block?.start||timeCell(v('开始时间 开始 考试开始时间 上课开始时间 start')||range[0]||grid[Number(period[0])-1]?.[0])
    const end=block?.end||timeCell(v('结束时间 结束 考试结束时间 上课结束时间 end')||range[1]||grid[Number(period.at(-1))-1]?.[1])
    const date=block?.date||dateCell(v('日期 考试日期 上课日期 开始日期 date')||stamp||v('考试开始时间 开始时间'))
    if(!start&&['考试','课程'].includes(kind)&&stamp&&!range.length)throw new Error('无法识别具体时刻。')
    data.push(cleanEvent({title,kind,date,start,end,term:v('学年学期 学期 term semester'),section:v('教学班 教学班代码 section'),endDate:dateCell(v('结束日期 enddate')),teacher:v('教师 任课教师 老师 teacher'),seat:v('座位 座号 考试座位号 座位号 seat')||block?.seat||'',location:v('地点 教室 上课地点 考试地点 考场名称 考试教室 考场 location room')||block?.location||'',note:[v('备注 内容 说明 note description'),isExam&&v('状态 考试状态')?'教务状态 '+v('状态 考试状态'):'' ].filter(Boolean).join(' · '),lead:kind==='考试'?60:kind==='课程'?15:-1,source:'本地表格'}))
   }
  }catch(e){errors.push('第 '+(ix+j+2)+' 行，'+e.message)}
 }
 return {data,errors}
}
function localTime(v){
 if(v.isDate)return {date:v.toString(),time:''}
 const zone=v.zone?.tzid
 const txt=zone==='floating'||zone==='Asia/Shanghai'||zone==='Asia/Chongqing'?v.toString():cst(v.toUnixTime()*1000)
 const date=txt.slice(0,10),time=txt.slice(11,16)
 if(!validDate(date)||!validTime(time))throw new Error('日历时间格式有误。')
 return {date,time}
}
function calendarFields(item,kind){
 const component=item.component
 const meta={}
 for(const key of ['teacher','section','term','seat']){
  const value=component.getFirstPropertyValue('x-suat-'+key)
  if(value)try{meta[key]=decodeURIComponent(String(value))}catch{}
 }
 const own=component.getFirstPropertyValue('x-suat-format')==='1'
 const seen=[meta.teacher,meta.section,meta.term,meta.seat?'座位 '+meta.seat:''].filter(Boolean).join('\n')
 let note=String(item.description||'').replace(/\r\n?/g,'\n')
 if(own&&seen&&(note===seen||note.startsWith(seen+'\n')))note=note.slice(seen.length).replace(/^\n/,'')
 const alarm=component.getFirstSubcomponent('valarm')?.getFirstProperty('trigger')
 let lead=own?-1:kind==='考试'?60:15
 if(alarm&&alarm.getParameter('related')!=='END'){
   const seconds=alarm.getFirstValue()?.toSeconds?.()
   if(Number.isFinite(seconds)&&seconds<=0&&Number.isInteger(seconds/60))lead=-seconds/60||0
 }
 return {...meta,note,lead}
}
export function readICS(input,kind='课程',anchor=today()){
 if(input.length>6*1024*1024)throw new Error('日历超过 6 MB，请缩短导出日期范围。')
 const root=new ICAL.Component(ICAL.parse(input.replace(/^\ufeff/,'').trim())),events=root.getAllSubcomponents('vevent')
 const data=[],errors=[]
 if(events.length>10000)throw new Error('单份日历最多导入一万项，请分批导入。')
 if(!events.length)throw new Error('日历中没有找到 VEVENT 日程。')
 const zones=new Set()
 try{
  for(const tz of root.getAllSubcomponents('vtimezone')){const z=new ICAL.Timezone(tz);if(z.tzid&&z.tzid!=='UTC'){ICAL.TimezoneService.register(z);zones.add(z.tzid)}}
  const exceptions=events.filter(c=>c.hasProperty('recurrence-id'))
  for(const [i,c] of events.entries()){
   try{
    if(c.hasProperty('recurrence-id')||c.getFirstPropertyValue('status')==='CANCELLED')continue
    const tzid=c.getFirstProperty('dtstart')?.getParameter('tzid')
    if(tzid&&!/^(UTC|GMT|Asia\/Shanghai|Asia\/Chongqing|Asia\/Hong_Kong|China Standard Time)$/i.test(tzid)&&!zones.has(tzid))throw new Error('缺少 '+tzid+' 的时区定义，请使用北京时间或 UTC 导出。')
    const uid=c.getFirstPropertyValue('uid')
    const ev=new ICAL.Event(c,{exceptions:exceptions.filter(e=>e.getFirstPropertyValue('uid')===uid)})
    if(!ev.startDate)throw new Error('日程没有开始日期。')
    const group=ev.isRecurring()?id():''
    const push=(a,b,item)=>{
     if(item.component.getFirstPropertyValue('status')==='CANCELLED')return
     const start=localTime(a),end=localTime(b||a)
     let day=end.date
     if(a.isDate&&day>start.date)day=plus(day,-1)
     const cat=item.component.getFirstPropertyValue('categories'),summary=item.summary||ev.summary||'未命名日程'
     const k=kinds.includes(String(cat).trim())?String(cat).trim():/考试|期中考|期末考/.test(summary)?'考试':kind
     data.push(cleanEvent({group,kind:k,title:summary,location:item.location||ev.location||'',date:start.date,start:start.time,endDate:day,end:!a.isDate&&(end.time!==start.time||day!==start.date)?end.time:'',...calendarFields(item,k),url:item.component.getFirstPropertyValue('url')||'',source:'日历文件',uid:uid?uid+'#'+start.date+'T'+start.time:''}))
    }
    if(ev.isRecurring()){
     const r=c.getFirstPropertyValue('rrule')
     if(r&&(!['DAILY','WEEKLY','MONTHLY','YEARLY'].includes(r.freq)||r.interval<1||Object.keys(r.parts||{}).some(k=>['BYSECOND','BYMINUTE','BYHOUR'].includes(k))))throw new Error('仅支持按日、周、月、年重复。')
     const it=ev.iterator()
     const limit=plus(anchor,548),lo=plus(anchor,-366)
     let count=0,next,limited=false
     while((next=it.next())){
      if(++count>4000||data.length>10000){limited=true;break}
      const occur=ev.getOccurrenceDetails(next),d=localTime(occur.startDate).date
      if(d>limit){limited=true;break}
      if(d<lo){limited=true;continue}
      push(occur.startDate,occur.endDate,occur.item)
     }
     if(limited)errors.push('“'+(ev.summary||'重复日程')+'”仅取过去一年至未来 18 个月内的有限次数。')
    }else push(ev.startDate,ev.endDate,ev)
   }catch(e){errors.push('第 '+(i+1)+' 条，'+e.message)}
   if(data.length>10000)throw new Error('日程太多，请分文件导入。')
  }
 }finally{for(const k of zones)ICAL.TimezoneService.remove(k)}
 return {data,errors}
}
const escapeICal=s=>String(s||'').replace(/\\/g,'\\\\').replace(/\r\n?|\n/g,'\\n').replace(/([,;])/g,'\\$1')
function fold(text){
 const pieces=[];let row='',n=0
 const enc=new TextEncoder()
 for(const word of text){
  const size=enc.encode(word).length
  if(n+size>75){pieces.push(row);row=' ';n=1}
  row+=word;n+=size
 }
 pieces.push(row)
 return pieces.join('\r\n')
}
const utc=d=>d.toISOString().slice(0,19).replace(/[-:]/g,'')+'Z'
const toUTC=(day,time)=>utc(new Date(day+'T'+time+':00+08:00'))
export function toICS(events){
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//SUAT One//Campus//ZH','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:深理日常']
 const stamp=utc(new Date())
 for(const e of events){
  lines.push('BEGIN:VEVENT','UID:'+escapeICal(e.id)+'@suat-one.local','DTSTAMP:'+stamp,'SUMMARY:'+escapeICal(e.title),'CATEGORIES:'+escapeICal(e.kind))
  if(e.start){
    lines.push('DTSTART:'+toUTC(e.date,e.start));if(e.end)lines.push('DTEND:'+toUTC(e.endDate||e.date,e.end))
  }else lines.push('DTSTART;VALUE=DATE:'+e.date.replaceAll('-',''),'DTEND;VALUE=DATE:'+plus(e.endDate||e.date).replaceAll('-',''))
  if(e.location)lines.push('LOCATION:'+escapeICal(e.location))
  lines.push('X-SUAT-FORMAT:1')
  for(const key of ['teacher','section','term','seat'])if(e[key])lines.push('X-SUAT-'+key.toUpperCase()+':'+encodeURIComponent(e[key]))
  const notes=[e.teacher,e.section,e.term,e.seat?'座位 '+e.seat:'',e.note].filter(Boolean).join('\n')
  if(notes)lines.push('DESCRIPTION:'+escapeICal(notes))
  if(/^https:\/\/[^\r\n]+$/.test(e.url))lines.push('URL:'+e.url)
  if(e.lead>=0&&e.start&&!e.done)lines.push('BEGIN:VALARM','TRIGGER:-PT'+e.lead+'M','ACTION:DISPLAY','DESCRIPTION:'+escapeICal(e.title),'END:VALARM')
  lines.push('END:VEVENT')
 }
 return [...lines,'END:VCALENDAR',''].map(fold).join('\r\n')
}
export function csv(rows){
 return '\ufeff'+rows.map(row=>row.map(s=>'"'+String(s??'').replace(/^(\s*[=+\-@\t\r])/,"'$1").replaceAll('"','""')+'"').join(',')).join('\r\n')
}
export async function readFile(file,mode,custom={}){
 if(!file||file.size>25*1024*1024)throw new Error('请选择小于 25 MB 的导出文件。')
 const ext=file.name.split('.').pop().toLowerCase()
 if(ext==='ics'){
  if(!['课程','考试','日程'].includes(mode))throw new Error('请先选择课程、考试或日程。')
  return readICS(await file.text(),mode==='日程'?'其他':mode)
 }
 if(ext==='xls')throw new Error('请在 Excel 或 WPS 中另存为 .xlsx 或 .csv 格式。')
 let rows
 if(ext==='xlsx')rows=await globalThis.CampusXlsxReader.readRows(await file.arrayBuffer())
 else{
   const buffer=await file.arrayBuffer()
   let t
   try{t=new TextDecoder('utf8',{fatal:true}).decode(buffer)}catch{t=new TextDecoder('gb18030').decode(buffer)}
   rows=readCSV(t)
 }
 if(mode==='教务'||mode==='教室'||rows[0]?.includes('日期时间地点人员')){
   const {weekOne,lastDate,excludedDates=[]}=custom
   const opts={weekOne,lastDate:lastDate||undefined,excludedDates}
   const result=globalThis.CampusAcademicExport.parse(rows,opts)
   const summary=result.summary
   const termIndex=rows[0].findIndex(t=>/^(学期|学年学期|学期名称)$/.test(String(t).trim()))
   if(termIndex>=0)summary.terms=[...new Set(rows.slice(1).map(r=>String(r[termIndex]??'').normalize('NFKC').replace(/\s+/g,'')).filter(Boolean))]
   let selected
   if(mode!=='教室')selected=globalThis.CampusAcademicExport.parseCourses(rows,opts)
   const errors=[]
   if(summary.unparsedSegments)errors.push(summary.unparsedSegments+' 段格式未识别')
   if(summary.segmentsWithoutRoom)errors.push(summary.segmentsWithoutRoom+' 段没有可靠教室信息')
   if(selected?.summary.missingCourseRows)errors.push(selected.summary.missingCourseRows+' 行缺少教学班或课程名称')
   if(selected?.summary.conflictingSlots)errors.push(selected.summary.conflictingSlots+' 段上课地点冲突，留空待核')
   return {roomData:result.data,courses:selected?.courses||[],summary,errors,data:[]}
 }
 return tableRows(rows,mode,custom.periods||periods)
}
export async function readRoomFiles(list,opts){
 const files=Array.from(list)
 if(!files.length||files.length>12||files.reduce((sum,f)=>sum+f.size,0)>25*1024*1024)throw Error('可同时选择 1 至 12 份同学期全校开课表，合计不超过 25 MB。')
 const slots=[],errors=[],terms=new Set(),summary={files:files.length,segmentsWithoutRoom:0,unparsedSegments:0,sourceRows:0,excludedSlots:0}
 for(const [i,file] of files.entries()){
  let result
  try{result=await readFile(file,'教室',opts)}catch(e){throw Error('第 '+(i+1)+' 份文件无法读取。'+e.message)}
  if(!result.roomData?.slots?.length)throw Error('第 '+(i+1)+' 份没有可用的排课时段。请核对校历和文件类型。')
  for(const term of result.summary.terms||[])terms.add(term)
  if(terms.size>1)throw Error('表格包含多个学期，不能合并。请在教务系统选择同一学期后重新导出。')
  if(slots.length+result.roomData.slots.length>100000)throw Error('排课超过 10 万条，请按校区筛选后导入。')
  for(const row of result.roomData.slots)slots.push(row)
  for(const k of ['segmentsWithoutRoom','unparsedSegments','sourceRows','excludedSlots'])summary[k]+=result.summary[k]||0
  errors.push(...result.errors.map(s=>(files.length>1?'第 '+(i+1)+' 份　':'')+s))
 }
 const roomData=globalThis.CampusSchedule.normalizeData({slots})
 summary.duplicateSlots=slots.length-roomData.slots.length
 summary.roomCount=roomData.rooms.length
 summary.slotCount=roomData.slots.length
 return {roomData,summary,errors,courses:[],data:[]}
}
