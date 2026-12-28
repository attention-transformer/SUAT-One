import {dayIndex,hhmm,min,validDate,validTime,plus,today,timeNow,offset,pad} from './domain.mjs'
import {periods,flat} from './data.mjs'
import directory from '../data/room-list.json' with {type:'json'}

export const roomDirectory={rooms:directory.rooms,slots:[],info:{source:'directory',imported:directory.date}}
export const unique=items=>Array.from(new Set(items))
const key=r=>JSON.stringify([r.campus,r.building,r.room])
const buildingKey=r=>JSON.stringify([r.campus,r.building])
export const placeName=r=>r.building==='其他教学场地'?r.room:r.building+'-'+r.room
const nameKey=t=>flat(t).replace(/号楼|座|栋|教室|[–‐−]/g,'')
const special=r=>r.building==='其他教学场地'||/机房|实验|专用|报告|会议|研讨|工作室|馆|厅|排练|实训|琴房|楼[A-Z]$/.test(r.room)
// A personal timetable can rule a room out. It can never establish building-wide coverage.
export function withPersonal(data,events){
 if(data.info?.source==='history'||!events?.length)return data
 const canon=v=>nameKey(String(v).normalize('NFKC').replace(/[\s.。\-\u2010-\u2015]/g,'').replace(/\([^)]*\)$/,''))
 const campus=v=>canon(v).replace(/^(?:光明主校区|光明校区)$/,'主校区')
 const known=new Map()
 for(const room of data.rooms){
   if(room.building==='其他教学场地')continue
   const tag=canon(room.building+room.room)
   if(!known.has(tag))known.set(tag,[])
   known.get(tag).push(room)
 }
 const personal=[]
 for(const e of events){
   if(e.done||!['课程','考试'].includes(e.kind)||!e.location||!validTime(e.start)||!validTime(e.end)||!validDate(e.date)||e.end<=e.start||e.endDate&&e.endDate!==e.date)continue
   const text=e.location.normalize('NFKC').trim().replace(/^[【\[]([^】\]]+校区)[】\]]/,'$1 ')
   const site=text.match(/^([\p{L}\p{N}]{1,20}?校区)\s*/u)?.[1]||''
   const tag=canon(text.slice(site.length).replace(/教室$/,''))
   const matches=(known.get(tag)||[]).filter(r=>!site||campus(r.campus)===campus(site))
   if(matches.length!==1)continue
   personal.push({...matches[0],date:e.date,from:e.start,until:e.end,personal:e.kind})
 }
 return personal.length?{...data,personal}:data
}
const band={'上午':[1,4],'下午':[5,8],'晚上':[9,12],'今晚':[9,12],'早上':[1,4],'傍晚':[9,12]}
export function roomSearch(text,rooms=directory.rooms,day=today(),now=timeNow()){
 const q=String(text).normalize('NFKC').trim()
 const place=q.match(/(?:天枢|天璇|天玑|天权|玉衡|开阳|摇光|瑶光)(?:\d{1,2}(?:号楼)?(?:[A-Za-z](?:座|栋)?)?|楼)(?:\s*[-–—]?\s*(?:[A-Za-z]?\d{2,5}(?![\d:])|机房\d{1,2}))?/u)?.[0]||''
 if(!/(?:空教室|教室.{0,9}(?:空闲|有课|可用|排课|自习)|查教室|空闲教室|找教室|哪里.{0,5}自习)/.test(q)&&!(place&&(/课|教室|自习|空/.test(q)||/[-–—]\s*[\dA-Z]|楼\d\d|机房\d/i.test(place))))return null
 const date=q.match(/\d{4}-\d{2}-\d{2}/)?.[0]
 const out={date:validDate(date)?date:plus(day,/后天/.test(q)?2:/明天|明日|明早|明晚/.test(q)?1:0),query:place.trim(),start:1,end:2}
 const block=rooms.find(r=>nameKey(r.building)===nameKey(place))?.building
 if(block){out.block=block;out.query=''}
 const t=[...q.matchAll(/(?:^|[^\d])([01]?\d|2[0-3]):([0-5]\d)/g)].map(m=>pad(m[1])+':'+m[2])
 const part=q.match(/上午|下午|晚上|今晚|早上|傍晚/)?.[0]
 const numbers=q.match(/第?\s*(1[0-2]|[1-9])(?:\s*[-~–—至到]\s*(1[0-2]|[1-9]))?\s*节/)
 if(t[0]||/现在|当前|接下来/.test(q)){
  out.from=t[0]||now
  const duration=+(q.match(/(\d{1,3})\s*分钟/)?.[1]||0)||60*+(q.match(/(\d(?:\.\d)?)个?小时/)?.[1]||1)
  out.until=t[1]||hhmm(Math.min(1439,min(out.from)+duration))
  out.mode='clock'
 }else if(numbers){out.start=+numbers[1];out.end=+(numbers[2]||numbers[1])}
 else if(part){[out.start,out.end]=band[part]}
 return out
}
export function normalizeQuery(input,rooms,grid=periods){
 const q={...input}
 const campus=unique(rooms.map(r=>r.campus))
 q.campus=campus.includes(q.campus)?q.campus:campus[0]||''
 const buildings=unique(rooms.filter(r=>r.campus===q.campus).map(r=>r.building))
 if(!buildings.includes(q.block))q.block=''
 if(!validDate(q.date))throw Error('请检查查询日期。')
 q.start=+(q.start||1);q.end=+(q.end||2)
 if(q.mode!=='clock')q.mode='period'
 if(q.mode==='period'){
  if(!Number.isInteger(q.start)||!Number.isInteger(q.end)||q.end<q.start||q.start<1||q.end>grid.length)throw Error('请选择先后顺序正确的起止节次。')
  q.from=grid[q.start-1][0];q.until=grid[q.end-1][1]
 }
 if(!validTime(q.from)||!validTime(q.until)||q.from>=q.until)throw Error('结束时间要晚于开始时间，并在同一天内。')
 q.query=String(q.query||'').slice(0,50)
 q.kind=['clear','all','regular'].includes(q.kind)?q.kind:'all'
 return {q,campus,buildings}
}
const ranking={gap:0,occupied:1,partial:2,unknown:3,directory:4}
export function matchRooms(data,input,grid=periods,exclusions=[],day=today()){
 const {rooms,slots=[],info={}}=data
 const {q,campus,buildings}=normalizeQuery(input,rooms,grid)
 const start=min(q.from),end=min(q.until),match=nameKey(q.query)
 const byRoom=new Map(),counts=new Map(),date=q.date
 let dayCount=0
 for(const s of slots){
  if(s.campus!==q.campus||q.block&&s.building!==q.block||date!==s.date)continue
  const k=key(s),b=buildingKey(s)
  if(!byRoom.has(k))byRoom.set(k,[])
  byRoom.get(k).push({from:grid[s.start-1][0],until:grid[s.end-1][1],start:s.start,end:s.end})
  counts.set(b,1+(counts.get(b)||0));dayCount++
 }
 let personalCount=0
 for(const s of data.personal||[]){
  if(s.campus!==q.campus||q.block&&s.building!==q.block||date!==s.date)continue
  const k=key(s)
  if(!byRoom.has(k))byRoom.set(k,[])
  const entries=byRoom.get(k),same=entries.find(o=>o.from===s.from&&o.until===s.until)
  if(same)same.personal=s.personal
  else entries.push({from:s.from,until:s.until,personal:s.personal})
  personalCount++
 }
 const historical=info.source==='history'
 const stale=!validDate(info.imported)||offset(day,info.imported)>7||info.imported>day
 const beyond=!info.first||!info.last||info.first>date||info.last<date
 const off=exclusions.includes(date),weekend=dayIndex(date)>=5
 const caution=stale||historical||off||weekend||info.missing>0||info.source==='education'
 const rows=[]
 for(const r of rooms){
  if(r.campus!==q.campus||q.block&&q.block!==r.building||match&&!nameKey(r.building+r.room).includes(match))continue
  const other=special(r)
  if(other&&q.kind!=='all')continue
  const all=(byRoom.get(key(r))||[]).sort((a,b)=>a.from.localeCompare(b.from))
  const clashes=all.filter(s=>min(s.from)<end&&min(s.until)>start)
  const next=all.find(s=>min(s.from)>=end)
  const gap=next?min(next.from)-start:null
  const sameDay=counts.get(buildingKey(r))||0
  let state='gap',label='未见排课'
  if(clashes.length){state='occupied';label=clashes.some(s=>s.personal==='考试')?'有考试':clashes.some(s=>s.personal)?'个人有课':'有排课'}
  else if(!slots.length){state='directory';label='仅有地点'}
  else if(beyond||off||!sameDay){state='unknown';label=beyond?'超出范围':off?'停课日':'楼内无记录'}
  else if(other||caution){state='partial';label='未见排课'}
  if(q.kind==='clear'&&(state==='occupied'||state==='unknown'||state==='directory'))continue
  rows.push({...r,other,all,clashes,next,gap,sameDay,label,state})
 }
 // 优先同楼当天有记录、无已知冲突的普通房间。未知的下一课不推算成全天可用。
 const rank=r=>r.other?6:r.state==='partial'?0:ranking[r.state]
 rows.sort((a,b)=>rank(a)-rank(b)||(a.state==='occupied'?0:(b.gap??-1)-(a.gap??-1))||placeName(a).localeCompare(placeName(b),'zh-CN',{numeric:true}))
 return {q,campus,buildings,date,rows,dayCount,personalCount,beyond,weekend,off,stale,historical,info,caution}
}

