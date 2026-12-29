'use strict'
const {run}=require('./browser-kit.cjs')
const {table,school,grade,exam,term,records}=require('./academic-fixture.cjs')
const {academicPages}=require('../server/official.cjs')
const fs=require('node:fs/promises'),assert=require('node:assert/strict')
const rooms=term+table(['学号','姓名','授课校区','日期时间地点人员'],['PRIVATE-UNUSED','PRIVATE-STUDENT','光明校区','1~3周 星期一 1~2节 天权2-104'])
const rows={courses:term,exams:exam,grades:grade,rooms}
async function readFixture(reader,kind){
 const url=kind==='rooms'?school+'/student/for-std/lesson-search':kind==='login'?school+'/login':academicPages[kind]
 await reader.goto(url)
 // A fresh script is limited to the same synthetic document. Browser routes
 // below fulfill every school request locally, including the print view.
 const payload=await reader.evaluate(()=>window.DailyAcademic.read())
 assert(!JSON.stringify(payload).includes('PRIVATE-'))
 if(kind==='login'){assert.equal(payload.issue,'login');return}
 assert.equal(payload.mode,kind)
 assert(payload.rows.length>1)
 return payload
}
async function test({create,browser}){
 const reader=await browser.newPage({viewport:{width:390,height:844}})
 const js=await fs.readFile('mobile/assets/academic-reader.js','utf8')
 await reader.addInitScript({content:js+'\nwindow.DailyAcademic=DailyAcademic;'})
 const visited=[]
 await reader.route('**/*',route=>{
  const url=new URL(route.request().url())
  if(url.origin!==school||route.request().method()!=='GET')return route.abort()
  visited.push(url.pathname)
  if(url.pathname==='/student/for-std/course-table/semester/5/print-data')return route.fulfill({json:records})
  const kind=Object.keys(academicPages).find(k=>academicPages[k]===url.href)
  const body=rows[kind]||(url.pathname.endsWith('/lesson-search')?rows.rooms:'<input type=password>')
  return route.fulfill({contentType:'text/html; charset=utf-8',body})
 })
 const ui=await create(390),{p,go,click,choose,top,noDialog,close,errors}=ui
 const signIn=async kind=>{
  await go('study/week?link=education')
  await choose('openSchool',kind)
  assert.equal(await p.evaluate(()=>window.picked),kind)
  const result=await readFixture(reader,kind)
  await p.evaluate(result=>window.suatPhone({type:'education',result}),result)
  if(kind==='rooms')await top().locator('[data-yes]').click()
  await top().locator('[data-act=commitImport]').waitFor()
  assert.doesNotMatch(await top().innerText(),/PRIVATE-/)
  assert.deepEqual(await ui.inspect('phone preview '+kind),[])
 }
 try{
  await readFixture(reader,'login')
  assert.deepEqual(visited,['/login'])
  await p.addInitScript(()=>{
   window.SUAT_NATIVE=true;window.SUAT_PWA=true
   window.DailyChannel={postMessage:s=>{
    const m=JSON.parse(s)
    if(m.type==='education')window.picked=m.kind
    if(m.type==='home')window.homes=(window.homes||0)+1
    if(m.type==='data')window.summary=m
    if(m.type==='document')window.exportResult={size:m.content.length,name:m.name}
   }}
  })
  await signIn('courses')
  assert.match(await top().innerText(),/2026-09-02/)
  await choose('cancelAcademicPreview')
  await noDialog()
  assert.equal(await p.evaluate(()=>window.summary.events.length),0)
  await signIn('courses')
  await choose('commitImport');await noDialog()
  await p.waitForFunction(()=>window.summary.events.length===2)
  for(const kind of ['grades','rooms','exams']){
   await signIn(kind)
   if(kind==='grades'){
    assert.match(await top().innerText(),/安全测试样例/)
    assert.match(await top().innerText(),/成绩待公布样例/)
    assert.match(await top().innerText(),/待出分/)
    if(process.env.SHOTS)await ui.screenshot('phone-grades')
   }
   await close()
   await noDialog()
  }
  assert.equal(await p.evaluate(()=>window.summary.grades.length),0)
  await go('inbox/subscriptions')
  await click('interests')
  await top().locator('[name=keywords]').fill('先行书院')
  await p.evaluate(()=>{void window.suatPhone({type:'back'})})
  await top().getByText('放弃未保存的修改？').waitFor()
  await close()
  assert.equal(await top().locator('[name=keywords]').inputValue(),'先行书院')
  await p.evaluate(()=>{void window.suatPhone({type:'dismiss'})})
  await top().locator('[data-yes]').click()
  await noDialog()
  await p.waitForFunction(()=>window.homes===1)
  await click('interests')
  assert.notEqual(await top().locator('[name=keywords]').inputValue(),'先行书院')
  await p.evaluate(()=>window.suatPhone({type:'dismiss'}))
  await noDialog()
  assert.equal(await p.evaluate(()=>window.homes),2)
  await p.evaluate(()=>window.suatPhone({type:'route',route:'study/week',action:'term',serial:91}))
  await top().locator('form[data-form=termEditor]').waitFor()
  await close();await noDialog()
  await go('me/settings')
  await click('backup')
  await top().locator('[name=encrypt]').uncheck()
  await ui.send('backup');await noDialog()
  const sent=await p.evaluate(()=>window.exportResult)
  assert(sent.size>100&&sent.name.endsWith('.json'))
  assert.doesNotMatch(await p.locator('body').innerText(),/备份已生成|文件已导出/)
  await p.evaluate(()=>window.suatPhone({type:'notify',message:'文件已导出'}))
  await p.getByText('文件已导出',{exact:true}).waitFor()
  const seen=[]
  await p.route('**/__public/*',route=>{
   const id=new URL(route.request().url()).pathname.split('/').at(-1)
   const h=route.request().headers()
   assert.equal(h['x-daily-reader'],'1')
   assert(!h.cookie&&!h.authorization&&!h.referer)
   seen.push(id)
   return route.fulfill({status:200,contentType:'application/octet-stream',body:'<ul><li><a href="/info/1009/3533.htm">校园消息测试样例</a> 2026-12-25</li></ul>'})
  })
  await go('inbox/news')
  await click('phoneNews')
  await top().getByText(/无需登录，无需连接电脑/).first().waitFor()
  assert.deepEqual(await ui.inspect('phone reader'),[])
  if(process.env.SHOTS)await ui.screenshot('phone-news')
  await choose('pullFeeds')
  await p.waitForFunction(()=>window.summary.newsStatus.includes('正在检查'))
  await p.evaluate(()=>window.suatPhone({type:'foreground',shown:false,active:false}))
  await p.waitForFunction(()=>!window.summary.newsStatus.includes('正在检查'))
  const n=seen.length
  assert(n>0&&n<82)
  await p.evaluate(()=>window.suatPhone({type:'foreground',shown:false,active:true}))
  await p.waitForTimeout(1500)
  assert.equal(seen.length,n)
  await p.evaluate(()=>window.suatPhone({type:'refresh',news:true})).catch(e=>{throw e})
  await p.waitForFunction(()=>window.summary.newsStatus.includes('个来源'))
  assert.equal(new Set(seen.filter(s=>!s.startsWith('daily-'))).size,82)
  assert.equal(new Set(seen.filter(s=>s.startsWith('daily-'))).size,4)
  await click('phoneNews')
  await top().locator('[data-retry-sources] button').first().waitFor()
  assert.deepEqual(await ui.inspect('limited retry'),[])
  await close()
  await p.reload()
  await p.waitForFunction(()=>window.summary?.newsStatus?.includes('个来源'))
  assert.equal(await p.evaluate(()=>window.summary.events.length),2)
  assert.deepEqual(errors,[])
  console.log('PASS signed phone tools + JW fixtures (4 modes), canceled grade preview, foreground public refresh, cache restart')
 }finally{await p.close();await reader.close()}
}
run(test).catch(e=>{console.error(e);process.exitCode=1})

