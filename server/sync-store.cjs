'use strict'
// Only opaque, client-encrypted documents reach this process. Authentication and
// content keys are independent. No credentials appear in URLs, filenames or logs.
const {randomBytes,createHash,timingSafeEqual}=require('node:crypto')
const fs=require('node:fs'),path=require('node:path')
const maxSize=8*1024*1024
const digest=v=>createHash('sha256').update(v).digest()
const random=n=>randomBytes(n).toString('base64url')
const validId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{22}$/.test(v)
const validToken=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v)
const validVersion=v=>Number.isSafeInteger(v)&&v>=0
const fail=(status,error)=>({status,body:{error}})
const denied=()=>fail(403,'没有访问权限，或同步空间已移除。')
function storage({base,clock=Date.now,capacity=100}={}){
 const {DatabaseSync}=require('node:sqlite')
 if(!Number.isInteger(capacity)||capacity<1||capacity>10000)throw Error('Invalid sync capacity')
 fs.mkdirSync(base,{recursive:true,mode:0o700})
 const file=path.join(base,'vaults.sqlite')
 const db=new DatabaseSync(file)
 if(process.platform!=='win32')fs.chmodSync(file,0o600)
 db.exec(`PRAGMA busy_timeout=3000;
 PRAGMA secure_delete=ON;
 CREATE TABLE IF NOT EXISTS invites (token BLOB PRIMARY KEY, expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS vaults (id TEXT PRIMARY KEY, auth BLOB NOT NULL, revision INTEGER NOT NULL, updated INTEGER NOT NULL, payload BLOB NOT NULL);`)
 const stmt=s=>db.prepare(s)
 const rows=()=>stmt('SELECT COUNT(*) AS n FROM vaults').get().n
 const auth=(id,token)=>{
   if(!validId(id)||!validToken(token))return null
   const row=stmt('SELECT auth,revision,updated FROM vaults WHERE id=?').get(id)
   if(!row||!timingSafeEqual(digest(token),row.auth))return null
   return row
 }
 function invite(ttl=30*60*1000){
  const ticket=random(32),now=clock()
  if(!Number.isFinite(ttl)||ttl<1000||ttl>86400000)throw Error('Invalid lifetime')
  stmt('DELETE FROM invites WHERE expires<=?').run(now)
  stmt('INSERT INTO invites(token,expires) VALUES(?,?)').run(digest(ticket),now+ttl)
  return ticket
 }
 function create(ticket,id,authToken,payload){
  if(!validToken(ticket)||!validToken(authToken)||!validId(id)||ticket===authToken)return denied()
  if(!validPayload(payload))return fail(422,'同步包无效。')
  db.exec('BEGIN IMMEDIATE')
  try{
   if(!stmt('SELECT 1 FROM invites WHERE token=? AND expires>?').get(digest(ticket),clock())){db.exec('ROLLBACK');return fail(403,'邀请码不可用，可能已经使用或过期。')}
   if(rows()>=capacity){db.exec('ROLLBACK');return fail(409,'此服务的同步空间已满。')}
   if(stmt('SELECT 1 FROM vaults WHERE id=?').get(id)){db.exec('ROLLBACK');return fail(409,'请重新建立同步空间。')}
   const timestamp=clock()
   stmt('INSERT INTO vaults VALUES(?,?,?,?,?)').run(id,digest(authToken),1,timestamp,Buffer.from(payload,'base64url'))
   stmt('DELETE FROM invites WHERE token=?').run(digest(ticket))
   db.exec('COMMIT')
   return {status:201,body:{revision:1,updated:timestamp}}
  }catch(err){db.exec('ROLLBACK');throw err}
 }
 function read(id,token,known){
  const current=auth(id,token)
  if(!current)return denied()
  const {revision,updated}=current
  if(known===revision)return {status:200,body:{revision,updated,unchanged:true}}
  const data=stmt('SELECT payload FROM vaults WHERE id=? AND revision=?').get(id,revision)
  if(!data)return fail(409,'另一台设备正在同步，请重试。')
  return {status:200,body:{revision,updated,payload:Buffer.from(data.payload).toString('base64url')}}
 }
 function edit(id,token,revision,payload,remove=false){
  if(!auth(id,token))return denied()
  if(!validVersion(revision)||!remove&&!validPayload(payload))return fail(422,'同步包或版本无效。')
  const timestamp=clock()
  const result=remove?stmt('DELETE FROM vaults WHERE id=? AND auth=? AND revision=?').run(id,digest(token),revision)
    :stmt('UPDATE vaults SET payload=?,revision=revision+1,updated=? WHERE id=? AND auth=? AND revision=?').run(Buffer.from(payload,'base64url'),timestamp,id,digest(token),revision)
  if(result.changes!==1)return fail(409,'检测到其他设备的新版本，请先合并。')
  return {status:200,body:remove?{removed:true}:{revision:revision+1,updated:timestamp}}
 }
 return {invite,create,read,edit,close:()=>db.close()}
}
function validPayload(s){
 if(typeof s!=='string'||s.length<60||s.length>Math.ceil(maxSize*4/3)||!/^[\w-]+$/.test(s))return false
 const bytes=Buffer.from(s,'base64url')
 return bytes.length<=maxSize&&bytes[0]===1&&bytes.toString('base64url')===s
}
module.exports={storage,maxSize,validId,validToken}