// A study window is a gap in the observed timetable. It carries no occupancy
// claim. Old snapshots, missing dates and personal-only records cannot qualify.
export function studyWindows(result,{duration=60,buffer=5,events=[],includeBuilding=false,day=today(),now=timeNow()}={}){
 const {q,rows,info}=result
 const span=Number(duration),turn=Number(buffer)
 if(![30,45,60,90,120,150,180].includes(span)||![0,5,10,15].includes(turn))throw Error('请选择有效的自习时长与预留时间。')
 const from=Math.max(min(q.from),q.date===day?min(now):0),until=min(q.until)
 const unavailable=reason=>({reason,slots:[],span,turn,rooms:0,from:hhmm(from),until:q.until})
 if(result.historical||info.source==='history'||q.date<day)return unavailable('往期记录只供回顾，请选择今天或以后的日期。')
 if(info.source==='directory'||!info.first||!info.last||result.beyond)return unavailable('所选日期没有全校排课资料。请先导入覆盖该日期的开课表。')
 if(result.stale)return unavailable('排课已超过 7 天或导入日期无法核实。请更新后再找自习时段。')
 if(result.off)return unavailable('这天在停课清单中，需另行核实开放和临时安排。')
 if(!result.dayCount)return unavailable('所选范围当天没有教学楼排课记录。')
 if(until-from<span)return unavailable('查询范围内的剩余时间不足，请调整起止时间或缩短自习时长。')
 const own=[]
 for(const event of events){
  if(event.done||!['课程','考试'].includes(event.kind)||event.date>q.date||(event.endDate||event.date)<q.date)continue
  const start=event.date===q.date&&validTime(event.start)?min(event.start):0
  const end=(event.endDate||event.date)===q.date&&validTime(event.end)?min(event.end):1440
  if(end>start)own.push([start-turn,end+turn])
 }
 const slots=[]
 let rooms=0
 for(const r of rows){
  if(r.other||!r.sameDay)continue
  const seen=r.all.filter(entry=>entry.start)
  if(!seen.length&&!includeBuilding)continue
  rooms++
  const times=[...own,...r.all.map(s=>[min(s.from)-turn,min(s.until)+turn])].sort((a,b)=>a[0]-b[0])
  let cursor=from
  for(const [start,end] of times){
   if(start>=cursor+span)break
   cursor=Math.max(cursor,end)
  }
  if(cursor+span>until)continue
  const prior=seen.filter(s=>min(s.until)<=cursor).sort((a,b)=>b.until.localeCompare(a.until))[0]
  const following=seen.find(s=>min(s.from)>=cursor+span)
  const level=prior&&following?0:seen.length?1:2
  slots.push({room:r,level,from:hhmm(cursor),until:hhmm(cursor+span),prior:prior?.until,following:following?.from})
 }
 slots.sort((a,b)=>a.level-b.level||a.from.localeCompare(b.from)||placeName(a.room).localeCompare(placeName(b.room),'zh-CN',{numeric:true}))
 return {slots,rooms,turn,span,from:hhmm(from),until:q.until,reason:slots.length?'':!rooms?'没有匹配且当天有排课记录的普通房号。':'没有满足时长、个人课表和前后预留时间的时段。'}
}
