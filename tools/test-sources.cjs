'use strict'
const {run,sampleMail}=require('./browser-kit.cjs')
const assert=require('node:assert/strict')
const paths={mail:'inbox/mail',news:'inbox/news',accounts:'inbox/briefs',status:'inbox/mail',weather:'home'}
const errors=p=>p.locator('[data-failure]')
async function check(ui,failure){
 const {p,go}=ui
 const requests=[]
 let failing=false,revoke=false
 await p.route(/\/api\/(status|news|mail|accounts|weather)(\?|$)/,async r=>{
  const name=new URL(r.request().url()).pathname.split('/').pop()
  requests.push(name)
  if(failing&&name===failure)return r.fulfill({status:503,json:{error:'synthetic failure'}})
  if(name==='mail')return r.fulfill({json:{rev:revoke?2:1,items:revoke?[]:[sampleMail]}})
  if(name==='status'){
   const response=await r.fetch(),data=await response.json()
   data.mail.rev=revoke?2:1
   Object.assign(data.mail.imap,{active:!revoke,connected:!revoke,count:revoke?0:1})
   return r.fulfill({response,json:data})
  }
  return r.fallback()
 })
 await p.addInitScript(()=>{
  window.reported=[]
  addEventListener('suat-data',e=>window.reported.push(e.detail))
 })
 await go('inbox/mail')
 await p.waitForFunction(()=>window.reported.includes('connect'))
 await ui.main('letter').waitFor()
 assert.equal(await errors(p).count(),0)
 failing=true
 const refresh=()=>p.evaluate(()=>{window.reported=[];document.dispatchEvent(new Event('visibilitychange'))})
 if(failure==='weather'){
  await go('home')
  await p.evaluate(()=>dispatchEvent(new Event('online')))
 }else await refresh()
 await p.waitForFunction(failure=>window.reported.includes(failure==='status'?'offline':'sources'),failure)
 await p.waitForFunction(()=>window.reported.some(s=>['offline','status','sync','mail','connect'].includes(s)))
 if(failure!=='weather'){
  assert.equal(await p.locator('#imap-status').count(),failure==='status'?0:1)
  if(failure!=='status'){
   await ui.main('letter').waitFor()
   assert.equal(await p.evaluate(()=>window.reported.includes('offline')),false)
  }
 }
 await go(paths[failure])
 await p.locator('[data-failure="'+failure+'"]').waitFor()
 assert.equal(await errors(p).count(),1)
 if(failure==='mail'){
  revoke=true
  await refresh()
  await p.waitForFunction(()=>window.reported.includes('mail'))
  assert.equal(await ui.main('letter').count(),0,'explicit disconnect removes the cached server message')
 }
 failing=false
 requests.length=0
 await p.locator('[data-failure="'+failure+'"] [data-act=retrySource]').click()
 await errors(p).waitFor({state:'hidden'})
 assert(requests.includes(failure))
 await go('inbox/mail')
 await p.locator('#imap-status').waitFor()
 if(!revoke)await ui.main('letter').waitFor()
 assert.deepEqual(ui.errors.filter(s=>!s.includes('503')),[])
 console.log(failure,'isolated failure, retry, recovery passed')
 await p.context().close()
}
async function versions({p,go,errors}){
 let mismatch=true
 await p.route('**/api/status',async r=>{
  const response=await r.fetch(),data=await response.json()
  assert.match(data.build,/^[a-f0-9]{12}$/)
  if(mismatch)data.build='000000000000'
  return r.fulfill({response,json:data})
 })
 await go('me/settings')
 const banner=p.locator('[data-version]')
 await banner.waitFor()
 assert.match(await banner.textContent(),/000000000000/)
 mismatch=false
 await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
 await banner.waitFor({state:'detached'})
 assert.deepEqual(errors,[])
 await p.context().close()
 console.log('same version, stale service build, recovery passed')
}
run(async({create})=>{
 await versions(await create(390))
 for(const k of Object.keys(paths))await check(await create(390),k)
}).catch(error=>{console.error(error);process.exitCode=1})
