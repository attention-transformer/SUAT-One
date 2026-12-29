'use strict'
const {chromium,webkit}=require('playwright-core'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises')
const assert=require('node:assert/strict')
async function main(){
 const root=path.resolve(process.env.MOBILE||'交付-2.0/深理日常-手机网页')
 const prefix='/test/app/'
 const found=[],errors=[]
 // A subdirectory tests relative boot, manifest and service worker paths.
 const server=http.createServer(async(req,res)=>{
  try{
   const {pathname}=new URL(req.url,'http://127.0.0.1')
   found.push(pathname)
   if(!pathname.startsWith(prefix))throw Error()
   const file=path.resolve(root,pathname.slice(prefix.length)||'index.html')
   if(!file.startsWith(root+path.sep))throw Error()
   const content=await fs.readFile(file)
   const mime={'.js':'text/javascript','.css':'text/css','.webmanifest':'application/manifest+json','.webp':'image/webp','.svg':'image/svg+xml','.html':'text/html','.png':'image/png'}
   res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(content)
  }catch{res.writeHead(404);res.end('Not found')}
 })
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const origin='http://127.0.0.1:'+server.address().port+prefix
 const engine=process.env.ENGINE==='webkit'?'webkit':'chrome'
 const browser=await (engine==='webkit'?webkit.launch():chromium.launch({executablePath:process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe'})).catch(e=>{server.close();throw e})
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,timezoneId:'Asia/Shanghai',serviceWorkers:'allow'})
  page.setDefaultTimeout(15000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('requestfailed',r=>errors.push('failed '+r.url().slice(0,140)))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,130))})
  await page.goto(origin+'#me/settings')
  await page.waitForFunction(()=>!!navigator.serviceWorker?.controller)
  await page.getByText('公开资料已缓存',{exact:false}).first().waitFor()
  assert.equal(await page.evaluate(()=>window.SUAT_PWA),true)
  const keys=await page.evaluate(async()=>Promise.all((await caches.keys()).map(async n=>(await (await caches.open(n)).keys()).map(r=>r.url))))
  assert.equal(keys.length,1);assert(keys[0].every(k=>k.startsWith(origin)&&!k.includes('/api/')&&!k.includes('?')))
  assert(!found.some(k=>k.includes('/api/')))
  assert(keys[0].length>=25)
  // A browser's service worker update job can bypass simulated network state. Stop the origin too.
  const stopped=new Promise(ok=>server.close(ok))
  server.closeAllConnections()
  await stopped
  await assert.rejects(fetch(origin,{signal:AbortSignal.timeout(2000)}),e=>e.cause?.code==='ECONNREFUSED')
  // Playwright's Windows WebKit offline toggle blocks requests before dispatch to
  // a service worker. Keep the HTTP origin down throughout. STRICT_OFFLINE=1
  // additionally exercises that toggle for full navigations on all engines.
  const split=engine==='webkit'&&process.env.STRICT_OFFLINE!=='1'
  await page.context().setOffline(true)
  await page.waitForFunction(()=>navigator.onLine===false)
  const before=found.length
  if(split)await page.evaluate(()=>{location.hash='study/agenda'})
  else await page.goto(origin+'index.html#study/agenda')
  await page.locator('main [data-act=new]').first().click()
  await page.locator('form[data-form=eventEditor] input[name=title]').fill('离线数据留存验证')
  await page.locator('form[data-form=eventEditor] button[type=submit]').click()
  await page.getByText('离线数据留存验证').first().waitFor({state:'visible'})
  assert.equal(await page.evaluate(()=>navigator.onLine),false)
  if(split){
   await page.context().setOffline(false)
   await page.goto(origin+'index.html#study/agenda')
   await page.getByText('离线数据留存验证').first().waitFor({state:'visible'})
  }
  await page.goto(origin+'#home')
  await page.reload()
  await page.getByText('离线数据留存验证').first().waitFor({state:'visible'})
  await page.evaluate(()=>document.fonts.ready)
  assert.equal(await page.evaluate(()=>[...document.images].filter(im=>im.complete&&!im.naturalWidth).length),0)
  await fs.mkdir('work/screens',{recursive:true})
  await page.screenshot({path:'work/screens/test-pwa-'+engine+'-390.png'})
  await page.goto(origin+'#campus/bus')
  await page.locator('[data-form=busFind]').waitFor()
  for(const route of ['study/week','inbox/news','campus/services','explore/mentors','me/settings']){
   await page.goto(origin+'#'+route)
   await page.locator('.subnav [aria-current][href="#'+route+'"]').waitFor()
   await page.evaluate(()=>document.fonts.ready)
   assert.equal(await page.locator('h1').count(),1,route)
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),route+' width')
   assert(await page.evaluate(()=>document.querySelector('.subnav').scrollWidth<=document.querySelector('.subnav').clientWidth+1),route+' tabs')
  }
  assert.equal(found.length,before)
  assert.deepEqual(errors,[])
  await assert.rejects(fetch(origin,{signal:AbortSignal.timeout(2000)}),e=>e.cause?.code==='ECONNREFUSED')
  console.log(engine,'PWA OK, cache count',keys[0].length,split?'browser offline during editing only, origin closed throughout editing, navigation and reload':'browser offline and server closed for editing, navigation and reload','retained appointment & directions, no API calls')
 }catch(e){console.error('browser',errors,'recent requests',found.slice(-5));throw e}
 finally{await browser.close();if(server.listening){server.closeAllConnections();await new Promise(ok=>server.close(ok))}}
}
main().catch(e=>{console.error(e);process.exitCode=1})
