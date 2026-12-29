'use strict'
const assert=require('node:assert/strict')
const {run}=require('./browser-kit.cjs')

async function dates({p,go},reduced){
 await go('home?date=2026-12-29')
 const result=await p.evaluate(async()=>{
  const strip=document.querySelector('.agenda-card .week')
  const day=[...strip.querySelectorAll('.day')]
  const where=()=>day.map(el=>el.getBoundingClientRect().left)
  const first=where()
  const events=[]
  for(let i=0;i<20;i++){
   const el=day[i%2?5:1]
   el.focus({preventScroll:true})
   el.click()
   await new Promise(requestAnimationFrame)
   if(!el.isConnected||document.activeElement!==el||el.ariaPressed!=='true')return {error:'date focus or state'}
   if(strip.querySelectorAll('[aria-pressed=true]').length!==1)return {error:'ambiguous date'}
   if(where().some((v,i)=>Math.abs(v-first[i])>1))return {error:'moving tap target'}
   events.push(...strip.getAnimations({subtree:true}).map(a=>a.transitionProperty))
  }
  return {events,last:day[5].dataset.id}
 })
 assert.equal(result.error,undefined)
 assert.equal(result.last,'2027-01-02')
 if(reduced)assert.deepEqual(result.events,[])
}

async function switches({p,go},reduced){
 await go('me/settings')
 const sw=p.locator('.toggle[data-id=compact]')
 await sw.scrollIntoViewIfNeeded()
 const result=await sw.evaluate(async b=>{
  b.focus({preventScroll:true})
  const state=()=>b.getAttribute('aria-checked')==='true'
  const start=state(),pos=b.getBoundingClientRect()
  let motion=false
  for(let i=0;i<20;i++){
   b.click()
   await new Promise(requestAnimationFrame)
   if(!b.isConnected||document.activeElement!==b)return 'lost switch'
   if(state()!==(i%2?start:!start))return 'wrong setting'
   const box=b.getBoundingClientRect()
   if(Math.abs(box.y-pos.y)>1||Math.abs(box.x-pos.x)>1)return 'switch moved'
   if(b.getAnimations({subtree:true}).length)motion=true
  }
  return motion
 })
 assert.equal(result,!reduced,'switch feedback')
 await p.keyboard.press('Space')
 assert.equal(await sw.getAttribute('aria-checked'),'true')
 await p.keyboard.press('Space')
 assert.equal(await sw.getAttribute('aria-checked'),'false')
}

async function sheets({p,go,top},reduced){
 await go('home')
 const trigger=p.locator('.agenda-card [data-act=new]').first()
 await trigger.focus()
 await p.keyboard.press('Enter')
 await top().waitFor()
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
 const animations=await top().evaluate(el=>el.getAnimations().length)
 if(reduced)assert.equal(animations,0)
 await p.waitForTimeout(215)
 const exit=await top().evaluate(el=>{
  const width=el.querySelector('.dialog-head').offsetWidth
  el.querySelector('[data-act=close]').click()
  return {closed:!el.open,direction:getComputedStyle(el).flexDirection,
   width,after:el.querySelector('.dialog-head').offsetWidth,animations:el.getAnimations().length}
 })
 assert.equal(exit.closed,true)
 if(exit.after){
  assert.equal(exit.direction,'column')
  assert.ok(Math.abs(exit.width-exit.after)<2,'exit layout changed')
 }
 if(reduced)assert.equal(exit.animations,0)
 // Re-open within the previous transition, then check the old cleanup cannot
 // remove the replacement or move focus out of it.
 await trigger.evaluate(el=>{el.focus();el.click()})
 await p.waitForFunction(()=>document.querySelectorAll('dialog').length===1&&document.querySelector('dialog[open]')?.contains(document.activeElement))
 await p.keyboard.press('Escape')
 await p.waitForFunction(()=>!document.querySelector('dialog')&&!document.body.classList.contains('locked'))
 assert.equal(await trigger.evaluate(el=>el===document.activeElement),true)
}

async function drag({p,go},reduced){
 await go('study/week?date=2026-12-29')
 const pane=p.locator('.mobile-week')
 const send=(type,x,y=110)=>pane.evaluate((el,{type,x,y})=>{
  const offset=()=>{
   const value=getComputedStyle(el).transform
   return value==='none'?0:new DOMMatrixReadOnly(value).m41
  }
  const dispatch=(name,left)=>{
   const point={clientX:left,clientY:y}
   const e=new Event(name,{bubbles:true,cancelable:true})
   Object.assign(e,{touches:/end|cancel/.test(name)?[]:[point],changedTouches:[point]})
   el.dispatchEvent(e)
  }
  if(type==='intercept'){
   // Pause in the same task as pointer release. A fixed sleep can skip a
   // transition entirely under load, leaving a different week onscreen.
   dispatch('touchend',x)
   const a=el.getAnimations().find(a=>a.effect.getKeyframes().some(f=>f.transform))
   a.pause()
   a.currentTime=a.effect.getTiming().duration*.28
   const before=offset()
   dispatch('touchstart',85)
   const picked=offset()
   dispatch('touchmove',115)
   const moved=offset()
   dispatch('touchcancel',115)
   return {before,picked,moved}
  }
  dispatch(type,x)
  return {x:offset(),next:!!document.querySelector('.week-neighbor')}
 },{type,x,y})
 const settled=async date=>{
  await p.waitForFunction(date=>!document.querySelector('.week-neighbor')&&
    document.querySelector('.mobile-week .day.selected')?.dataset.id===date,date)
 }
 await send('touchstart',205)
 assert.deepEqual(await send('touchmove',105),{x:reduced?0:-100,next:!reduced})
 assert.deepEqual(await send('touchmove',256),{x:reduced?0:51,next:!reduced})
 await send('touchcancel',256)
 await settled('2026-12-29')
 await send('touchstart',205)
 assert.deepEqual(await send('touchmove',179,217),{x:0,next:false})
 await send('touchend',179,217)
 await settled('2026-12-29')
 if(!reduced){
  await send('touchstart',205)
  await send('touchmove',78)
  const {before,picked,moved}=await send('intercept',78)
  assert(before<-127&&Math.abs(before-picked)<1,'second gesture jumped')
  assert(Math.abs(moved-picked-30)<1,'second gesture did not follow')
  await settled('2026-12-29')
 }
 await send('touchstart',205)
 await send('touchmove',78)
 await send('touchend',78)
 await settled('2027-01-05')
}

run(async({create})=>{
 for(const width of [320,390,1440])for(const reduced of [false,true]){
  const ui=await create(width),{p,go,click}=ui
  await p.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'})
  const dark=(width===390)!==reduced
  if(dark){await go('me/settings');await click('theme','dark')}
  await dates(ui,reduced)
  await switches(ui,reduced)
  await sheets(ui,reduced)
  if(width<700)await drag(ui,reduced)
  assert.deepEqual(ui.errors,[])
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false)
  console.log(width,dark?'dark':'light',reduced?'reduced':'normal','passed')
  await p.context().close()
 }
}).catch(e=>{console.error(e);process.exitCode=1})
