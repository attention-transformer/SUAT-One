'use strict'
// Two isolated browser profiles, a throwaway service, no personal data or network.
const path=require('node:path'),os=require('node:os'),fs=require('node:fs/promises'),assert=require('node:assert/strict')
const {run,day}=require('./browser-kit.cjs')
const {hub}=require('../server/hub.cjs')
const yes=ui=>ui.top().locator('[data-yes]').click()
const shot=async(ui,name)=>{
 assert.deepEqual(await ui.inspect(name),[])
 if(process.env.SHOTS==='yes')await ui.screenshot(name)
}
async function event(ui,name,time){
 await ui.go('study/agenda');await ui.click('new')
 await ui.fill('title',name);await ui.change('kind','课程')
 await ui.fill('date',day());await ui.fill('start',time);await ui.fill('end',time.slice(0,2)+':45')
 await ui.send('eventEditor');await ui.noDialog()
}
async function edit(ui,from,to){
 await ui.go('study/agenda')
 await ui.p.getByText(from,{exact:true}).first().click()
 await ui.choose('editEvent');await ui.fill('title',to);await ui.send('eventEditor');await ui.noDialog()
}
async function pair(a,b,server,url){
 await a.go('me/connect');await a.click('createSpace')
 await a.fill('origin',url);await a.fill('invite',server.invite())
 await a.send('newSpace');await yes(a)
 const qr=a.top().locator('img.sync-qr')
 await qr.waitFor()
 const src=await qr.getAttribute('src')
 await a.close()
 await b.go('me/connect')
 await shot(b,'devices')
 await b.click('pairSpace')
 await b.top().locator('[name=qr]').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:Buffer.from(src.split(',')[1],'base64')})
 await b.send('pairSpace');await yes(b)
 await b.top().locator('[data-form=decideSync]').waitFor()
 await b.top().locator('[name=accept]').check()
 await b.send('decideSync');await b.noDialog()
 await b.p.getByText(/版本 2$/).first().waitFor()
 await a.click('syncSpace')
 await a.p.getByText(/版本 2$/).first().waitFor()
}
async function test({create}){
 const base=await fs.mkdtemp(path.join(os.tmpdir(),'suat-quiet-hub-'))
 const server=hub({base,updates:false})
 const url=await server.listen()
 const a=await create(1366),b=await create(390)
 try{
  for(const u of [a,b]){
   u.p.setDefaultTimeout(10000)
   await u.p.route(url+'/**',route=>route.continue())
  }
  await event(a,'大学物理','09:00')
  await event(b,'生物化学','14:00')
  await pair(a,b,server,url)
  await shot(a,'paired')
  await b.p.reload()
  await b.p.getByText(/版本 2$/).first().waitFor()
  await b.click('toggleSpace');await b.p.getByText('恢复同步',{exact:true}).waitFor()
  await edit(a,'大学物理','大学物理实验 A')
  await edit(b,'大学物理','大学物理实验 B')
  await a.go('me/connect')
  await a.click('syncSpace');await a.p.getByText(/版本 3$/).first().waitFor()
  await b.go('me/connect');await b.click('toggleSpace')
  await b.main('fixSpace').waitFor()
  await b.click('fixSpace')
  await b.top().locator('[value=local]').check()
  await b.top().locator('[name=accept]').check()
  await shot(b,'sync-conflict')
  await b.send('decideSync');await b.noDialog()
  await a.click('syncSpace');await a.p.getByText(/版本 4$/).first().waitFor()
  await a.go('study/agenda');await a.expect('main',/大学物理实验 B/);await a.expect('main',/生物化学/)
  const expectedOffline=[]
  const offlineStart=b.errors.length
  b.p.on('requestfailed',req=>{
   if(req.failure()?.errorText==='net::ERR_INTERNET_DISCONNECTED')expectedOffline.push(new URL(req.url()).pathname)
  })
  await b.p.context().setOffline(true)
  await b.p.waitForFunction(()=>!navigator.onLine)
  // The cached app keeps its loaded screen and local database.
  await event(b,'离线记录','19:00')
  await b.p.waitForTimeout(200)
  const during=b.errors.splice(offlineStart)
  assert(during.every(line=>line==='console Failed to load resource: net::ERR_INTERNET_DISCONNECTED'))
  assert(during.length<=expectedOffline.length)
  if(during.length)console.log('Offline simulation interrupted',expectedOffline)
  await b.p.context().setOffline(false)
  await b.p.waitForFunction(()=>navigator.onLine)
  await b.go('me/connect');await b.p.getByText(/版本 5$/).first().waitFor()
  await a.go('me/connect');await a.click('syncSpace')
  await a.p.getByText(/版本 5$/).first().waitFor()
  await a.go('study/agenda');await a.expect('main',/离线记录/)
  await a.go('me/connect')
  const advanced=a.p.locator('.service-advanced:not([open])>summary')
  if(await advanced.count())await advanced.click()
  await a.click('editHub');await a.fill('origin',url);await a.send('setGateway');await a.noDialog()
  await a.expect('.sync-public',/只提供公开消息/)
  await a.p.locator('.sync-private summary').click()
  await a.click('deleteSpace');await yes(a);await a.main('createSpace').waitFor()
  await b.p.locator('.sync-private summary').click()
  await b.click('leaveSpace');await yes(b);await b.main('createSpace').waitFor()
  await b.go('study/agenda');await b.expect('main',/离线记录/)
  assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[])
  console.log('OK · invite, QR, two-way updates, conflict, reconnect, server deletion, local retention')
 }catch(e){
  for(const u of [a,b]){
   console.log(u.width,u.p.url(),u.errors)
   console.log((await u.p.locator('body').innerText()).slice(-320))
  }
  throw e
 }finally{await server.close();await fs.rm(base,{recursive:true,force:true})}
}
run(test).catch(e=>{console.error(e);process.exitCode=1})
