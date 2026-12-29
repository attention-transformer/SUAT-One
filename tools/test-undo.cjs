'use strict'
const {run}=require('./browser-kit.cjs')
const assert=require('node:assert/strict')
const undo=p=>p.locator('#announcer [data-act=undoLocal]').click()
const billRow=(page,title)=>page.locator('main [data-act=ledger]').filter({hasText:title})
async function addBill(p,note){
 await p.locator('main [data-act=ledger][data-id=""]').first().click()
 const sheet=p.locator('dialog[open]').last()
 await sheet.locator('[name=amount]').fill('32.19')
 await sheet.locator('[name=note]').fill(note)
 await sheet.locator('button[type=submit]').click()
 await billRow(p,note).waitFor()
}
async function exercise(ui){
 const {p,go,top,choose,noDialog,click,errors}=ui
 await go('campus/fresh')
 const box=p.locator('[name=checklistItem]').first()
 const preserved=await box.evaluate(el=>{
  el.click()
  const after=el.isConnected&&el.checked&&document.querySelector('.fresh-meter').value===1
  el.click()
  return after&&el.isConnected&&!el.checked&&document.querySelector('.fresh-meter').value===0
 })
 assert(preserved,'check in place')
 await go('inbox/news')
 const star=p.locator('main [data-act=star][data-id^="news:"]').first()
 const key=await star.getAttribute('data-id')
 await star.click()
 await p.locator('#announcer').getByText('已存入收藏').waitFor()
 await go('me/saved')
 await click('star',key)
 await undo(p)
 await ui.main('star',key).waitFor()
 await p.reload()
 await ui.main('star',key).waitFor()
 await go('campus/life')
 const remove=async()=>{
  await billRow(p,'午餐演练').click()
  await choose('deleteBill')
  await top().locator('[data-yes]').click()
  await noDialog()
  await billRow(p,'午餐演练').waitFor({state:'detached'})
 }
 await addBill(p,'午餐演练')
 await remove()
 await undo(p)
 await billRow(p,'午餐演练').waitFor()
 assert.match(await p.locator('.ledger-summary').innerText(),/32\.19/)
 await p.reload()
 await billRow(p,'午餐演练').waitFor()
 const other=await p.context().newPage()
 await other.goto(p.url())
 await billRow(other,'午餐演练').waitFor()
 await p.bringToFront();await remove()
 await other.bringToFront()
 await billRow(other,'午餐演练').waitFor({state:'detached'})
 await addBill(other,'另一页记账')
 await p.bringToFront()
 await billRow(p,'另一页记账').waitFor()
 await undo(p)
 await p.locator('#announcer').getByText(/记录已变化/).waitFor()
 await p.reload()
 await billRow(p,'另一页记账').waitFor()
 assert.equal(await billRow(p,'午餐演练').count(),0)
 assert.deepEqual(errors,[])
 console.log(ui.width,'rapid checks, atomic saved article, undo and stale undo guard passed')
 await p.context().close()
}
// Hold the database lock in a different page. Reload immediately after
// changing multiple tasks, without pausing to let the first write finish.
async function pendingChecks({p,go,origin,errors}){
 await go('campus/fresh')
 const guard=await p.context().newPage()
 try{
  await guard.goto(origin+'#home')
  await guard.locator('main h1').waitFor()
  await guard.evaluate(()=>new Promise((ok,no)=>{
   const r=indexedDB.open('SUAT-One',1)
   r.onsuccess=()=>{window.queueHolder=r.result;ok()}
   r.onerror=()=>no(r.error)
  }))
  const choices=p.locator('main [name=checklistItem]')
  const read=()=>choices.evaluateAll(xs=>xs.flatMap((el,i)=>el.checked?[i]:[]))
  const key='suat-one.v1.pending-checklist'
  await guard.evaluate(()=>new Promise((ok,no)=>{
   const tx=queueHolder.transaction('values','readwrite'),store=tx.objectStore('values'),start=performance.now()
   function hold(){store.get('@revisions').onsuccess=()=>{ok();if(performance.now()-start<350)hold()}}
   hold()
   tx.onabort=()=>no(tx.error)
  }))
  await choices.evaluateAll(items=>{for(const i of [0,1,0,2])items[i].click()})
  await p.reload()
  await choices.first().waitFor()
  assert.deepEqual(await read(),[1,2])
  assert.equal(await p.evaluate(k=>sessionStorage.getItem(k),key),null)
  await p.reload()
  await choices.first().waitFor()
  assert.deepEqual(await read(),[1,2])
  // A different window saved after this tab staged its intention. An
  // unrelated revision may not be overwritten even if values look familiar.
  await p.evaluate(k=>sessionStorage.setItem(k,JSON.stringify({rev:0,steps:[[],[0]]})),key)
  await p.reload()
  await p.locator('#storage-alert [data-act=retryStorage]').waitFor()
  assert.deepEqual(await read(),[0])
  const stored=await guard.evaluate(()=>new Promise((ok,no)=>{
   const r=queueHolder.transaction('values').objectStore('values').get('checklist')
   r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)
  }))
  assert.deepEqual(stored.slice().sort(),[1,2])
  assert.deepEqual(errors,[])
  console.log('Immediate reload, pending checklist, replay once and conflict protection passed')
 }finally{await p.context().close()}
}
run(async({create})=>{
 await pendingChecks(await create(390))
 for(const w of [390,1440])await exercise(await create(w))
}).catch(e=>{console.error(e);process.exitCode=1})
