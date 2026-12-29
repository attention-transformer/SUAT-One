// Keep only the initial state of the active editor, in memory. Search forms,
// login details, files and transfer secrets are never captured.
const editors=new Set(('addTrack bill budget cityPlan creditGoal customLink dormRepair editLead editPost eventEditor grade '+
 'interests laundry mailTypeEditor parseNotice profileEdit readReservation recordBus reserveReminder review selfCheck shortcuts splitUtilities termEditor').split(' '))
const initial=new WeakMap()
function fields(form){
 return JSON.stringify([...form.elements].filter(el=>el.name&&!['search','file','password','submit','button'].includes(el.type))
  .map(el=>[el.name,el.type==='radio'||el.type==='checkbox'?el.checked:el.value]))
}
export function hasDraft(sheet){
 if(!sheet?.open||!initial.has(sheet))return false
 return initial.get(sheet).some(([form,before])=>form.isConnected&&fields(form)!==before)
}
export const anyDraft=()=>[...document.querySelectorAll('dialog[open]')].some(hasDraft)
function warn(e){
 if(!anyDraft())return
 e.preventDefault();e.returnValue=true
}
export function watchDrafts(sheet){
 const forms=[...sheet.querySelectorAll('form[data-form]')].filter(f=>editors.has(f.dataset.form))
 if(!forms.length)return
 initial.set(sheet,forms.map(f=>[f,fields(f)]))
 const update=()=>window[anyDraft()?'addEventListener':'removeEventListener']('beforeunload',warn)
 sheet.addEventListener('input',update)
 sheet.addEventListener('change',update)
 sheet.addEventListener('close',()=>{initial.delete(sheet);update()},{once:true})
}
