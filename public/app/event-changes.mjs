// An editor owns its initial version. Automatic merges never infer which of
// two competing changes a user intended, and a removed row stays removed.
import {cleanEvent,duplicateKey,eventSort,overlapping} from './domain.mjs'

const fields=[
 ['名称','title'],['日期','date','endDate'],['时间','start','end','allDay'],
 ['地点','location','place'],['备注','note'],['提前提醒','lead'],
 ['类型','kind'],['教师','teacher'],['学期','term'],['座位号','seat']
]
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
export function mergeEvent(base,ours,latest){
 const next={...latest},conflicts=[]
 const typeFields=['kind','teacher','seat','term']
 // A type switch can invalidate a seat or a teacher. Keep the full choice
 // together so resolving one field cannot silently discard the other edit.
 const grouped=base.kind!==latest.kind||base.kind!==ours.kind
 const groups=grouped?[...fields.filter(([,k])=>!typeFields.includes(k)),['类型与课程信息',...typeFields]]:fields
 for(const [label,...keys] of groups){
  const equal=(a,b)=>keys.every(k=>(a[k]??'')===(b[k]??''))
  if(equal(base,ours))continue
  if(!equal(latest,base)&&!equal(ours,latest))conflicts.push({label,keys})
  for(const k of keys)next[k]=ours[k]
 }
 return {next,conflicts}
}
export function resolveEvent(row){
 const values={...row,termCourse:false,termExam:false}
 if(!values.start)values.lead=-1
 if(values.kind!=='课程')values.teacher=''
 if(values.kind!=='考试')values.seat=''
 if(!['考试','课程'].includes(values.kind))values.term=''
 return cleanEvent(values)
}
const change=(rows,id,row)=>({values:{events:[...rows.filter(r=>r.id!==id),...(row?[row]:[])].sort(eventSort)},row})
export function planEdit(rows,base,ours,overlapCheck=''){
 const latest=rows.find(e=>e.id===base.id)
 if(!latest)return {reason:'removed'}
 const {next,conflicts}=mergeEvent(base,ours,latest)
 if(conflicts.length)return {reason:'conflict',latest,next,conflicts}
 const row=resolveEvent(next)
 const hits=overlapping(row,rows)
 const fingerprint=hits.length?JSON.stringify([row,hits]):''
 if(fingerprint&&fingerprint!==overlapCheck)return {reason:'overlap',hits,fingerprint}
 return change(rows,base.id,row)
}
export function planAction(rows,base,action){
 const current=rows.find(e=>e.id===base.id)
 if(action==='undelete'){
  if(current||rows.some(r=>duplicateKey(r)===duplicateKey(base)))return {reason:'changed'}
  return change(rows,base.id,base)
 }
 if(!same(current,base))return {reason:'changed'}
 if(action==='delete')return change(rows,current.id,null)
 if(action==='toggle')return change(rows,current.id,{...current,done:!current.done})
 throw Error('无法识别这项日程操作。')
}
