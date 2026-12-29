// Background reads never take the reader back to the top of a list.
// Track only lengths. The current source data already lives in state.
import {rt} from './state.mjs'
import {$,$$,btn,ib,register,render,topModal} from './ui.mjs'
import {reveal} from './motion.mjs'

let pending=false,fromConnection=false,shown=0
const personal=()=>rt.view==='inbox'&&['mail','todos'].includes(rt.tab)
const size=()=>personal()?rt.localMail.length:rt.feed.length
export const editing=()=>!!(document.activeElement?.matches('input,textarea,select,[contenteditable=true]')||topModal())
export function listPainted(){
 if(pending)$('#pending-update')?.remove()
 pending=fromConnection=false
 shown=size()
}
export function readingAnchor(){
 if(!pending||scrollY<64)return
 for(const row of $$('#main [data-act=news],#main [data-act=letter]')){
  const top=row.getBoundingClientRect().top
  if(top<0||top>=innerHeight)continue
  const id=row.dataset.id,act=row.dataset.act
  return ()=>{
   const target=$$('#main [data-act='+act+']').find(n=>n.dataset.id===id)
   if(target)window.scrollBy({top:target.getBoundingClientRect().top-top,behavior:'instant'})
  }
 }
}
function offerUpdate(){
 if(editing()||!pending)return
 if(scrollY<64||fromConnection){render();return}
 let host=$('#pending-update')
 const count=size()-shown
 const label=count>0?'新增 '+count+(personal()?' 封邮件':' 条消息'):'列表有更新'
 if(!host){
  host=document.createElement('div')
  host.id='pending-update';host.role='status'
  host.innerHTML=btn(label,'readUpdates','','ArrowUp','link')+ib('稍后查看','laterUpdates','','X')
  document.body.append(host)
  reveal(host)
 }else $('[data-act=readUpdates]',host).lastChild.textContent=label
}
export function queueReading(){
 if(!(rt.view==='inbox'||rt.view==='explore'&&['events','labs'].includes(rt.tab)))return false
 if(!editing()&&scrollY<64)return false
 pending=true
 if(personal()&&$('dialog.connection[open]'))fromConnection=true
 offerUpdate()
 return true
}
function resume(){
 if(pending)requestAnimationFrame(offerUpdate)
}
document.addEventListener('close',resume,true)
document.addEventListener('focusout',resume)
register({
 readUpdates:()=>{render({scroll:true});$('#main').focus({preventScroll:true})},
 laterUpdates:()=>{$('#pending-update')?.remove();pending=false}
})
