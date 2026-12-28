// Reconcile only user-confirmed school snapshots. Unknown identity, duplicate
// sections, hand edits and missing dates never authorize an automatic edit.
import {flat} from './data.mjs'
import {duplicateKey,missingTermCourses,cleanEvent,gradeKey,grade} from './domain.mjs'
const indexBy=(rows,key)=>{
 const map=new Map()
 for(const row of rows){
  const k=key(row)
  if(!map.has(k))map.set(k,[])
  map.get(k).push(row)
 }
 return map
}
const teaching=e=>JSON.stringify([e.kind,e.term,flat(e.title),flat(e.section||'')])
const protectedEntry=e=>e.source!=='教务直连'||!e.term||!e.start||!e.end||e.done||
 !(e.kind==='课程'&&e.termCourse||e.kind==='考试'&&e.termExam)
const slot=e=>JSON.stringify([e.date,e.endDate||e.date,e.start,e.end])
export function compareClasses(incoming,current){
 const result={pairs:[],missing:[],untouched:incoming}
 const term=incoming[0]?.term,type=incoming[0]?.kind
 if(!term||!incoming.length||incoming.some(e=>protectedEntry(e)||e.term!==term||e.kind!==type))return result
 const prior=current.filter(e=>e.term===term&&e.kind===type&&!protectedEntry(e))
 const oldKeys=new Set(prior.map(duplicateKey)),existing=new Set(current.map(duplicateKey)),newKeys=new Set(incoming.map(duplicateKey))
 const old=new Set(prior.filter(e=>!newKeys.has(duplicateKey(e))))
 const added=new Set(incoming.filter(e=>!oldKeys.has(duplicateKey(e))&&!existing.has(duplicateKey(e))))
 const paired=new Set()
 // First exact slot, then same day, then a single unmatched occurrence.
 // Matching is one-to-one in both directions; no nearest-date guesses.
 for(const part of [slot,e=>e.date,()=>'']){
  const key=e=>teaching(e)+':'+part(e)
  const a=indexBy(old,key),b=indexBy(added,key)
  for(const [k,list] of a){
   if(list.length!==1||b.get(k)?.length!==1)continue
   const before=list[0],arriving=b.get(k)[0]
   if(!arriving.location&&before.location||!arriving.seat&&before.seat||!arriving.teacher&&before.teacher)continue
   const changed=[]
   if(slot(before)!==slot(arriving))changed.push('时间')
   if(before.location!==arriving.location)changed.push(type==='考试'?'考场':'教室')
   if(before.seat!==arriving.seat)changed.push('座位')
   if(before.teacher!==arriving.teacher)changed.push('教师')
   if(!changed.length)continue
   const after=cleanEvent({...arriving,id:before.id,lead:before.lead,group:before.group,uid:before.uid,note:before.note||arriving.note})
   result.pairs.push({before,after,changed})
   paired.add(arriving);added.delete(arriving);old.delete(before)
  }
 }
 result.missing=missingTermCourses(incoming,current).filter(e=>old.has(e))
 result.untouched=incoming.filter(e=>!paired.has(e))
 return result
}
const fields={letter:'等级',points:'绩点',coursework:'平时',midterm:'期中',finalExam:'期末',overall:'总评',category:'类别'}
export function compareScores(incoming,current){
 const pairs=[],prior=indexBy(current,gradeKey),latest=indexBy(incoming,gradeKey)
 for(const [key,list] of latest){
  if(list.length!==1||prior.get(key)?.length!==1)continue
  const before=prior.get(key)[0],g=list[0]
  if(!g.term||g.credits!==before.credits||before.letter==='待出分'&&g.letter!=='待出分'||before.letter!=='待出分'&&g.letter==='待出分')continue
  const merged={...g,id:before.id,omit:before.omit}
  for(const k of ['coursework','midterm','finalExam','overall','category'])if(!g[k])merged[k]=before[k]
  const after=grade(merged)
  const changed=Object.keys(fields).filter(k=>after[k]!==before[k]).map(k=>fields[k])
  if(changed.length)pairs.push({before,after,changed})
 }
 return pairs
}
export function compareRoomData(old,next){
 if(!old?.slots?.length||!next?.slots?.length)return null
 const key=s=>JSON.stringify([s.date,s.start,s.end,s.campus,s.building,s.room])
 const previous=new Set(old.slots.map(key)),current=new Set(next.slots.map(key))
 let same=0
 for(const k of previous)if(current.has(k))same++
 return {same,added:current.size-same,absent:previous.size-same}
}
