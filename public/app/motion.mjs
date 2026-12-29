// Animation never delays an action or owns its result. CSS tokens supply
// the times and curves for both web and embedded views.
const preference=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
export const reduced=()=>!!preference?.matches
const running=new Map()
preference?.addEventListener('change',()=>{
 if(reduced())for(const a of running.values())a.cancel()
})
let timings
function options(token){
 if(!timings){
  const css=getComputedStyle(document.documentElement)
  timings=Object.fromEntries(['fade','slide','micro','leave'].map(k=>[k,{
   duration:parseFloat(css.getPropertyValue('--dur-'+k))||120,
   easing:css.getPropertyValue(k==='leave'?'--ease-in':'--ease-out').trim()||'ease-out'
  }]))
 }
 return timings[token]
}
export function animate(el,frames,token='fade'){
 if(!el?.animate||reduced())return
 running.get(el)?.cancel()
 const a=el.animate(frames,options(token))
 running.set(el,a)
 const release=()=>{if(running.get(el)===a)running.delete(el)}
 a.finished.then(release,release)
 return a
}
export function reveal(el){
 animate(el,[{opacity:.75},{opacity:1}])
}
export function releaseSheet(sheet){
 // Discrete display/overlay transitions keep native focus and Escape semantics.
 // On older engines we remove immediately instead of blocking the next tap.
 sheet.inert=true
 const animations=sheet.getAnimations?.()||[]
 if(!reduced()&&animations.some(a=>a.transitionProperty==='display')){
  Promise.allSettled(animations.map(a=>a.finished)).then(()=>sheet.remove())
 }else sheet.remove()
}
export function busyAfter(button){
 if(!button)return ()=>{}
 const timer=setTimeout(()=>{
  if(button.isConnected)button.setAttribute('aria-busy','true')
 },150)
 return ()=>{clearTimeout(timer);button.removeAttribute('aria-busy')}
}
