import {defaults} from './state.mjs'
import {validTime,validDate,grade,regression,cleanEvent,offset,previewImport,planGrades,eventSort} from './domain.mjs'
import {checklist,periods,spotById,busLines} from './data.mjs'
import {cleanFollows} from './news-focus.mjs'
import {cleanPost} from './post.mjs'
const magic=new TextEncoder().encode('SUAT-ONE-LOCKED-1\n')
export const maxBackup=128*1024*1024
const label='suat-one/1'
const mailFields=['importedMail','mailRules','archive']
const structural=['events','grades','bills','board','ratings','bus','tracks','applications','experiments','customLinks','savedPapers','savedNews','checklist','lastMap','lastFrom','alertedNews','notified']
const mailKey=s=>s.startsWith('mail:')
const plain=obj=>!!obj&&typeof obj==='object'&&!Array.isArray(obj)
function ensure(ok,label='内容'){if(!ok)throw new Error('备份中的'+label+'不符合要求，未更改当前数据。')}
const collection=(items,n=100000)=>{ensure(Array.isArray(items)&&items.length<=n,'记录数量');return items}
const str=(v,len=5000,required=false)=>{ensure(typeof v==='string'&&v.length<=len&&(!required||v.trim()),'文字');return v}
function strings(arr,n=20000,max=1200){return collection(arr,n).map(s=>str(s,max))}
function number(v,min,max){ensure(Number.isFinite(v)&&v>=min&&v<=max,'数字');return v}
function date(v,optional=false){ensure(optional&&v===''||validDate(v),'日期');return v}
const ident=v=>{ensure(typeof v==='string'&&/^[\w.-]{1,96}$/.test(v)&&!Object.hasOwn(Object.prototype,v),'记录编号');return v}
function record(arr,clean,n=100000){
 const used=new Set()
 return collection(arr,n).map(r=>{
   ensure(plain(r)&&!used.has(ident(r.id)),'重复或缺失的编号');used.add(r.id)
   return {...clean(r),id:r.id}
 })
}
function website(v,optional=false){
 if(optional&&!v)return ''
 let u
 try{u=new URL(str(v,2200,true))}catch{}
 ensure(u&&/^https?:$/.test(u.protocol)&&!u.username&&!u.password,'网页地址')
 return u.href
}
const knownShortcuts='import bus rooms sports library print pickup grades exams timetable calendar map power fix lunch mail professors fresh room ledger club board papers free tools collection'.split(' ')
const colors=['light','dark']
function sanitizeProfile(p,previous){
 ensure(plain(p)&&colors.includes(p.theme),'个人偏好')
 const term=offset(date(p.lastDate),date(p.weekOne))
 ensure(term>=0&&term<=550,'学期范围')
 ensure(p.periods?.length===periods.length&&p.periods.every((pair,i)=>Array.isArray(pair)&&pair.length===2&&pair.every(validTime)&&pair[0]<pair[1]&&(!i||pair[0]>=p.periods[i-1][1])),'节次')
 const shortcuts=[...new Set(strings(p.shortcuts,8,36))];ensure(shortcuts.length>=4&&shortcuts.every(k=>knownShortcuts.includes(k)),'首页快捷方式')
 return {name:str(p.name,50),school:str(p.school,120),year:str(p.year,16),college:str(p.college,60),theme:p.theme,compact:p.compact===true,goal:number(p.goal,0,500),appearance:str(p.appearance,55),weekOne:p.weekOne,lastDate:p.lastDate,periods:p.periods,exclusions:collection(p.exclusions,1000).map(d=>date(d)),shortcuts,interests:strings(p.interests,32,500),followed:cleanFollows(p.followed),budget:number(p.budget??0,0,1e7),
  busStop:busLines[0].stops.includes(p.busStop)?p.busStop:'',busLine:['A','B'].includes(p.busLine)?p.busLine:'',weather:previous.weather,notify:previous.notify,newsAlert:previous.newsAlert,waitingApproval:previous.waitingApproval===true}
}
const makeSet=list=>[...new Set(list)]
export function snapshot(db,{mail=false,rooms=false}={}){
 const data={profile:db.profile}
 for(const key of structural)data[key]=db[key]
 for(const key of ['favs','read'])data[key]=db[key].filter(k=>mail||!mailKey(k))
 if(mail)for(const key of mailFields)data[key]=db[key]
 if(rooms&&db.rooms){data.rooms=db.rooms;data.roomsInfo=db.roomsInfo}
 return {format:label,at:Date.now(),data}
}
export function academicCopy(db){
 const events=db.events.filter(e=>['课程','考试'].includes(e.kind))
 return {format:'suat-study/1',at:Date.now(),data:{events,grades:db.grades}}
}
export function planAcademicCopy(doc,current){
 ensure(plain(doc)&&doc.format==='suat-study/1'&&Number.isFinite(doc.at)&&plain(doc.data),'学业文件版本')
 const incoming=record(doc.data.events,e=>{
   const item=cleanEvent(e)
   ensure(['课程','考试'].includes(item.kind),'学业日程')
   return item
 },16000)
 const grades=record(doc.data.grades,grade,4000)
 const oldEvents=new Set(current.events.map(e=>e.id)),oldGrades=new Map(current.grades.map(g=>[g.id,g]))
 const events=previewImport(incoming.filter(e=>!oldEvents.has(e.id)),current.events)
 const scores=planGrades(grades.filter(g=>{
  const old=oldGrades.get(g.id)
  return !old||old.title===g.title&&old.term===g.term
 }),current.grades)
 const updated=new Map(scores.updates.map(g=>[g.id,g]))
 return {events:events.fresh,grades:scores.fresh,updates:scores.updates,conflicts:events.conflicts,
   skipped:incoming.length+grades.length-events.fresh.length-scores.fresh.length-scores.updates.length,
   next:{events:[...current.events,...events.fresh].sort(eventSort),grades:[...current.grades.map(g=>updated.get(g.id)||g),...scores.fresh]}}
}
// Both directions use the same reader. Validate in small batches, but never
// write a partial result. Older v1 files can exceed 30k mail / 20k flags.
const batch=384,maxMail=Math.floor(maxBackup/96)
function* mailRows(items,checkOnly=false){
 const rows=collection(items,maxMail),out=[]
 for(let i=0;i<rows.length;i++){
  let row
  try{row=globalThis.CampusImport.normalizeJson(rows[i])}
  catch{throw Error('第 '+(i+1)+' 封邮件格式不完整。请保留原文件，当前数据未更改。')}
  if(!checkOnly)out.push(row)
  if((i+1)%batch===0)yield {done:i+1,total:rows.length}
 }
 return out
}
async function processBatches(steps,progress){
 let last=performance.now(),item
 while(!(item=steps.next()).done){
  if(progress?.(item.value)===false)throw Error('检查已取消。')
  if(performance.now()-last<6)continue
  if(globalThis.scheduler?.yield)await globalThis.scheduler.yield()
  else await new Promise(ok=>setTimeout(ok,0))
  last=performance.now()
 }
 return item.value
}
export function inspectMail(incoming,previous=0,progress){
 ensure(previous+incoming.length<=maxMail,'邮件数量')
 return processBatches(mailRows(incoming,true),progress)
}
export function restore(doc,current=defaults()){
 const steps=restoreSteps(doc,current)
 let item
 do{item=steps.next()}while(!item.done)
 return item.value
}
export const prepareRestore=(doc,current,progress)=>processBatches(restoreSteps(doc,current),progress)
function* restoreSteps(doc,current,checkOnly=false){
 ensure(plain(doc)&&doc.format===label&&Number.isFinite(doc.at)&&plain(doc.data),'文件版本')
 const d=doc.data,base=defaults(),out={}
 const mail=Object.hasOwn(d,'importedMail')
 out.profile=sanitizeProfile(d.profile,current.profile)
 out.events=record(d.events,r=>{const e=cleanEvent(r);ensure(e.place==='-'||!e.place||Object.hasOwn(spotById,e.place),'地点');return e})
 out.grades=record(d.grades,grade)
 out.board=record(d.board,r=>({...cleanPost(r),own:r.own===true,done:r.done===true,hidden:r.hidden===true,at:number(r.at,0,1e14)}))
 out.bills=record(d.bills,r=>({date:date(r.date),amount:number(r.amount,.01,1e7),type:str(r.type,36,true),note:str(r.note,220),income:r.income===true}))
 out.ratings=record(d.ratings,r=>({place:str(r.place,100,true),score:number(r.score,1,5),date:date(r.date),note:str(r.note,400)}))
 out.bus=record(d.bus,r=>{
  ensure(['A','B'].includes(r.line)&&r.times?.length&&Array.isArray(r.times)&&r.times.every(validTime),'巴士时刻')
  return {line:r.line,date:date(r.date),times:makeSet(r.times).sort(),note:str(r.note||'',220)}
 })
 out.tracks=record(d.tracks,r=>({title:str(r.title,200,true),date:date(r.date||'',true),note:str(r.note||''),done:r.done===true}))
 out.applications=record(d.applications,t=>({title:str(t.title,280,true),type:str(t.type,60),stage:str(t.stage,30),date:date(t.date,true),url:website(t.url,true),note:str(t.note),at:number(t.at,0,1e14)}))
 out.experiments=record(d.experiments,r=>{
   const data=collection(r.data,1000)
   ensure(data.every(e=>Array.isArray(e)&&e.length===2&&e.every(Number.isFinite)),'实验数据')
   return {title:str(r.title,220),x:str(r.x,120),y:str(r.y,120),xy:str(r.xy,140000),data,s:regression(data)}
 })
 out.customLinks=record(d.customLinks,r=>({title:str(r.title,90,true),url:website(r.url)}))
 out.savedPapers=record(d.savedPapers||[],r=>({title:str(r.title,500),venue:str(r.venue,400),authors:str(r.authors,500),url:website(r.url),doi:str(r.doi||'',500),date:str(r.date,80),access:r.access===true}))
 out.savedNews=record(d.savedNews||[],r=>({title:str(r.title,800,true),url:website(r.url),date:date(r.date||'',true),source:str(r.source,100),sourceName:str(r.sourceName,280),group:str(r.group,100),event:date(r.event||'',true),time:str(r.time||'',12),end:str(r.end||'',12),location:str(r.location||'',320),weekly:r.weekly===true,originals:collection(r.originals||[],200).map(u=>website(u))}))
 out.checklist=makeSet(collection(d.checklist,checklist.length).map(n=>{ensure(Number.isInteger(n)&&n>=0&&n<checklist.length,'新生清单');return n}))
 for(const key of ['lastMap','lastFrom'])out[key]=typeof d[key]==='string'&&Object.hasOwn(spotById,d[key])?d[key]:base[key]
 for(const key of ['favs','read'])out[key]=makeSet(mail?strings(d[key],maxMail):[...strings(d[key],maxMail).filter(k=>!mailKey(k)),...current[key].filter(mailKey)])
 for(const key of ['alertedNews','notified'])out[key]=strings(d[key]||[])
 if(mail){
  out.archive=strings(d.archive,maxMail)
  ensure(plain(d.mailRules),'邮箱规则')
  out.mailRules=Object.fromEntries(Object.entries(d.mailRules).map(([k,v])=>[str(k,1300),str(v,180)]))
  out.importedMail=yield* mailRows(d.importedMail,checkOnly)
 }
 if(d.rooms){
  const r=globalThis.CampusSchedule.normalizeData(d.rooms)
  ensure(r.slots.length>0,'教室快照')
  const dates=r.slots.map(s=>s.date).sort()
  out.rooms=r;out.roomsInfo={imported:date(d.roomsInfo.imported),files:number(d.roomsInfo.files??1,1,12),first:dates[0],last:dates.at(-1),source:d.roomsInfo.source==='education'?'education':'file',exactCalendar:d.roomsInfo.source==='education'&&d.roomsInfo.exactCalendar===true,missingDates:number(d.roomsInfo.missingDates??0,0,1000000),missing:number(d.roomsInfo.missing??0,0,1000000)}
 }
 return out
}
export const isLocked=bytes=>magic.every((b,i)=>bytes[i]===b)
async function backupKey(password,salt){
 if(!globalThis.crypto?.subtle)throw new Error('此浏览器没有可用的本机加密服务。请用新版浏览器打开。')
 const seed=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},seed,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
