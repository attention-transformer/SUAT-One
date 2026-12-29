// One current snapshot. Lists and annotations have different invalidation
// rules. Never copy a body into a second, long-lived search index.
import {db,rt} from './state.mjs'
import {analyzeNotice} from './notice.mjs'
import {matcher} from './data.mjs'
let local,imported,ordered,annotations,marks,rules
const notes=new WeakMap()
const details=new WeakMap()
export function analysisOf(m){
 if(!notes.has(m))notes.set(m,analyzeNotice(m))
 return notes.get(m)
}
export const keyOf=m=>details.get(m)?.key||globalThis.CampusImport.identity(m)
export const senderRule=(c,key)=>c.senderKey==='unknown'?'sender/'+key:c.senderKey
function classify(m,key){
 const automatic=m.imapClass&&rt.localMail.includes(m)?m.imapClass:globalThis.CampusClassify.classify(m)
 const group=db.mailRules[senderRule(automatic,key)]
 const c=group?globalThis.CampusClassify.classify(m,{[automatic.senderKey]:group}):automatic
 const type=db.mailRules['type/'+key]||c.type,subject=db.mailRules['subject/'+key]
 const disciplines=type!=='讲座'?[]:globalThis.CampusClassify.subjects.includes(subject)?[subject]:c.disciplines.length?c.disciplines:['待确认']
 const pending=[]
 if(c.senderGroup==='其他与待确认')pending.push('发件人分组')
 if(disciplines.includes('待确认'))pending.push('讲座领域')
 return {key,type,senderKey:c.senderKey,senderGroup:c.senderGroup,topics:c.topics,disciplines,needsReview:!!pending.length,pending}
}
function snapshot(){
 if(local!==rt.localMail||imported!==db.importedMail){
  local=rt.localMail;imported=db.importedMail
  ordered=annotations=marks=null
 }
 if(marks?.read!==db.read||marks?.archive!==db.archive){
  marks={read:db.read,archive:db.archive};annotations=null
 }
 if(rules!==db.mailRules){rules=db.mailRules;annotations=null}
}
export function messages(){
 snapshot()
 if(!ordered){
  // Same precedence as before. A local file wins over its server duplicate.
  const unique=new Map()
  for(const list of [local,imported])for(const m of list){
   const key=keyOf(m)
   unique.set(key,m)
   if(!details.has(m))details.set(m,{key})
  }
  ordered=[...unique.values()].sort((a,b)=>(Date.parse(b.date)||0)-(Date.parse(a.date)||0))
 }
 return ordered
}
export const specificMail=key=>messages().find(m=>keyOf(m)===key)
function flags(){
 const read=new Set(db.read),archive=new Set(db.archive)
 return key=>(archive.has(key)?2:0)|(read.has('mail:'+key)?1:0)
}
// On unrelated screens avoid classifying or sorting the whole mailbox.
export function hasUnread(){
 snapshot()
 if(marks.any===undefined){
  if(!local.length&&!imported.length)return marks.any=false
  const state=flags(),unread=m=>state(keyOf(m))===0
  marks.any=local.some(unread)||imported.some(unread)
 }
 return marks.any
}
export function mailbox(){
 const all=messages()
 if(annotations)return annotations
 const state=flags(),types=new Set(),topics=new Set()
 let review=0,total=0
 for(const m of all){
  let i=details.get(m)
  if(i.rules!==rules){
   i=classify(m,i.key);i.rules=rules
   details.set(m,i)
  }
  i.state=state(i.key)
  if(!i.state)total++
  if(i.state<2&&i.needsReview)review++
  types.add(i.type)
  for(const t of i.topics)topics.add(t)
 }
 marks.any=total>0
 const choices=[['全部','所有类型'],...types]
 for(const t of globalThis.CampusClassify.topics)if(topics.has(t)&&!types.has(t))choices.push(['topic/'+t,'主题 · '+t])
 return annotations={all,review,total,choices}
}
export function mailInfo(m){mailbox();return details.get(m)}
export function selectMail(box,filter,type,q,limit){
 const rows=[],topic=type.startsWith('topic/')?type.slice(6):'',match=q&&matcher(q)
 const favs=filter==='收藏'?new Set(db.favs):null
 let count=0
 for(const m of box.all){
  const i=details.get(m)
  if((i.state>=2)!==(filter==='已归档'))continue
  if(filter==='待确认'&&!i.needsReview||filter==='未读'&&i.state)continue
  if(type!=='全部'&&(topic?!i.topics.includes(topic):i.type!==type))continue
  if(favs&&!favs.has('mail:'+i.key))continue
  if(filter==='有截止时间'&&!analysisOf(m).deadline||filter==='有活动'&&!analysisOf(m).event)continue
  if(match&&!match(m.subject,m.senderName,m.senderEmail,m.body,i.type,i.senderGroup,i.disciplines,i.topics))continue
  if(++count<=limit)rows.push(m)
 }
 return {rows,count}
}
