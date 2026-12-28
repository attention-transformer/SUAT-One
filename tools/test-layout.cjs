const {run}=require('./browser-kit.cjs'),assert=require('node:assert/strict')
const fs=require('node:fs/promises')
const routes=['home','study/agenda','study/week','study/exams','study/grades','study/rooms','study/planner','study/tools','campus/services','campus/places','campus/bus','campus/handbook','campus/fresh','campus/life','explore/events','explore/mentors','explore/papers','explore/labs','explore/clubs','explore/board','explore/trail','inbox/news','inbox/briefs','inbox/mail','inbox/todos','inbox/subscriptions','me/settings','me/connect','me/sources','me/saved']
run(async({create,fileMode})=>{
 const widths=(process.env.SIZES||'320 390 768 1440').split(' ').map(Number)
 const all=[],errors=[]
 if(process.env.OVERVIEW==='yes')for(const width of [375,1280,1440,1920]){
  const ui=await create(width)
  try{
   await ui.go('home')
   const issues=await ui.inspect(width+' home')
   const rects=await ui.p.locator('.quickbar button').evaluateAll(list=>list.map(b=>b.getBoundingClientRect().toJSON()))
   const edit=rects.pop()
   assert(edit.width>=36&&edit.height>=36)
   assert(!rects.some(x=>x.left<edit.right&&edit.left<x.right&&x.top<edit.bottom&&edit.top<x.bottom))
   assert.deepEqual(issues,[])
   assert.deepEqual(ui.errors,[])
   if(process.env.SHOTS==='yes')await ui.screenshot('overview')
   console.log(width,'home and independent edit target')
  }finally{await ui.p.context().close()}
 }
 for(const width of widths){
  const {go,p,inspect,errors:issues}=await create(width)
  try{
   let index=0
   for(const route of routes){
    await go(route)
    const problems=await inspect(width+' '+route)
    all.push({route,width,problems})
    if(problems.length)await p.screenshot({path:'work/screens/check-'+route.replace('/','-')+'-'+width+'.png'})
    if(process.env.SHOTS==='yes'&&[390,1440].includes(width)){
      await p.waitForTimeout(170)
      await p.screenshot({path:'work/screens/'+route.replace('/','-')+'-'+width+'.png'})
    }
    index++
   }
   const brand=p.locator('#header .brand')
   assert.equal(await brand.getAttribute('href'),'#home')
   await brand.click()
   await p.waitForFunction(()=>location.hash==='#home'&&!!document.querySelector('.quickbar button'))
   assert.deepEqual(await inspect(width+' home from brand'),[])
   console.log(width,index,'screens and brand navigation, errors',issues.length)
   errors.push(...issues)
  }finally{await p.close()}
 }
 await fs.writeFile('work/report-layout'+(fileMode?'-offline':'')+'.json',JSON.stringify({all,errors},null,2))
 assert.deepEqual(errors,[])
 assert.equal(all.filter(t=>t.problems.length).length,0)
}) .catch(e=>{console.error(e);process.exitCode=1})

