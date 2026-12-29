'use strict'
const assert=require('node:assert/strict')
const path=require('node:path'),fs=require('node:fs/promises'),os=require('node:os')
const {chromium,webkit}=require('playwright-core')
const {hub}=require(process.env.HUB_ROOT?path.resolve(process.env.HUB_ROOT,'server/hub.cjs'):'../server/hub.cjs')
async function smoke(){
 const base=await fs.mkdtemp(path.join(os.tmpdir(),'suat-hosted-test-'))
 const root=process.env.HUB_ROOT?path.resolve(process.env.HUB_ROOT,'web'):path.resolve(process.env.MOBILE||'交付-2.0/深理日常-手机网页')
 const server=hub({base,root,updates:false,buses:false})
 const url=await server.listen()
 let browser
 try{
  const engine=process.env.ENGINE
  browser=await (engine==='webkit'?webkit.launch():chromium.launch({executablePath:process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe'}))
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'Asia/Shanghai'})
  const page=await ctx.newPage()
  const errors=[],calls=[]
  page.setDefaultTimeout(18000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(r.url().startsWith(url))calls.push(new URL(r.url()).pathname)})
  await page.route('**/*',route=>route.request().url().startsWith(url+'/')?route.continue():route.abort())
  await page.goto(url+'/#me/connect')
  await page.waitForFunction(()=>window.SUAT_HOSTED&&window.SUAT_PWA&&navigator.serviceWorker?.controller)
  await page.getByText('当前服务只提供公开消息。',{exact:true}).first().waitFor()
  await page.waitForFunction(()=>document.querySelector('main .sync-host')?.textContent===location.host)
  assert(calls.includes('/v2/campus')&&calls.includes('/v2/status'))
  assert(!calls.some(s=>s.startsWith('/api/')))
  await page.locator('[data-act=createSpace]').first().click()
  const form=page.locator('dialog[open] [data-form=newSpace]')
  await form.locator('input[name=origin]').fill(url)
  await form.locator('[name=invite]').fill(server.invite())
  await form.locator('button[type=submit]').click()
  await page.locator('dialog[open] [data-yes]').last().click()
  await page.locator('img.sync-qr').waitFor()
  await page.locator('dialog[open] [data-act=close]').last().click()
  assert(calls.includes('/v2/create'))
  const cache=await page.evaluate(async()=>{const urls=[];for(const k of await caches.keys())for(const r of await(await caches.open(k)).keys())urls.push(new URL(r.url).pathname);return urls})
  assert(cache.length>25&&!cache.some(x=>x.startsWith('/v2/')||x.startsWith('/api/')))
  assert.equal((await fetch(url+'/api/health')).status,404)
  assert.equal((await fetch(url+'/v2/status',{headers:{origin:'https://example.invalid'}})).status,403)
  assert.equal((await fetch(url+'/v2/education',{method:'POST'})).status,404)
  assert.equal((await fetch(url+'/server/hub.cjs')).status,404)
  // No replay of the API response or plaintext authorization through the SW.
  await server.close()
  await assert.rejects(fetch(url+'/v2/status',{signal:AbortSignal.timeout(4000)}))
  // Server-offline mode is a separate control for Windows WebKit. Keep the
  // strict simulated network outage as the default in both engines.
  const shutdownOnly=process.argv.includes('--origin-outage')
  if(!shutdownOnly){
   await ctx.setOffline(true)
   await page.waitForFunction(()=>!navigator.onLine)
  }
  await page.reload({waitUntil:'domcontentloaded'})
  await page.locator('main [data-act=syncSpace]').first().waitFor()
  assert(await page.evaluate(()=>window.SUAT_HOSTED))
  assert.deepEqual(errors,[])
  console.log('PASS hosted',engine||'chrome',cache.length,'packaged files, temporary invitation, reload with server down, no API cache',shutdownOnly?'origin outage only':'network offline too')
 }finally{await browser?.close();await server.close();await fs.rm(base,{recursive:true,force:true})}
}
smoke().catch(e=>{console.error(e);process.exitCode=1})
