// Shared by the desktop, installed mobile site and the Flutter client.
import {checklist} from './data.mjs'
import {cleanEvent,grade,eventSort} from './domain.mjs'
const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true})
const limit=8*1024*1024,keys=['events','grades','favs','checklist']
const plain=x=>x&&typeof x==='object'&&!Array.isArray(x)
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const ensure=(ok,msg='同步内容不完整，本机记录未改动。')=>{if(!ok)throw Error(msg)}
const unique=xs=>[...new Set(xs)]
function encode(bytes){
 let s=''
 for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192))
 return btoa(s).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
}
function decode(s){
 ensure(typeof s==='string'&&s.length<=Math.ceil(limit*4/3)&&/^[\w-]+$/.test(s)&&s.length%4!==1)
 const bytes=Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
 ensure(encode(bytes)===s)
 return bytes
}
const nonce=n=>encode(crypto.getRandomValues(new Uint8Array(n)))
export function syncOrigin(raw){
 const reason='填写服务的 HTTPS 根地址。本机测试可填 http://127.0.0.1 和端口。'
 try{
  ensure(typeof raw==='string'&&raw.length<=300)
  const u=new URL(raw.trim())
  ensure((u.protocol==='https:'||u.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(u.hostname))&&!u.username&&!u.password&&!u.search&&!u.hash&&u.pathname==='/')
  return u.origin
 }catch{throw Error(reason)}
}
export function createLink(origin){return {origin:syncOrigin(origin),id:nonce(16),auth:nonce(32),key:nonce(32)}}
export const pairingCode=info=>'SUATSYNC2.'+encode(encoder.encode(JSON.stringify([info.origin,info.id,info.auth,info.key])))
export function parsePairing(raw){
 try{
  const s=String(raw).trim()
  ensure(s.length<1800&&s.startsWith('SUATSYNC2.'))
  const data=JSON.parse(decoder.decode(decode(s.slice(10))))
  ensure(Array.isArray(data)&&data.length===4)
  const [url,id,auth,key]=data
  ensure(decode(id).length===16&&decode(auth).length===32&&decode(key).length===32&&auth!==key)
  return {origin:syncOrigin(url),id,auth,key}
 }catch{throw Error('无法识别此同步码，请使用建立同步空间时生成的完整代码。')}
}
const metadata=(info,revision)=>encoder.encode('suat-sync/2/'+info.id+'/'+revision)
const cryptoKey=async info=>{
 ensure(globalThis.crypto?.subtle,'此页面无法使用系统加密，请在 HTTPS 页面或本机应用中操作。')
 return crypto.subtle.importKey('raw',decode(info.key),'AES-GCM',false,['encrypt','decrypt'])
}
export async function seal(info,revision,data){
 ensure(Number.isSafeInteger(revision)&&revision>0)
 const plain=encoder.encode(JSON.stringify({format:'suat-sync/2',data:portable(data)}))
 ensure(plain.length<=limit-29,'同步数据超过 8 MB，请先备份并整理旧记录。')
 const iv=crypto.getRandomValues(new Uint8Array(12)),key=await cryptoKey(info)
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:metadata(info,revision)},key,plain)
 const bytes=new Uint8Array(13+encrypted.byteLength)
 bytes[0]=1;bytes.set(iv,1);bytes.set(new Uint8Array(encrypted),13)
 return encode(bytes)
}
export async function unseal(info,revision,payload){
 try{
  ensure(Number.isSafeInteger(revision)&&revision>0)
  const bytes=decode(payload)
  ensure(bytes.length>40&&bytes.length<=limit&&bytes[0]===1)
  const key=await cryptoKey(info)
  const result=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.subarray(1,13),additionalData:metadata(info,revision)},key,bytes.subarray(13))
  const doc=JSON.parse(decoder.decode(result))
  ensure(doc.format==='suat-sync/2')
  return portable(doc.data)
 }catch{throw Error('同步码与这份记录不符，或内容损坏。没有写入本机。')}
}
const goodId=x=>typeof x==='string'&&/^[\w.-]{1,96}$/.test(x)&&!Object.hasOwn(Object.prototype,x)&&x!=='prototype'
function collection(list,parse,n){
 ensure(Array.isArray(list)&&list.length<=n)
 const seen=new Set()
 return list.map(v=>{
   ensure(plain(v)&&goodId(v.id)&&!seen.has(v.id))
   seen.add(v.id)
   const row=parse(v)
   if(row.url&&!/^https?:\/\//i.test(row.url))row.url=''
   return row
 })
}
function strings(list){
 ensure(Array.isArray(list)&&list.length<=20000&&list.every(x=>typeof x==='string'&&x.length>0&&x.length<=1200))
 return unique(list).filter(x=>!/^mail:/i.test(x)).sort()
}
export function portable(db){
 ensure(plain(db)&&Array.isArray(db.checklist)&&db.checklist.length<=checklist.length&&db.checklist.every(n=>Number.isInteger(n)&&n>=0&&n<checklist.length))
 return {events:collection(db.events,cleanEvent,32000).sort((a,b)=>eventSort(a,b)||a.id.localeCompare(b.id)),
   grades:collection(db.grades,grade,6000).sort((a,b)=>a.id.localeCompare(b.id)),
   favs:strings(db.favs),checklist:unique(db.checklist).sort((a,b)=>a-b)}
}
export const emptySync=()=>({events:[],grades:[],favs:[],checklist:[]})
export const syncKeys=keys
export function applySync(changes,local){
 const data=portable(changes)
 return {...data,favs:unique([...local.favs.filter(s=>/^mail:/i.test(s)),...data.favs])}
}
// Base is the last *acknowledged* shared snapshot. Deletion vs edit is a
// conflict, not a resurrection. An unavailable device never wins by timestamp.
export function reconcile(base,left,right,decisions={}){
 const result=emptySync(),conflicts=[]
 for(const key of keys){
  const simple=key==='favs'||key==='checklist'
  const [before,local,remote]=[base,left,right].map(doc=>new Map(doc[key].map(x=>[simple?x:x.id,x])))
  for(const id of unique([...before.keys(),...local.keys(),...remote.keys()])){
   const l=local.get(id),r=remote.get(id),b=before.get(id),name=key+'/'+id
   let chosen
   if(eq(l,r)||eq(r,b))chosen=l
   else if(eq(l,b))chosen=r
   else if(decisions[name]==='local')chosen=l
   else if(decisions[name]==='remote')chosen=r
   else{
    conflicts.push({name,key,id,local:l,remote:r,base:b})
    chosen=l
   }
   if(chosen!==undefined)result[key].push(chosen)
  }
 }
 const normalized=portable(result)
 return {merged:normalized,conflicts,localChanged:!eq(normalized,left),remoteChanged:!eq(normalized,right)}
}
async function transfer(url,params){
 if(typeof window==='undefined'||window.SUAT_PWA||location.protocol!=='http:'||location.hostname!=='127.0.0.1')return fetch(url,params)
 const worker=new Worker('./lib/hub-client.js')
 const signal=params.signal
 let abort
 try{
  return await new Promise((resolve,reject)=>{
   abort=()=>reject(new TypeError('网络请求未完成'))
   signal?.addEventListener('abort',abort,{once:true})
   worker.onerror=abort
   worker.onmessage=({data:d})=>{
    if(!d||d.failed)return abort()
    try{resolve(new Response([204,304].includes(d.status)?null:d.bytes,{status:d.status,headers:d.tag?{ETag:d.tag}:{}}))}catch{abort()}
   }
   worker.postMessage({url,method:params.method,headers:params.headers,body:params.body})
  })
 }finally{signal?.removeEventListener('abort',abort);worker.terminate()}
}
export async function request(origin,op,data,token,options={}){
 const {signal,tag,send=transfer}=options
 const url=syncOrigin(origin)+'/v2/'+op
 const headers={}
 if(token)headers.Authorization='Bearer '+token
 if(tag)headers['If-None-Match']=tag
 if(data)headers['Content-Type']='application/json'
 const response=await send(url,{headers,method:data?'POST':'GET',body:data?JSON.stringify(data):undefined,redirect:'error',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:signal||AbortSignal.timeout(32000)})
 if(response.status===304)return {unchanged:true}
 if(!response.ok){
   const messages={403:op==='create'?'邀请码已过期、已使用，或此来源未获许可。':'访问未获许可，可能是同步空间已删除。',404:'该服务没有启用此功能。',409:op==='create'?'服务容量已满或编号重复。':'另一台设备刚刚写入，请先合并。',413:'同步包超过大小上限。',429:'请求较多，请稍后再试。'}
   throw Object.assign(Error(messages[response.status]||'服务暂不可用，已保留本机数据。'),{status:response.status})
 }
 const cap=op==='read'?Math.ceil(limit*4/3)+1024:op==='campus'?12000000:32000
 ensure(Number(response.headers.get('Content-Length')||0)<=cap)
 const reader=response.body?.getReader()
 let text=''
 if(reader){
  const utf=new TextDecoder();let total=0
  while(true){
   const {done,value}=await reader.read();if(done)break
   total+=value.byteLength
   if(total>cap){await reader.cancel();throw Error('服务返回的记录过大。')}
   text+=utf.decode(value,{stream:true})
  }
  text+=utf.decode()
 }else text=await response.text()
 const doc=JSON.parse(text)
 ensure(plain(doc))
 if(op==='campus')doc.tag=response.headers.get('ETag')||''
 return doc
}
export async function newVault(raw,ticket,db,options){
 ensure(/^[\w-]{43}$/.test(ticket),'请填写服务管理员生成的一次性邀请码。')
 const info=createLink(raw),base=portable(db),payload=await seal(info,1,base)
 const res=await request(info.origin,'create',{id:info.id,auth:info.auth,payload},ticket,options)
 ensure(res.revision===1)
 return {info,base,revision:1,at:Date.now(),paused:false}
}
export async function readVault(info,known=0,options){
 const res=await request(info.origin,'read',{id:info.id,known},info.auth,options)
 ensure(Number.isSafeInteger(res.revision)&&res.revision>=known&&res.revision>0,'远端版本早于本机同步记录，已停止写入。')
 if(res.unchanged){ensure(res.revision===known&&known>0);return {revision:known}}
 return {revision:res.revision,data:await unseal(info,res.revision,res.payload)}
}
export async function saveVault(info,revision,merged,options){
 const payload=await seal(info,revision+1,merged)
 const data=await request(info.origin,'write',{id:info.id,payload,revision},info.auth,options)
 ensure(data.revision===revision+1)
 return data.revision
}
export async function removeVault(info,revision,options){
 const data=await request(info.origin,'remove',{id:info.id,revision},info.auth,options)
 ensure(data.removed===true)
}
