'use strict'
const assert=require('node:assert/strict')
const {run,day}=require('./browser-kit.cjs')

async function read(page,key){
 return page.evaluate(async key=>{
  const read=r=>new Promise((resolve,reject)=>{r.onerror=()=>reject(r.error);r.onsuccess=()=>resolve(r.result)})
  const db=await read(indexedDB.open('SUAT-One',1))
  try{return await read(db.transaction('values').objectStore('values').get(key))}
  finally{db.close()}
 },key)
}
const top=p=>p.locator('dialog[open]').last()
const act=(p,name)=>top(p).locator('[data-act="'+name+'"]').first().click()
const save=p=>top(p).locator('[type=submit]').first().click()
const yes=p=>top(p).locator('[data-yes]').click()
const idle=p=>p.waitForFunction(()=>!document.querySelector('dialog[open]'))
const field=(p,k)=>top(p).locator('[name="'+k+'"]')
const setFailure=(p,on)=>p.evaluate(on=>window.failWrite=on,on)
async function edit(p,title){
 await p.bringToFront()
 await p.locator('main [data-act=event]').filter({hasText:title}).first().click()
 await act(p,'editEvent')
 await field(p,'title').waitFor()
}
async function exercise(ui,fileMode){
 const {p,go,origin,width,click,fill,send,noDialog,errors}=ui
 p.setDefaultTimeout(15000)
 await p.addInitScript(()=>{
  const tx=IDBDatabase.prototype.transaction
  IDBDatabase.prototype.transaction=function(...args){
   if(window.failWrite&&args[1]==='readwrite')throw new DOMException('quota simulation','QuotaExceededError')
   return tx.apply(this,args)
  }
 })
 await go('study/agenda')
 await click('new')
 await fill('title','不可丢失的草稿')
 const draft=()=>p.locator('dialog[data-discard][open]')
 for(const leave of [()=>p.keyboard.press('Escape'),()=>act(p,'close'),()=>p.mouse.click(1,1),()=>p.evaluate(()=>{location.hash='#inbox/mail'})]){
  await leave()
  await draft().waitFor()
  await act(p,'close')
  await draft().waitFor({state:'detached'})
  assert.equal(await field(p,'title').inputValue(),'不可丢失的草稿')
  assert.equal(new URL(p.url()).hash,'#study/agenda')
 }
 await fill('title','');await p.keyboard.press('Escape');await noDialog()
 await click('new');await fill('title','小组会议');await fill('date',day())
 await send('eventEditor');await noDialog()
 await go('me/settings');await click('profileEdit')
 await fill('name','合成示例');await setFailure(p,true);await send('profileEdit')
 await top(p).locator('.error').filter({hasText:'未保存'}).waitFor()
 assert.equal(await field(p,'name').inputValue(),'合成示例')
 assert.notEqual((await read(p,'profile'))?.name,'合成示例')
 assert.doesNotMatch(await p.locator('#announcer').innerText(),/已更新/)
 await setFailure(p,false);await send('profileEdit');await noDialog()
 assert.equal((await read(p,'profile')).name,'合成示例')
 await go('study/agenda')
 await setFailure(p,true)
 await click('event');await act(p,'deleteOne');await yes(p)
 await p.locator('#announcer').filter({hasText:'未保存'}).waitFor()
 assert.equal((await read(p,'events')).length,1)
 await act(p,'close');await noDialog()
 await click('finish')
 await p.waitForTimeout(100)
 assert.equal((await read(p,'events'))[0].done,false)
 await setFailure(p,false)
 await click('finish');await p.locator('[data-act=undoEvent]').click()
 await p.locator('#announcer').getByText('已撤销').waitFor()
 assert.equal((await read(p,'events'))[0].done,false)
 await click('event');await act(p,'deleteOne');await yes(p);await noDialog()
 assert.equal((await read(p,'events')).length,0)
 await p.locator('[data-act=undoEvent]').click()
 await p.locator('main').getByText('小组会议',{exact:true}).first().waitFor()
 if(!fileMode){
  const b=await p.context().newPage()
  b.setDefaultTimeout(15000)
  b.on('pageerror',e=>errors.push(e.message))
  await b.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort())
  await b.goto(origin+'#study/agenda',{waitUntil:'domcontentloaded'})
  let old='小组会议'
  for(const [first,last] of [[p,b],[b,p]]){
   const title=first===p?'甲的标题':'乙的标题',place=first===p?'乙的地点':'甲的地点'
   await edit(first,old);await field(first,'title').fill(title)
   await edit(last,old);await field(last,'location').fill(place)
   await first.bringToFront();await save(first);await idle(first)
   await last.bringToFront();await save(last);await idle(last)
   const [e]=await read(last,'events')
   assert.equal(e.title,title);assert.equal(e.location,place)
   old=title
  }
  await edit(p,old);await field(p,'title').fill('保留的标题')
  await edit(b,old);await field(b,'title').fill('另一标题')
  await save(b);await idle(b);await p.bringToFront();await save(p)
  await top(p).locator('[value=here]').check();await save(p);await noDialog()
  assert.equal((await read(p,'events'))[0].title,'保留的标题')
  await edit(p,'保留的标题');await fill('title','另存副本')
  await b.bringToFront()
  await b.locator('main [data-act=event]').filter({hasText:'保留的标题'}).first().click()
  await act(b,'deleteOne');await yes(b);await idle(b)
  await p.bringToFront();await save(p)
  await top(p).getByText('另存为新日程',{exact:true}).waitFor()
  assert.equal((await read(p,'events')).length,0)
  await yes(p);await noDialog()
  assert.equal((await read(p,'events'))[0].title,'另存副本')
  await b.close()
 }
 await p.reload({waitUntil:'domcontentloaded'})
 await p.locator('main h1').first().waitFor()
 assert.equal((await read(p,'events')).length,1)
 assert.deepEqual(errors,[])
 console.log(width,'discard / retry / undo'+(fileMode?'':' / concurrent edit and delete')+' verified')
 await p.context().close()
}
run(async({create,fileMode})=>{
 for(const w of (process.env.SIZES||'390 1440').split(' ').map(Number))await exercise(await create(w),fileMode)
}).catch(error=>{console.error(error);process.exitCode=1})
