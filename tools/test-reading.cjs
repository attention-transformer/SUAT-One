'use strict'
const {run,day,sampleMail}=require('./browser-kit.cjs')
const assert=require('node:assert/strict')

const lists={
 campusQuery:['campus/services','campus/places','campus/handbook'],
 exploreQuery:['explore/events','explore/mentors','explore/papers','explore/labs','explore/clubs'],
 boardQuery:['explore/board'],leadQuery:['explore/trail'],
 newsQuery:['inbox/news','inbox/briefs','inbox/subscriptions'],
 savedQuery:['me/saved'],sourceQuery:['me/sources'],mailQuery:['inbox/mail']
}
async function filters(ui){
 const {p,go}=ui
 for(const [name,routes] of Object.entries(lists))for(const route of routes){
  await go(route)
  const field=p.locator('main input[name="'+name+'"]')
  const ok=await field.evaluate(el=>{
   const list=document.querySelector('#mail-results,[data-results=list]')
   if(!list)return 'list missing'
   const original=list.innerHTML
   el.focus()
   el.dispatchEvent(new Event('compositionstart',{bubbles:true}))
   el.value='图书自习'
   el.setSelectionRange(1,2)
   el.dispatchEvent(new Event('input',{bubbles:true}))
   if(!el.isConnected||list.innerHTML!==original)return 'early edit'
   el.dispatchEvent(new Event('compositionend',{bubbles:true}))
   if(document.activeElement!==el||el.selectionStart!==1||el.selectionEnd!==2||!list.isConnected)return 'caret moved'
   const filtered=list.innerHTML
   el.value=''
   el.dispatchEvent(new Event('input',{bubbles:true}))
   if(el!==document.activeElement||list.innerHTML!==original)return 'reset mismatch'
   if((location.hash.includes('campus/')||location.hash.endsWith('/mail')||location.hash.endsWith('/news'))&&filtered===original)return 'no changes'
   return true
  })
  assert.equal(ok,true,route+' '+ok)
 }
 assert.deepEqual(ui.errors,[])
}
async function reading(ui){
 const {p,go}=ui
 let count=26
 await p.route('**/api/status',async r=>{
  const response=await r.fetch(),data=await response.json()
  data.mail.rev=count
  Object.assign(data.mail.imap,{active:!!count,connected:!!count,count})
  await r.fulfill({response,json:data})
 })
 await p.route('**/api/mail',r=>r.fulfill({json:{rev:count,items:Array.from({length:count},(_,i)=>({
  ...sampleMail,messageId:'mail'+i+'@example.invalid',subject:'自习讲座 '+i,date:day(i-26)+'T05:00:00Z'
 }))}}))
 await go('inbox/mail')
 await ui.main('letter').waitFor()
 await filters(ui)
 const refresh=()=>p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
 await p.evaluate(()=>{document.activeElement.blur();scrollTo(0,900)})
 const row=p.locator('main [data-act=letter]').nth(10)
 const pos=async()=>row.evaluate(b=>[b.dataset.id,b.getBoundingClientRect().top])
 const before=await pos()
 count++
 await refresh()
 const pending=p.locator('#pending-update')
 await pending.getByText(/新增 1 封邮件/).waitFor()
 assert.deepEqual(await pos(),before)
 await pending.locator('[data-act=readUpdates]').click()
 await p.locator('main').getByText('自习讲座 26',{exact:true}).waitFor()
 await ui.click('letter')
 await ui.top().locator('.letter-text').waitFor()
 count=0
 await refresh()
 await ui.noDialog()
 assert.equal(await p.locator('main [data-act=letter]').count(),0)
 assert.equal(await p.locator('.letter-text').count(),0)
 await go('study/rooms')
 assert(await p.locator('main a[href="https://lib-booking.suat-sz.edu.cn/"]').first().isVisible())
 await ui.click('studySpaces','书院')
 const info=await ui.top().innerText()
 for(const college of ['先行','曙光','袁庚'])assert(info.includes(college+'书院'),college)
 await ui.close()
 await ui.click('import')
 const checked=ui.top().locator('[name=termVerified]')
 await checked.check()
 await ui.fill('first','2027-02-22')
 await ui.top().locator('[name=last]').focus()
 assert.equal(await checked.isChecked(),false)
 await ui.close()
 assert.deepEqual(ui.errors,[])
 console.log(ui.width,'16 search routes, IME, caret, reading position, consent withdrawal, spaces and date change passed')
 await p.context().close()
}
run(async({create})=>{for(const width of [390,1440])await reading(await create(width))}).catch(e=>{console.error(e);process.exitCode=1})
