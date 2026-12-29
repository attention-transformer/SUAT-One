import {changeEvents} from './state.mjs'
import {planEdit,planAction} from './event-changes.mjs'
import {dialog,topModal,esc,btn,ask,toast,render,close} from './ui.mjs'
import {id} from './domain.mjs'

function describe(item,keys){
 if(keys[0]==='lead')return item.lead<0?'不提醒':item.lead?'提前 '+item.lead+' 分钟':'准时'
 if(keys[0]==='location')return item.location||'无地点'
 if(keys[0]==='start'&&!item.start)return '全天'
 return [...new Set(keys.map(k=>item[k]).filter(v=>typeof v==='string'&&v))].join(' – ')||'未填写'
}
function chooseFields({conflicts,latest,next}){
 return new Promise(resolve=>{
  const fields=conflicts.map(({label,keys},i)=>
   '<fieldset class="merge-field"><legend>'+esc(label)+'</legend>'+
   [['here','我的修改',next],['there','另一窗口',latest]].map(([key,title,value])=>
    '<label><input type="radio" name="field'+i+'" value="'+key+'" required><span>'+title+'<strong>'+esc(describe(value,keys))+'</strong></span></label>'
   ).join('')+'</fieldset>').join('')
  const sheet=dialog('选择要保留的修改','<p>另一窗口也改了这些内容。其他修改会自动合并。</p><form data-merge>'+fields+
   '<div class="formend">'+btn('继续编辑','close')+'<button class="btn primary" type="submit">保存所选内容</button></div></form>','compact',{done:()=>resolve(null)})
  sheet.querySelector('form').onsubmit=e=>{
   e.preventDefault()
   const choices=new FormData(e.currentTarget),chosen={...next}
   conflicts.forEach(({keys},i)=>{
    if(choices.get('field'+i)==='there')for(const key of keys)chosen[key]=latest[key]
   })
   resolve(chosen);sheet.close()
  }
 })
}
function failure(result){
 if(result.reason==='pending')return '本页还有日程未保存。请先备份并重试。'
 if(result.reason==='changed')return '日程已改变，本次操作未执行。请重新查看。'
 if(result.error?.name==='Error'&&result.error.message!=='临时会话')return result.error.message
 return '本次更改未保存。原记录仍在，请检查本机空间后重试。'
}
export async function editSafely(base,draft,form){
 let overlap='',ours=draft
 while(form.isConnected&&form.closest('dialog')?.open){
  const result=await changeEvents(rows=>planEdit(rows,base,ours,overlap))
  if(result.values)return result.row
  if(result.reason==='conflict'){
   const choice=await chooseFields(result)
   if(!choice)return
   base=result.latest;ours=choice
  }else if(result.reason==='overlap'){
   if(!await ask('仍然修改？','新时间与 '+result.hits.map(x=>x.title).join('、')+' 重叠。','保留修改'))return
   overlap=result.fingerprint
  }else if(result.reason==='removed'){
   if(!await ask('原日程已被删除','另一窗口已删除这条日程。可以保留你的修改，另存为一条新日程。','另存为新日程'))return
   return {copy:{...ours,id:id(),group:'',uid:''}}
  }else throw Error(failure(result))
 }
}

let undo
export async function applyAction(action,base,sheet=topModal()){
 if(!base)return toast('日程已改变，请重新查看。')
 const result=await changeEvents(rows=>planAction(rows,base,action))
 if(!result.values)return toast(failure(result),'error-toast')
 if(sheet&&topModal()===sheet)close()
 render()
 const token=id()
 undo={token,action:action==='delete'?'undelete':'toggle',base:result.row||base,until:Date.now()+10000}
 toast(action==='delete'?'已删除':result.row.done?'已完成':'已恢复','',{text:'撤销',act:'undoEvent',id:token})
}
export async function undoEvent(token){
 if(!undo||undo.token!==token||undo.until<Date.now())return toast('撤销时间已过，请查看日程。')
 const {action,base}=undo
 undo=null
 const result=await changeEvents(rows=>planAction(rows,base,action))
 if(!result.values)return toast(failure(result),'error-toast')
 render();toast('已撤销')
}
