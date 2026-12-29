'use strict'
// A full, intentionally slow, browser-to-browser backup check. Only synthetic
// messages are used. Optionally supply a trusted older web bundle for migration.
const assert=require('node:assert/strict')
const fs=require('node:fs/promises')
const {randomUUID}=require('node:crypto')
const {run}=require('./browser-kit.cjs')
const previous=process.env.BASELINE_WEB

async function digest(page){
 return page.evaluate(async()=>{
  const read=req=>new Promise((resolve,reject)=>{
   req.onsuccess=()=>resolve(req.result)
   req.onerror=()=>reject(req.error)
  })
  const db=await read(indexedDB.open('SUAT-One',1))
  const data=db.transaction('values').objectStore('values')
  const [mail,events]=await Promise.all(['importedMail','events'].map(key=>read(data.get(key))))
  db.close()
  // Input property order is immaterial, message order and all values matter.
  const canonical=o=>Array.isArray(o)?o.map(canonical):o&&typeof o==='object'?
   Object.fromEntries(Object.keys(o).sort().map(k=>[k,canonical(o[k])])):o
  const bytes=new TextEncoder().encode(JSON.stringify(canonical([mail||[],events||[]])))
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)))
  return {mails:mail?.length||0,events:events?.length||0,hash}
 })
}

async function exercise(create,n,fromOld=false,toOld=false){
 const a=await create(1440),b=await create(390)
 const phrase=randomUUID()
 let download
 try{
  for(const ui of [a,b])ui.p.setDefaultTimeout(90000)
  if(fromOld||toOld)await (fromOld?a:b).p.route('**/one.js',route=>route.fulfill({path:previous,contentType:'text/javascript'}))
  const payload=Buffer.from(JSON.stringify(Array.from({length:n},(_,i)=>({
   messageId:'m'+i+'@test.invalid',senderEmail:'news@test.invalid',subject:'校内讲座 '+i,
   body:'模拟测试',date:'2026-12-29T04:00:00Z'
  }))))
  await a.go('inbox/mail')
  if(n){
   await a.click('mailImport')
   await a.top().locator('[name=files]').setInputFiles({name:'sample.json',buffer:payload,mimeType:'application/json'})
   await a.send('letters')
   await a.inModal('confirmLetters').waitFor()
   assert.equal(await a.top().evaluate(el=>el.rows.length),n)
   await a.choose('confirmLetters')
   await a.noDialog()
  }
  await a.go('me/settings')
  await a.click('backup')
  if(n)await a.top().locator('[name=mail]').check()
  await a.fill('secret',phrase);await a.fill('repeat',phrase)
  ;[download]=await Promise.all([a.p.waitForEvent('download'),a.send('backup')])
  const source=await digest(a.p)
  assert.equal(source.mails,n)
  const file=await fs.readFile(await download.path())
  assert(!file.includes(Buffer.from('news@test.invalid')))
  await b.go('me/settings')
  await b.click('restore')
  await b.top().locator('[name=backupFile]').setInputFiles({name:'fixture.suat',buffer:file,mimeType:'application/octet-stream'})
  await b.fill('secret',phrase);await b.send('restore')
  await b.p.waitForFunction(()=>document.querySelector('dialog[open] .error:not([hidden]), dialog[open] [data-replace]'))
  assert.equal(await b.top().locator('[data-replace]').count(),1,'Missing preview')
  assert.equal((await digest(b.p)).mails,0,'Preview wrote into target')
  await b.top().locator('[data-replace]').click()
  await b.noDialog()
  await b.p.reload({waitUntil:'domcontentloaded'})
  await b.p.locator('main h1').waitFor()
  assert.deepEqual(await digest(b.p),source)
  assert.deepEqual([...a.errors,...b.errors],[])
  console.log(fromOld?'older → current':toOld?'current → older':'current → current',n,file.length,'bytes, identical after reload')
 }finally{
  await download?.delete()
  await b.p.context().close();await a.p.context().close()
 }
}
run(async({create})=>{
 for(const n of [0,1,60,30000,30001])await exercise(create,n)
 if(previous){
  await exercise(create,30001,true)
  // The older client cannot restore more than 30,000 messages.
  for(const n of [60,30000])await exercise(create,n,false,true)
 }
}).catch(e=>{console.error(e);process.exitCode=1})
