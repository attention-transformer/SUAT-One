import {animate,reduced} from './motion.mjs'

// One live page and at most one inert neighbour. Horizontal intent is
// decided once per contact. Native scrolling and pinch zoom stay available.
export function swipeWeeks(pane,preview,turn){
 const frame=pane.parentElement
 let touch,dx=0,side=0,next,animation,partner
 const move=x=>'translate3d('+x+'px,0,0)'
 function removeNext(){
  partner?.cancel();partner=null
  next?.remove();next=null;side=0
 }
 function reset(){
  pane.style.transform=''
  removeNext();animation=null;dx=0
 }
 function follow(x){
  const w=touch.w
  dx=Math.max(-w,Math.min(w,x))
  if(reduced())return
  const dir=dx<0?1:-1
  if(dir!==side){
   removeNext();side=dir
   next=document.createElement('div')
   next.className='week-neighbor'
   next.inert=true;next.setAttribute('aria-hidden','true')
   next.innerHTML=preview(side*7)
   frame.append(next)
  }
  pane.style.transform=move(dx)
  next.style.transform=move(dx+side*w)
 }
 function settle(commit){
  if(!touch)return
  const {w}=touch,step=dx<0?7:-7
  touch=null
  if(!dx||reduced()||!next){
   reset()
   if(commit)turn(step)
   return
  }
  const endpoint=commit?-side*w:0
  animation=animate(pane,[{transform:move(dx)},{transform:move(endpoint)}],'slide')
  partner=animate(next,[{transform:move(dx+side*w)},{transform:move(endpoint+side*w)}],'slide')
  const finish=()=>{
   reset()
   if(commit&&pane.isConnected)turn(step)
  }
  if(animation)animation.onfinish=animation.oncancel=finish
  else finish()
 }
 pane.addEventListener('touchstart',e=>{
  const finger=e.touches[0]
  if(e.touches.length!==1||finger.clientX<22||finger.clientX>innerWidth-22){settle(false);return}
  if(animation){
   dx=new DOMMatrixReadOnly(getComputedStyle(pane).transform).m41
   animation.onfinish=animation.oncancel=null
   animation.cancel();animation=null;partner?.cancel()
  }
  touch={x:finger.clientX,y:finger.clientY,w:pane.clientWidth,from:dx,axis:dx?'x':''}
  if(dx)follow(dx)
 },{passive:true})
 pane.addEventListener('touchmove',e=>{
  if(!touch)return
  if(e.touches.length!==1||pane.clientWidth!==touch.w){settle(false);return}
  const finger=e.touches[0],x=finger.clientX-touch.x,y=finger.clientY-touch.y
  if(!touch.axis){
   if(Math.max(Math.abs(x),Math.abs(y))<7)return
   if(Math.abs(x)<Math.abs(y)*1.6){settle(false);return}
   touch.axis='x'
  }
  follow(touch.from+x)
 },{passive:true})
 pane.addEventListener('touchcancel',()=>settle(false),{passive:true})
 pane.addEventListener('touchend',e=>{
  if(!touch)return
  if(e.touches.length||!e.changedTouches.length){settle(false);return}
  const last=e.changedTouches[0],x=last.clientX-touch.x,y=last.clientY-touch.y
  const horizontal=touch.axis==='x'||Math.abs(x)>Math.max(8,Math.abs(y)*1.8)
  if(horizontal){
   if(e.cancelable)e.preventDefault()
   follow(touch.from+x)
  }
  settle(horizontal&&Math.abs(dx)>Math.min(58,touch.w*.2)&&pane.clientWidth===touch.w)
 },{passive:false})
}
