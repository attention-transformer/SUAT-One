'use strict'
// All school and WeRead requests end at fixture routes in blank test profiles.
// Only the loopback app runs against the packaged code.
const {run}=require('./browser-kit.cjs')
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict')
const {academicPages}=require('../server/official.cjs')
const accounts=require('../public/data/accounts.json')
const {semester,table,school,grade,exam,term,records}=require('./academic-fixture.cjs')
const fromHome=process.env.TEST_JW_HOME==='1'
const log=[]
let campus,readerContext,observe,readCount=0,authExpired=false
const schoolDriver={
 visible:()=>!!campus?.pages().length,active:()=>!!campus?.pages().length,
 pages:()=>campus?.pages()||[],
 open:async()=>schoolDriver.pages()[0]||schoolDriver.openAcademic(fromHome?'home':'courses'),
 async openAcademic(which){
  const p=await campus.newPage()
  observe(p)
  await p.goto(which==='home'?school+'/home/':academicPages[which])
  return p
 },
 close:async()=>{await campus?.close().catch(()=>{});campus=null}
}
let personal=false,started=false
const reader={
 active:()=>!!readerContext?.pages()?.length,visible:()=>personal&&started,
 async open(visible){
   if(visible)personal=true
   const p=readerContext.pages()[0]||await readerContext.newPage()
   await p.goto('https://weread.qq.com/')
   started=true
   return p
 },
 close:async()=>{personal=false;started=false;for(const p of readerContext?.pages()||[])await p.close().catch(()=>{})}
}
async function session(base){
 await run(async({create,browser,svc})=>{
  campus=await browser.newContext({serviceWorkers:'block'})
  observe=svc.school.observe
  readerContext=await browser.newContext({serviceWorkers:'block'})
  await campus.route('**/*',r=>{
   const u=new URL(r.request().url())
   log.push(r.request().method()+' '+u.pathname)
   if(u.origin!==school||r.request().method()!=='GET')return r.abort()
   const html=new Map([[school+'/home/','<meta charset=utf-8><h1>学生全部服务</h1>'],[academicPages.courses,term],[academicPages.exams,exam],[academicPages.grades,grade],[school+'/login','<input type=password>']]).get(u.href)
   if(u.pathname==='/student/for-std/lesson-search'){
    const where=u.searchParams.get('part')==='two'?'天权2-105':'天权2-104'
    const grid=table(['学号','姓名','授课校区','日期时间地点人员'],['PRIVATE-UNUSED','PRIVATE-STUDENT','光明校区','1~3周 星期一 1~2节 '+where])
    return r.fulfill({contentType:'text/html; charset=utf-8',body:term+grid})
   }
   if(html)return r.fulfill({contentType:'text/html; charset=utf-8',body:html})
   if(u.pathname==='/student/for-std/course-table/semester/5/print-data'&&u.searchParams.get('semesterId')==='5'&&u.searchParams.get('hasExperiment')==='true')return r.fulfill({json:records})
   return r.abort()
  })
  await readerContext.route('**/*',r=>{
   const u=new URL(r.request().url())
   if(u.origin!=='https://weread.qq.com'||r.request().method()!=='GET')return r.abort()
   const acct=accounts.find(a=>a.bookId===u.searchParams.get('bookId'))
   if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<p>Test only</p>'})
   if(acct&&u.pathname==='/api/mp/cover'){
    readCount++
    if(authExpired)return r.fulfill({json:{errCode:-2012}})
    return r.fulfill({json:{reviewId:acct.bookId+'_article_test_'+acct.id,title:'模拟推文 '+acct.name,publishTime:1798062000,other:'PRIVATE-CODE'}})
   }
   return r.abort()
  })
  const {go,p,choose,top,noDialog,inspect,errors,close,screenshot}=await create(390)
  p.setDefaultTimeout(12000)
  const yes=()=>top().locator('[data-yes]').click()
  const edu=async kind=>{
   await go('study/week?link=education')
   await choose('academicPreview',kind)
   await top().locator('[data-act=commitImport]').waitFor()
   assert.doesNotMatch(await top().innerText(),/PRIVATE-/)
  }
  await go('study/week?link=education')
  await choose('academicAction','open')
  if(fromHome)await top().getByText('教务首页',{exact:true}).waitFor()
  await choose('academicAction','sync')
  assert.equal(log.length,1,'no personal pages before consent')
  await yes()
  await top().locator('[data-act=academicPreview][data-id=grades]').waitFor()
  assert.deepEqual(svc.school.status().records.map(v=>v.count).sort(),[1,2,3])
  assert.deepEqual(log.map(l=>l.split(' ')[1]).sort(),[...(fromHome?['/home/']:[]),...Object.values(academicPages).map(v=>new URL(v).pathname),'/student/for-std/course-table/semester/5/print-data'].sort())
  assert.doesNotMatch(JSON.stringify(svc.school.status()),/PRIVATE-|测试样例/)
  assert.deepEqual(await inspect('education'),[])
  await screenshot('education-ready')
  await choose('academicPreview','courses')
  await top().locator('[data-act=commitImport]').waitFor()
  const text=await top().innerText()
  assert.match(text,/2026-09-02/);assert.match(text,/08:30/);assert.doesNotMatch(text,/PRIVATE-/)
  await choose('commitImport');await noDialog()
  await edu('courses')
  assert.ok(await top().locator('[data-act=commitImport]').isDisabled())
  await close()
  records.studentTableVms[0].activities[0].room='304'
  await go('study/week?link=education')
  await choose('academicAction','sync')
  await p.waitForTimeout(200)
  await svc.school.idle()
  await choose('academicPreview','courses')
  const remove=top().locator('[name=dropOld]')
  await remove.waitFor()
  assert(!await remove.isChecked())
  assert.match(await top().innerText(),/教室变更/)
  assert.deepEqual(await inspect('education-change'),[])
  if(process.env.SHOTS==='yes')await screenshot('education-change')
  await remove.check()
  assert.doesNotMatch(await top().innerText(),/重叠/)
  await choose('commitImport');await yes();await noDialog()
  await edu('courses')
  assert.equal(await top().locator('[name=dropOld]').count(),0)
  assert(await top().locator('[data-act=commitImport]').isDisabled())
  await close()
  await edu('grades')
  assert.match(await top().innerText(),/83/)
  assert.match(await top().innerText(),/2025-2026-2/)
  assert.match(await top().innerText(),/教务成绩样例甲/)
  assert.match(await top().innerText(),/成绩待公布样例/)
  assert.match(await top().innerText(),/待出分/)
  await choose('commitImport');await noDialog()
  await edu('exams')
  assert.match(await top().innerText(),/座位 16/)
  assert.match(await top().innerText(),/重叠/)
  await choose('commitImport');await yes();await noDialog()
  await go('study/week?link=education')
  // Open two selected pages of the same term. Only visible schedule columns should survive.
  for(const part of ['one','two']){
   const extra=await campus.newPage()
   observe(extra)
   await extra.goto(school+'/student/for-std/lesson-search?part='+part)
  }
  await choose('academicAction','sync')
  await top().locator('[data-act=academicPreview][data-id=rooms]').waitFor()
  const schedule=svc.school.get('rooms')
  assert.equal(schedule.files,2);assert.equal(schedule.rows.length,3)
  assert.equal(schedule.dates[7],'2026-09-02')
  assert.doesNotMatch(JSON.stringify(schedule),/PRIVATE-/)
  await choose('academicPreview','rooms')
  await top().getByText(/采用同学期的教务日期对照/).waitFor()
  await yes()
  await top().locator('[data-act=commitImport]').waitFor()
  assert.match(await top().innerText(),/2 个教学地点、4 个排课时段/)
  assert.doesNotMatch(await top().innerText(),/拟加入 0 项日程/)
  assert.match(await top().innerText(),/天权2-104/)
  await screenshot('room-calendar')
  await choose('commitImport');await noDialog()
  await go('study/rooms')
  await p.getByText(/2 个课次缺少唯一日期/).first().waitFor()
  await go('study/week?link=education')
  await choose('academicAction','toggle');await yes()
  await top().getByText('暂停自动刷新').waitFor()
  await campus.pages()[0].goto(school+'/login')
  await p.waitForFunction(()=>!document.querySelector('[data-act=academicPreview]'))
  assert(!svc.school.status().auto)
  assert.equal(svc.school.get('courses'),null)
  await choose('academicAction','close');await close()
  console.log('Pass: consent → term selection + rescheduling → duplicate / overlap → grade + exam → expiry')
  await go('inbox/briefs?link=accounts')
  await choose('mpAction','login')
  await top().locator('[data-act=mpAction][data-id=direct]:enabled').waitFor()
  await choose('mpAction','direct')
  assert.equal(readCount,0)
  await yes()
  await top().getByText(/读取成功 11 \/ 11/).waitFor({timeout:42000})
  assert.equal(readCount,11)
  assert.equal(svc.mp.items().filter(a=>a.channel==='reader').length,11)
  assert.doesNotMatch(JSON.stringify(svc.mp.items()),/PRIVATE-/)
  assert(!svc.mp.status().visible)
  await screenshot('accounts-ready')
  await choose('mpAction','pause')
  await top().locator('[data-act=mpAction][data-id=login]:enabled').waitFor()
  await p.waitForTimeout(1550)
  authExpired=true
  await choose('mpAction','login')
  await choose('mpAction','direct');await yes()
  await top().getByText(/定时直连已暂停/).waitFor()
  assert.equal(readCount,12)
  assert(!svc.mp.status().enabled)
  await choose('mpAction','pause')
  await close()
  assert.deepEqual(errors,[])
  console.log('Pass: reader approval → 11 distinct accounts → pause + expired session halts automatic sweep')
 },{base,browser:schoolDriver,reader})
}
;(async()=>{
 await fs.mkdir('work',{recursive:true})
 const base=await fs.mkdtemp(path.resolve('work/check-session-'))
 try{await session(base)}finally{await fs.rm(base,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1})
