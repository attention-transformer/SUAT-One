'use strict'
const {run,day}=require('./browser-kit.cjs')
const fs=require('node:fs/promises'),assert=require('node:assert/strict')
const routes=['home','study/agenda','study/week','study/exams','study/grades','study/rooms','study/planner','study/tools','campus/services','campus/places','campus/bus','campus/handbook','campus/fresh','campus/life','explore/events','explore/mentors','explore/papers','explore/labs','explore/clubs','explore/board','explore/trail','inbox/news','inbox/briefs','inbox/mail','inbox/todos','inbox/subscriptions','me/settings','me/connect','me/sources','me/saved']
// Computed sRGB on solid surfaces. Photo overlays are reviewed separately from DOM checks.
function contrastCheck(){
 const stats={count:0,minimum:{text:22,large:22,edge:22},failures:[],missing:[]}
 const cache=new Map(),styles=e=>{if(!cache.has(e))cache.set(e,getComputedStyle(e));return cache.get(e)}
 const rgb=s=>s.match(/[\d.]+/g).map(Number)
 const mix=(a,b)=>b.slice(0,3).map((v,i)=>v+(a[i]-v)*(a[3]??1))
 const value=c=>c.slice(0,3).map(n=>n/255).reduce((s,t,i)=>s+[.2126,.7152,.0722][i]*(t<=.04045?t/12.92:((t+.055)/1.055)**2.4),.05)
 const backgrounds=new Map()
 const paper=e=>{
   if(!e)return [255,255,255]
   if(!backgrounds.has(e))backgrounds.set(e,mix(rgb(styles(e).backgroundColor),paper(e.parentElement)))
   return backgrounds.get(e)
 }
 const check=(el,what,color,bg,opacity=1)=>{
  const fg=rgb(color);fg[3]=(fg[3]??1)*opacity
  const a=value(mix(fg,bg)),b=value(bg),contrast=Math.max(a/b,b/a)
  stats.count++;stats.minimum[what]=Math.min(stats.minimum[what],+contrast.toFixed(3))
  if(contrast+1e-5<(what==='text'?4.5:3))stats.failures.push([what,el.tagName,el.className,el.textContent.trim().slice(0,22),color,bg.map(Math.round).join(','),+contrast.toFixed(3)])
 }
 const visible=e=>e.getClientRects().length>0&&styles(e).visibility==='visible'&&e.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})
 const focusRoot=document.querySelector('dialog[open]:last-child')||document.body
 for(const el of focusRoot.querySelectorAll('*')){
   if(el.closest('svg,[hidden],.visually-hidden,script,style,noscript')||el.matches(':disabled')||!visible(el))continue
   if(el.matches('button,a[href]')&&!(el.innerText.trim()||el.getAttribute('aria-label')||el.getAttribute('aria-labelledby')?.split(/\s+/).some(id=>document.getElementById(id)?.textContent.trim())||el.title||el.querySelector('img[alt]')))stats.missing.push(el.outerHTML.slice(0,160))
   if(el.matches('img:not([alt])'))stats.missing.push(el.outerHTML.slice(0,80))
   if(el.closest('.scenic,.service-feature'))continue
   const s=styles(el),bg=paper(el)
   if(el.matches('input,select,textarea,.searchfield')&&el.type!=='checkbox'&&el.type!=='radio'&&el.type!=='range'&&parseFloat(s.borderTopWidth)){
    check(el,'edge',s.borderTopColor,bg)
   }
   if(el.matches('input,select,textarea')||[...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())){
     const large=parseFloat(s.fontSize)>=24||(parseFloat(s.fontSize)>=18.66&&parseFloat(s.fontWeight)>=700)
     let opacity=1
     for(let a=el;a;a=a.parentElement)opacity*=Number(styles(a).opacity)
     check(el,large?'large':'text',s.color,bg,opacity)
     if(el.placeholder&&!el.value)check(el,'text',getComputedStyle(el,'::placeholder').color,bg,opacity)
   }
 }
 return stats
}
async function photoContrast(p,selector,child){
 const panel=p.locator(selector)
 if(!await panel.isVisible())return []
 await panel.scrollIntoViewIfNeeded()
 const boxes=await panel.evaluate(async(el,child)=>{
  await el.querySelector('img').decode()
  const panel=el.getBoundingClientRect()
  return [...el.querySelectorAll(child)].map(n=>{
   const s=getComputedStyle(n),range=new Range();range.selectNodeContents(n)
   const r=range.getBoundingClientRect()
   const b={name:n.tagName,x:r.left-panel.left,y:r.top-panel.top,w:r.width,h:r.height,color:s.color,
    large:parseFloat(s.fontSize)>=24||(parseFloat(s.fontSize)>=18.66&&parseFloat(s.fontWeight)>=700)}
   return b
  })
 },child)
 // Preserve the exact panel dimensions and image crop while sampling the background under its text.
 const hide=await p.addStyleTag({content:selector+' :is('+child+'){visibility:hidden!important}'})
 let png
 try{png=await panel.screenshot({animations:'disabled',scale:'css'})}finally{await hide.evaluate(e=>e.remove())}
 return p.evaluate(async({png,boxes})=>{
  const img=new Image();img.src='data:image/png;base64,'+png;await img.decode()
  const c=document.createElement('canvas');c.width=img.width;c.height=img.height
  const ctx=c.getContext('2d');ctx.drawImage(img,0,0)
  const value=c=>c.reduce((s,v,i)=>{const t=v/255;return s+[.2126,.7152,.0722][i]*(t<=.04045?t/12.92:((t+.055)/1.055)**2.4)},.05)
  return boxes.map(b=>{
    const pixels=ctx.getImageData(Math.round(b.x),Math.round(b.y),Math.ceil(b.w),Math.ceil(b.h)).data
    const color=b.color.match(/[\d.]+/g).map(Number)
    let min=22
    for(let i=0;i<pixels.length;i+=4){
     const bg=[pixels[i],pixels[i+1],pixels[i+2]]
     const a=value(bg),f=value(bg.map((v,k)=>v+(color[k]-v)*(color[3]??1)))
     min=Math.min(min,Math.max(a/f,f/a))
    }
    return {tag:b.name,threshold:b.large?3:4.5,ratio:+min.toFixed(3)}
  })
 },{png:png.toString('base64'),boxes})
}
run(async({create,fileMode})=>{
 const results=[],problems=new Set()
 if(!fileMode){
   const {p,go,click,expect,errors}=await create(390)
   await p.route('**/api/accounts',r=>r.fulfill({json:{items:[],status:{rev:0,sources:[]}}}))
   await p.route('**/api/news',r=>r.fulfill({json:{items:[],feed:{rev:0,running:false}}}))
   await go('home')
   for(const [k,label] of [['校园',/暂无校园动态/],['简报',/暂无简报/],['通知',/暂无通知/],['关注',/管理关注/]]){
     await click('homeGroup',k);await expect('.feed .blank',label)
     assert.equal(await p.locator('main .feed [data-act=interests]').count(),Number(k==='关注'))
     if(process.env.SHOTS==='yes')await p.locator('.feed').screenshot({path:'work/screens/empty-'+k+'.png'})
   }
   assert.deepEqual(errors,[]);await p.close()
   console.log('Empty news and subscription guidance verified')
 }
 const widths=(process.env.SIZES||'320 390 1440').split(' ').map(Number)
 for(const width of widths){
  const {p,go,click,top,main,fill,send,noDialog,close,errors,inspect,expect}=await create(width)
  await p.emulateMedia({reducedMotion:'reduce'})
  for(const theme of ['light','dark']){
   await go('me/settings')
   if(theme!=='light')await click('theme','dark')
   await p.waitForFunction(t=>document.documentElement.dataset.theme===t,theme)
   const measure=async route=>{
    const r=await p.evaluate(contrastCheck)
    for(const f of r.failures)problems.add(theme+' '+route+' '+JSON.stringify(f))
    for(const fail of r.missing)problems.add(theme+' '+route+' unnamed '+fail)
    results.push({width,theme,route,...r})
   }
   for(const route of routes){
    await go(route);await measure(route)
    if(['home','campus/services'].includes(route)){
      const photo=route==='home'?await photoContrast(p,'.scenic','.scene-name span,.scene-name strong'):await photoContrast(p,'.service-feature','h2,span')
      results.at(-1).photo=photo
      for(const f of photo)if(f.ratio<f.threshold)problems.add(width+' '+theme+' '+route+' photo '+JSON.stringify(f))
    }
   }
   await go('home')
   const buttons=await p.locator('.quickbar button').evaluateAll(items=>items.map(el=>{
    const {left,top,right,bottom,width,height}=el.getBoundingClientRect()
    return {left,top,right,bottom,width,height,name:el.ariaLabel||el.innerText}
   }))
   const edit=buttons.pop()
   assert(edit.width>=36&&edit.height>=36)
   for(const b of buttons)assert(b.right<=edit.left||edit.right<=b.left||b.top>=edit.bottom||edit.top>=b.bottom,'overlap '+b.name)
   assert(await p.locator('.day.selected').evaluate(e=>parseFloat(getComputedStyle(e).transitionDuration)<.001))
   await click('shortcuts');await expect('h2',/编辑常用功能/,top());await measure('edit shortcuts');await close()
   await main('new').focus();await p.keyboard.press('Enter')
   await top().waitFor()
   await p.waitForFunction(()=>document.activeElement.name==='title')
   await measure('new event')
   await p.keyboard.press('Escape');await noDialog()
   await p.waitForFunction(()=>document.activeElement.dataset.act==='new')
   await p.keyboard.press('Control+k');await top().waitFor();await measure('palette')
   await close()
   await click('homeGroup','关注');await expect('main',/管理关注/)
   for(const group of ['校园','通知','简报']){
     await click('homeGroup',group)
     assert.equal(await p.locator('main .feed [data-act=interests]').count(),0)
   }
   await click('homeGroup','校园')
   if(theme==='light'){
     await click('new');await fill('title','只添加一条待办');await fill('date',day());await send('eventEditor');await noDialog()
     await expect('main',/只添加一条待办/)
     await measure('todo plus notification')
     await p.locator('.week .day:not(.selected)').first().click()
     await p.locator('.day-empty [data-act=import]').waitFor({state:'visible'})
   }
   assert.deepEqual(await inspect('a11y '+width+' '+theme),[])
   if(process.env.SHOTS==='yes')await p.screenshot({path:'work/screens/access-'+width+'-'+theme+'.png'})
   console.log(width,theme,'focus, editing, empty agenda and contrast scan completed')
  }
  await go('study/grades')
  await p.locator('.skip').focus()
  await p.keyboard.press('Enter');await p.waitForTimeout(150)
  if(!p.url().endsWith('#study/grades')||!await p.locator('main').evaluate(e=>e===document.activeElement))problems.add('skip link should focus current page content')
  assert.deepEqual(errors,[])
  await p.close()
 }
 await fs.writeFile('work/report-accessibility'+(fileMode?'-offline':'')+'.json',JSON.stringify(results,null,2))
 console.log('Computed checks',results.reduce((n,r)=>n+r.count,0),'findings',problems.size)
 if(problems.size){console.log([...problems].slice(0,24).join('\n'));process.exitCode=1}
}).catch(e=>{console.error(e);process.exitCode=1})

