'use strict'
// Local Windows reminders. No task registration, cloud, clipboard or event content.
// The native host receives only a count. Its script never accepts free-form input.
const fs=require('node:fs/promises'),path=require('node:path')
const {spawn}=require('node:child_process')
const script=String.raw`
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$n=[int][Console]::ReadLine()
if ($n -lt -1 -or $n -gt 5000) {exit 3}
$tray=New-Object System.Windows.Forms.NotifyIcon
try {
  $tray.Icon=[System.Drawing.SystemIcons]::Information
  $tray.Text='深理日常'
  $tray.BalloonTipTitle='深理日常'
  $tray.BalloonTipIcon=[System.Windows.Forms.ToolTipIcon]::Info
  $tray.BalloonTipText=if ($n -eq 0) {'这是一条测试提醒。'} else {'有 '+$n+' 项日程到达提醒时间，请打开深理日常查看。'}
  if ($n -ge 0) {
    $tray.Visible=$true
    $tray.ShowBalloonTip(7000)
    for ($k=0;$k -lt 42;$k++) {[System.Windows.Forms.Application]::DoEvents(); Start-Sleep -Milliseconds 200}
  }
} finally {
  $tray.Visible=$false
  $tray.Dispose()
}
`
function windowsTip(n){
 if(process.platform!=='win32'||!Number.isSafeInteger(n)||n< -1||n>5000)return Promise.reject(Error('Windows'))
 return new Promise((resolve,reject)=>{
   const exe=path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe')
   const child=spawn(exe,['-NoLogo','-NoProfile','-NonInteractive','-STA','-Command',script],{windowsHide:true,timeout:21000,stdio:['pipe','ignore','ignore']})
   child.once('error',reject)
   child.once('close',code=>code===0?resolve():reject(Error('notification unavailable')))
   child.stdin.on('error',()=>{})
   child.stdin.end(String(n)+'\n')
 })
}
const ownerValid=x=>typeof x==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(x)
const validTimes=times=>Array.isArray(times)&&times.length<=5000&&times.every(n=>Number.isSafeInteger(n)&&n%60000===0&&n>0&&n<7258118400000)
function alarmsService({base,notify=windowsTip,clock=Date.now,supported=process.platform==='win32',change=()=>{}}){
 const file=path.join(base,'reminder-times-v1.json')
 let owner='',times=[],last=0,problem='',seq=0,work=Promise.resolve(),busy=false,stopping=false,lastTest=null
 const bump=()=>change('alarms',++seq)
 const status=()=>({supported,enabled:!!owner,count:times.length,last,problem,rev:seq})
 const enqueue=task=>{const job=work.then(task);work=job.catch(()=>{});return job}
 const sort=rows=>[...rows].sort((a,b)=>a-b)
 async function load(){
  if(!supported)return
  try{
   const doc=JSON.parse(await fs.readFile(file,'utf8'))
   if(!ownerValid(doc.owner)||!validTimes(doc.times))throw Error()
   owner=doc.owner;times=sort(doc.times)
   if(Number.isSafeInteger(doc.last)&&doc.last>0)last=doc.last
  }catch(e){if(e.code!=='ENOENT')problem='本机提醒记录无法读取，请重新开启。'}
 }
 async function replace(id,rows,sent=last){
  if(!id)await fs.rm(file,{force:true})
  else{
   await fs.writeFile(file+'.part',JSON.stringify({owner:id,times:rows,last:sent}),{mode:0o600})
   await fs.rename(file+'.part',file)
  }
  owner=id;times=rows;last=sent
  problem='';bump()
 }
 function command({mode,device,times:input,consent,replaceOther=false}={}){
  return enqueue(async()=>{
   if(!supported||stopping)return {error:'此设备没有可用的后台提醒服务。'}
   if(mode==='disable'&&consent===true){
     if(device!==owner&&owner&&!replaceOther)return {error:'本机还有其他浏览器的提醒，请先确认清除。'}
     await replace('',[],0)
     return status()
   }
   if(!ownerValid(device))return {error:'请在固定浏览器启用日程提醒。'}
   if(mode==='test'&&consent===true&&device===owner){
     if(lastTest!==null&&clock()-lastTest<30000)return {error:'刚发过测试提醒，请稍等。'}
     lastTest=clock()
     try{await notify(0);problem='';bump();return status()}catch{problem='系统提醒未能送出，请检查 Windows 通知设置。';bump();return {error:problem}}
   }
   if(mode==='enable'&&consent===true){
     if(owner&&owner!==device&&!replaceOther)return {error:'本机已使用另一个浏览器的提醒，请先确认切换。'}
   }else if(mode!=='sync'||!owner||owner!==device)return {error:'提醒已关闭或已切换浏览器。'}
   if(!validTimes(input))return {error:'提醒时间不完整或超出 5000 条，请重新核对。'}
   const next=sort(input.filter(n=>n>clock()))
   if(owner!==device||next.length!==times.length||next.some((v,i)=>v!==times[i]))await replace(device,next,owner===device?last:0)
   return status()
  })
 }
 async function tick(){
  if(busy||stopping||!owner||!times.length||times[0]>clock())return
  busy=true
  try{
   const payload=await enqueue(async()=>{
    const now=clock()
    if(!owner||!times.length||times[0]>now||stopping)return null
    const next=times.filter(n=>n>now)
    const count=times.filter(n=>n<=now&&now-n<600000&&n>last).length
    // Consume the deadline before handing off, so a restart never sends it twice.
    await replace(owner,next,count?now:last)
    return count?{count,id:owner}:null
   })
   if(payload&&owner===payload.id&&!stopping)await notify(payload.count)
  }catch{problem='上一次后台提醒未能送出，请检查系统通知和本机存储。';bump()}
  finally{busy=false}
 }
 async function shutdown(){stopping=true;await work}
 return {status,load,command,tick,shutdown}
}
module.exports={alarmsService,windowsTip,validTimes}

