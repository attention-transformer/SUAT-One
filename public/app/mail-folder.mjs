import {inspectMail} from './backup.mjs'
import {db,rt,commit,updateProfile,checkpoint,api,refresh} from './state.mjs'
import {when} from './domain.mjs'
import {$,esc,btn,dialog,close,toast,ask,section,note,hint,register,render,status,emit} from './ui.mjs'
export const watcher={handle:null,seen:new Map(),since:0,checked:0,imported:0,problems:0,skipped:0,pending:0,checking:false,message:'',token:0}
const supported=typeof window.showDirectoryPicker==='function'
export function directoryText(){
 const w=watcher
 if(!supported)return note('此浏览器不支持目录访问。可用桌面 Chrome 或 Edge，或直接导入文件。','fine')
 if(!w.handle)return note('可选择仅存放个人 EML 副本的目录，页面开启时自动检查新增文件。','fine')+`<div class="mini-actions">${btn('选择邮件文件夹','chooseFolder','','FolderOpen')}</div>`
 return `<div class="mini-actions">${status(w.checking?'正在检查':'已选定文件夹','jade')}<strong>${esc(w.handle.name)}</strong></div>`+
 note('本次已导入 '+w.imported+' 封。'+(w.checked?'最近检查 '+when(w.checked):'等待首次检查。')+(w.pending?' 还有未处理文件，将在下一批继续。':''),'fine')+
 (w.message?hint(w.message,'TriangleAlert','warn'):'')+
 `<div class="mini-actions">${btn('立即检查','readFolder','','RefreshCw','btn',w.checking?'disabled':'')}${btn('停止并断开','stopFolder','','Unlink','link')}</div>`
}
function repaint(){
 const el=$('#directory-status');if(el)el.innerHTML=directoryText()
}
export function stopFolder(){
 watcher.token++
 Object.assign(watcher,{handle:null,seen:new Map(),checking:false,message:'',imported:0,checked:0,pending:0})
 repaint()
}
export async function scanFolder(w=watcher){
 if(!w.handle||w.checking)return
 const token=w.token,folder=w.handle
 w.checking=true;w.message='';w.pending=0;w.problems=0;w.skipped=0;repaint()
 try{
  if(await folder.queryPermission({mode:'read'})!=='granted'){stopFolder();toast('已失去目录读取权限，已停止检查。');return}
  const guard=checkpoint(),known=new Set([...rt.localMail,...db.importedMail].map(row=>globalThis.CampusImport.identity(row)))
  const added=[],seen=new Map(w.seen)
  let count=0,size=0
  for await(const entry of folder.values()){
   if(w.token!==token)return
   if(entry.kind!=='file'||!/\.eml$/i.test(entry.name))continue
   let file
   try{file=await entry.getFile()}catch{w.problems++;continue}
   const fp=file.size+'-'+file.lastModified
   if(seen.get(entry.name)===fp)continue
   if(file.size>8*1024*1024){w.skipped++;continue}
   if(!file.size){w.problems++;continue}
   if(++count>200||(size+=file.size)>32*1024*1024){w.pending=1;break}
   const {rows,errors}=await globalThis.CampusImport.parseFiles([file])
   if(errors.length){w.problems++;continue}
   for(const row of rows){
    const k=globalThis.CampusImport.identity(row)
    if(!known.has(k)){known.add(k);added.push(row)}
   }
   seen.set(entry.name,fp)
  }
  if(w.token!==token)return
  if(added.length){
   try{
    await inspectMail(added,db.importedMail.length,()=>w.token===token)
    if(w.token!==token)return
    await commit({importedMail:[...added,...db.importedMail]},guard)
   }
   catch(error){w.message=error.message;return}
   if(w.token!==token)return
   w.imported+=added.length
   if(rt.view==='inbox'&&rt.tab==='mail'&&!$('dialog[open]')&&!$('input:focus'))render()
   toast('本机文件夹新增 '+added.length+' 封')
  }
  w.seen=seen;w.checked=Date.now()
  const errors=[]
  if(w.skipped)errors.push(w.skipped+' 个文件超过 8 MB，请单独导入')
  if(w.problems)errors.push(w.problems+' 个文件未能读取，将在下次检查中重试')
  w.message=errors.join('。')
 }catch(e){
  if(token===w.token)w.message=e.message==='storage'?'未能保存副本，请先检查剩余空间。':'目录不可用。请确认授权和文件夹位置，或重新选择。'
 }finally{if(token===w.token){w.checking=false;repaint()}}
}
register({
 chooseFolder:()=>{
  dialog('从本机邮件文件夹同步',hint('适用于已获准使用的邮箱客户端或手动导出。这里仅读取你选定文件夹第一层的 .eml 文件。','FolderOpen')+
   note('请选择专用目录。导入副本会保存在此浏览器，移除原文件不会删除已导入的副本。页面开启时约每分钟检查一次，浏览器休眠时可能暂停。关闭或刷新页面后需要重新选择。')+
   `<div class="formend">${btn('取消','close')}${btn('选择并开始','pickFolder','','FolderOpen','btn primary')}</div>`)
 },
 pickFolder:async()=>{
  let folder
  try{folder=await window.showDirectoryPicker({mode:'read',id:'suat-eml'})}
  catch(e){if(e.name==='AbortError')return;throw new Error('无法取得目录读取权限，请选择普通文件夹或导入文件。')}
  stopFolder();watcher.handle=folder;watcher.since=Date.now();close();await scanFolder()
 },
 readFolder:()=>scanFolder(),
 stopFolder:()=>{stopFolder();toast('文件夹已断开，导入副本保留在本机')},
 approvalNote:async()=>{
  await updateProfile({waitingApproval:!db.profile.waitingApproval})
  if(db.profile.waitingApproval&&rt.backend){
   if(rt.mail.auto)await api('mail/pause',{})
   else if(rt.mail.activity==='authorizing')await api('mail/cancel',{})
   await refresh()
  }
  emit('statusChanged')
  render();toast(db.profile.waitingApproval?'已记下审批进度，未开启自动读取。':'已移除本机等待标记。')
 }
})
setInterval(()=>{if(watcher.handle&&!document.hidden)scanFolder()},60000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&watcher.handle)scanFolder()})
