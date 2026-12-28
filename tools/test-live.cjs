'use strict'
const {run}=require('./browser-kit.cjs')
const assert=require('node:assert/strict')
const {parseBoard,routeName}=require('../server/arrivals.cjs')
const live=process.env.TEST_BUSES==='yes'
let calls=0
async function sample(line,index,source){
 const at=Date.now(),city=source==='jtzs'
 const body=city?'3\n分\n2站 / 0.5km':'等待发车\n上一班11分钟前过站\n发车时间预测\n同站线路'
 calls++
 return parseBoard({body,title:routeName(line),source,url:city?line.city:line.board,active:index,stops:line.stops.map((v,i)=>i+1+' 深理工'+v)},line,index,at)
}
async function test(ui){
 const {p,go,click,main,change,width,inspect,errors,screenshot,fileMode}=ui
 const values=[]
 p.on('response',async response=>{
  if(!response.url().endsWith('/api/bus/arrival'))return
  const result=await response.json().catch(()=>({}))
  if(result.board)values.push(result.board)
 })
 const waitFor=async (line,index,name,source)=>{
  await p.waitForFunction(({key,provider})=>{
   const box=document.querySelector('#live-bus')
   return box?.dataset.place===key&&box.querySelector('[data-arrival]')?.innerText.includes(provider)
  },{key:source+line+'-'+index,provider:source==='jtzs'?'交通在手 ·':'车来了 ·'},{timeout:28000})
  // Playwright may finish reading a response body after the browser has painted it.
  const matching=()=>values.findLast(r=>r.source===source&&r.line===line&&r.index===index)
  for(let n=0;n<60&&!matching();n++)await p.waitForTimeout(50)
  const check=matching()
  assert(check,JSON.stringify(values));assert((await p.locator('#live-bus .arrival-heading strong').innerText())===name)
  assert.equal(check.station,name);assert.equal(check.line,line);assert.equal(check.index,index)
  console.log(width,line,index+1,check.station,check.source,check.message||check.minutes+' min',check.previous||'')
 }
 await go('campus/bus')
 if(!fileMode){
  await waitFor('A',0,'瑶光区','jtzs')
  if(!live){
   await p.locator('#live-bus [name="busNotice"]').selectOption('3')
   await p.getByText(/本次已提醒/).first().waitFor()
   await click('dismissBoardNotice')
   await p.locator('#live-bus [name="busNotice"]').selectOption('stop')
   await p.getByText(/只在此页可见时/).first().waitFor()
  }
  await click('busTab','B')
  if(!live)assert.equal(await p.locator('#live-bus [name="busNotice"]').inputValue(),'')
  await waitFor('B',0,'瑶光区','chelaile')
  await click('boardStop','天权区书院')
  await waitFor('B',7,'天权区书院','jtzs')
  await screenshot('live-b')
  if(live||width===390){
   const mark=values.findLast(r=>r.source==='jtzs'&&r.line==='B'&&r.index===7).at
   const fresh=p.waitForResponse(r=>r.url().endsWith('/api/bus/arrival')&&r.status()===200,{timeout:36500})
   const next=await (await fresh).json();assert(next.board?.at>mark,JSON.stringify({mark,next}))
   assert.equal(next.board.station,'天权区书院');assert.equal(next.board.source,'jtzs')
   console.log('Refreshed',next.board.message||next.board.minutes+' min',(next.board.at-mark)/1000,'s')
  }
  await click('boardSource')
  await waitFor('B',7,'天权区书院','chelaile')
  await click('toggleBoard')
  assert.match(await p.locator('[data-arrival]').innerText(),/暂停/)
 }else{
  await click('busTab','B');await click('boardStop','天权区书院')
 }
 const url=decodeURIComponent(await p.locator('#live-bus a').first().getAttribute('href'))
 assert(url.includes('深理工天权区书院/深理工玉衡区书院/8/')&&url.includes('7055'))
 await click('pinBoard')
 await p.reload({waitUntil:'domcontentloaded'})
 await p.locator('form[data-form=busFind]').waitFor()
 assert.equal(await p.locator('[name=boardAt]').inputValue(),'天权区书院')
 assert.match(await p.locator('.station-panel').innerText(),/B 线站序/)
 assert.deepEqual(await inspect('bus'),[])
 assert.deepEqual(errors,[])
}
run(async({create})=>{
 const widths=live?[390]:(process.env.SIZES||'320 390 1440').split(' ').map(Number)
 for(const w of widths){
  const ui=await create(w)
  try{await test(ui)}
  catch(e){console.log(ui.errors,(await ui.p.locator('main').innerText()).slice(0,375));await ui.screenshot('live-failed');throw e}
  finally{await ui.p.close()}
 }
},live?{liveBuses:true}:{readBoard:sample}).catch(err=>{console.error(err);process.exitCode=1})
