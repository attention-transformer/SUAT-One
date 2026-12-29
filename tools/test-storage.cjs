'use strict'
const {run,day,caseRoot}=require('./browser-kit.cjs')
const path=require('node:path'),fs=require('node:fs/promises'),assert=require('node:assert/strict')
// Isolated browser contexts only. A quota fault is injected into the synthetic test profile.
async function add(p,title){
 await p.locator('main [data-act="new"]').first().click()
 const form=p.locator('dialog[open] form[data-form="eventEditor"]')
 await form.locator('[name=title]').fill(title)
 await form.locator('[name=date]').fill(day())
 await form.locator('button[type=submit]').click()
 await p.locator('dialog[open]').waitFor({state:'hidden'})
 await p.locator('main').getByText(title,{exact:true}).first().waitFor()
}
async function backup(ui,title){
 const {p,fill,send,noDialog}=ui
 await p.locator('#storage-alert [data-act="backup"]').click()
 const tempSecret='test-only-password'
 await fill('secret',tempSecret);await fill('repeat',tempSecret)
 const [d]=await Promise.all([p.waitForEvent('download'),send('backup')])
 const file=path.join(caseRoot,'synthetic-restore-'+ui.width+'.bin')
 await d.saveAs(file);await d.delete();await noDialog()
 const {decodeBackup}=await import('../public/app/backup.mjs')
 const decoded=await decodeBackup(new Uint8Array(await fs.readFile(file)),tempSecret)
 assert(JSON.stringify(decoded).includes(title),'recovery backup includes draft')
}
run(async({create,fileMode})=>{
 for(const width of (process.env.SIZES||'320 1440').split(' ').map(Number)){
  const ui=await create(width),{p,go,origin,screenshot,inspect,errors}=ui
  await p.addInitScript(()=>{
   const real=IDBDatabase.prototype.transaction
   IDBDatabase.prototype.transaction=function(...args){
    if(window.testQuota&&args[1]==='readwrite')throw new DOMException('Test quota','QuotaExceededError')
    return real.apply(this,args)
   }
  })
  await go('study/agenda')
  const alert=p.locator('#storage-alert'),retry=alert.locator('[data-act=retryStorage]')
  await add(p,'保留的原记录')
  await p.evaluate(()=>window.testQuota=true)
  await add(p,'保存遇到空间不足')
  await alert.getByText('重试保存').waitFor();await go('home')
  await alert.getByText('重试保存').waitFor()
  assert.deepEqual(await inspect('quota'),[])
  if(process.env.SHOTS==='yes')await screenshot('quota')
  await backup(ui,'保存遇到空间不足')
  await p.evaluate(()=>window.testQuota=false)
  await retry.click();await alert.waitFor({state:'hidden'})
  await p.reload()
  await p.locator('main').getByText('保存遇到空间不足',{exact:true}).first().waitFor()
  if(!fileMode){
   await go('study/agenda')
   const b=await p.context().newPage()
   b.setDefaultTimeout(6500)
   const extra=[]
   b.on('pageerror',e=>extra.push(e.message))
   await b.route('**/api/weather',r=>r.fulfill({json:{}}))
   await b.goto(origin+'#study/agenda')
   await b.locator('main').getByText('保留的原记录',{exact:true}).first().waitFor()
   await p.evaluate(()=>window.testQuota=true)
   await p.bringToFront();await add(p,'草稿甲')
   await alert.getByText('重试保存').waitFor()
   await b.bringToFront();await add(b,'另一标签页乙')
   await alert.getByText('处理冲突').waitFor()
   await p.locator('main').getByText('草稿甲',{exact:true}).first().waitFor()
   await p.evaluate(()=>window.testQuota=false)
   await p.bringToFront();await retry.click()
   await p.locator('dialog[open]').getByText('取消',{exact:true}).click()
   await ui.noDialog()
   assert.equal(await b.getByText('草稿甲',{exact:true}).count(),0)
   await backup(ui,'草稿甲')
   await retry.click();await p.locator('dialog[open] [data-yes]').click()
   await alert.waitFor({state:'hidden'})
   await b.locator('main').getByText('草稿甲',{exact:true}).first().waitFor()
   assert.equal(await b.getByText('另一标签页乙',{exact:true}).count(),0)
   assert.deepEqual(extra,[])
   await b.close()
  }
  assert.deepEqual(errors,[]);await p.context().close()
  const temp=await create(width)
  await temp.p.addInitScript(()=>{
   for(const k of ['indexedDB','localStorage'])Object.defineProperty(window,k,{configurable:true,get(){throw new DOMException('Blocked test profile','SecurityError')}})
  })
  await temp.go('home')
  await temp.p.locator('#storage-alert').getByText(/未开放存储/).waitFor()
  await add(temp.p,'仅在本页保存')
  assert.equal(await temp.p.locator('#storage-alert [data-act=retryStorage]').count(),0)
  await backup(temp,'仅在本页保存')
  assert.deepEqual(temp.errors,[]);await temp.p.context().close()
  console.log(width,'storage quota, retry, export, blocked storage'+(fileMode?'':' and two-tab conflict')+' passed')
 }
}).catch(e=>{console.error(e);process.exitCode=1})