function safeProperty(k,v){
 if(['__proto__','constructor','prototype'].includes(k))throw Error('文件含有无法导入的字段，请保留原文件。')
 return v
}
export async function encodeBackup(doc,password='',progress){
 const study=doc.format==='suat-study/1'
 if(study)planAcademicCopy(doc,defaults())
 else await processBatches(restoreSteps(doc,defaults(),true),progress)
 // No file leaves this page if any record cannot be read back.
 const bytes=new TextEncoder().encode(JSON.stringify(doc,safeProperty))
 if(bytes.length>maxBackup-128)throw new Error('未导出。单份备份上限 128 MB，请保留原始邮件与排课文件，取消勾选对应内容后重试。')
 if(!password){
   if(doc.format==='suat-study/1')throw new Error('学业文件需要设置备份密码。')
   if(doc.data?.importedMail)throw new Error('导入的邮件需要设置备份密码。')
   return bytes
 }
 if(password.length<10)throw new Error('备份密码请至少填写 10 个字符。')
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12))
 const key=await backupKey(password,salt)
 const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:magic},key,bytes)
 const out=new Uint8Array(magic.length+28+ciphertext.byteLength)
 out.set(magic);out.set(salt,magic.length);out.set(iv,magic.length+16);out.set(new Uint8Array(ciphertext),magic.length+28)
 return out
}
export async function decodeBackup(bytes,password=''){
 if(!bytes.length||bytes.length>maxBackup)throw new Error('仅支持 128 MB 以内的深理日常备份。')
 if(isLocked(bytes)){
   if(!password)throw new Error('此文件需要备份时设置的密码。')
   const start=magic.length,key=await backupKey(password,bytes.slice(start,start+16))
   try{
    const value=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(start+16,start+28),additionalData:magic},key,bytes.subarray(start+28))
    bytes=new Uint8Array(value)
   }catch{throw new Error('密码不正确或文件已损坏。')}
 }
 try{
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes),safeProperty)
 }catch{throw new Error('无法识别此备份，请确认文件来自深理日常。')}
}

