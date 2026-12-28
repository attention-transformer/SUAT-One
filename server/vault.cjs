'use strict'
// Electron is not required. Windows owns the encryption key for the signed-in OS user.
// Secrets never enter command arguments. Both directions use anonymous pipes.
const path = require('node:path'), fs = require('node:fs/promises')
const {spawn} = require('node:child_process')
const {MailError} = require('./cli.cjs')
const command = String.raw`$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Security
$src=[Console]::OpenStandardInput()
$ms=New-Object IO.MemoryStream
$src.CopyTo($ms)
$dst=[Console]::OpenStandardOutput()
$bytes=[Security.Cryptography.ProtectedData]::METHOD($ms.ToArray(),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)
$dst.Write($bytes,0,$bytes.Length)`
function dpapi(action,bytes){
 return new Promise((resolve,reject)=>{
  if(process.platform!=='win32'||!['Protect','Unprotect'].includes(action))return reject(new MailError('io'))
  const ps=path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe')
  const child=spawn(ps,['-NoLogo','-NoProfile','-NonInteractive','-Command',command.replace('METHOD',action)],{windowsHide:true,stdio:['pipe','pipe','ignore']})
  const data=[]
  const t=setTimeout(()=>child.kill(),30000)
  child.stdout.on('data',b=>data.push(b))
  child.stdin.on('error',()=>{})
  child.once('error',()=>{clearTimeout(t);reject(new MailError('io'))})
  child.once('close',code=>{
   clearTimeout(t)
   if(code!==0||!data.length)return reject(new MailError('io'))
   resolve(Buffer.concat(data))
  })
  child.stdin.end(bytes)
 })
}
function createVault(base){
 const filename=path.join(base,'mail-cache.dpapi')
 return {
  supported:process.platform==='win32',
  async read(){
   try{
    const stat=await fs.stat(filename)
    if(stat.size>64*1024*1024)throw new MailError('huge')
    const plain=await dpapi('Unprotect',await fs.readFile(filename))
    const stored=JSON.parse(plain.toString('utf8'))
    if(stored.schema!==1||!Array.isArray(stored.items))throw new MailError('invalid')
    return stored
   }catch(e){if(e.code==='ENOENT')return null;throw new MailError('io')}
  },
  async save(value){
   await fs.mkdir(base,{recursive:true,mode:0o700})
   const encrypted=await dpapi('Protect',Buffer.from(JSON.stringify({...value,schema:1})))
   await fs.writeFile(filename+'.new',encrypted,{mode:0o600})
   await fs.rename(filename+'.new',filename)
  },
  async clear(){await Promise.all([filename,filename+'.new'].map(file=>fs.rm(file,{force:true})))}
 }
}
module.exports={createVault,dpapi}
