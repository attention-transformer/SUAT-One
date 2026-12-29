const {chromium,webkit}=require('playwright-core')
const fs=require('node:fs/promises'),path=require('node:path')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
const caseRoot=path.resolve('work','check-browser',String(process.pid)+'-'+require('node:crypto').randomUUID())
const root=process.env.TEST_ROOT?path.resolve(process.env.TEST_ROOT):path.resolve('.')
if(!process.env.TEST_ROOT&&!process.env.TEST_FILE)require('./build.cjs').ensureWeb()
const {serverFor}=require(path.join(root,'server/main.cjs'))
const day=(n=0)=>new Date(Date.now()+28800000+86400000*n).toISOString().slice(0,10)
const weather={at:Date.now(),current:{temperature_2m:21,weather_code:1,relative_humidity_2m:65,wind_speed_10m:8},daily:{time:Array.from({length:5},(_,i)=>day(i)),weather_code:[1,1,2,2,3],temperature_2m_min:[15,14,13,12,12],temperature_2m_max:[24,20,20,21,22],precipitation_probability_max:[10,0,30,20,5]}}
const article={title:'Sample offline study, from a test record',authors:'A. Example',venue:'Synthetic journal',id:'W001',url:'https://openalex.org/W001',doi:'10.1000/fictional',date:'2026-12-23',access:true}
const sampleMail={senderName:'模拟教务通知',senderEmail:'class@example.test',messageId:'local1@test.invalid',body:'讲座时间：'+day(4)+' 14:30。地点：天璇楼 201。报名截止：'+day(3)+' 12:00。',subject:'校内学术讲座预告',date:day()+'T01:00:00Z'}
const testCli=()=>({
 status:async()=>false,version:async()=>'0.0.1',
 diagnose:async()=>[{name:'测试环境',result:'PASS'}],
 authorize:async()=>{throw Error('Forbidden real authorization in tests')},pull:async()=>{throw Error('Forbidden real email in tests')},forget:async()=>{}
})
const testVault={read:async()=>null,supported:true,save:async()=>{},clear:async()=>{}}
async function run(routine,overrides={}){
 await fs.mkdir(caseRoot,{recursive:true})
 await fs.mkdir('work/screens',{recursive:true})
 const svc=serverFor({base:caseRoot,cli:testCli(),vault:testVault,fetcher:async()=>{throw Error('No test egress')},updates:false,...overrides})
 const fileMode=!!process.env.TEST_FILE
 const origin=fileMode?pathToFileURL(path.resolve(process.env.TEST_FILE)).href:await svc.listen(0)+'/'
 const otherEngine=process.env.ENGINE==='webkit'
 const browser=await (otherEngine?webkit.launch():chromium.launch({executablePath:process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--disable-background-networking']})).catch(async e=>{if(!fileMode)await svc.shutdown();throw e})
 const create=async width=>{
  const context=await browser.newContext({viewport:{width,height:width<700?844:960},isMobile:width<700,hasTouch:width<700,locale:'zh-CN',timezoneId:'Asia/Shanghai',acceptDownloads:true,serviceWorkers:process.env.PWA?'allow':'block'})
  const p=await context.newPage()
  p.setDefaultTimeout(otherEngine?12000:6500)
  const errors=[]
  p.on('pageerror',e=>errors.push('script '+e.message+' '+e.stack?.slice(0,210)))
  p.on('console',m=>{if(m.type()==='error')errors.push('console '+m.text().slice(0,220))})
  await p.route('**/*',r=>{
   const u=new URL(r.request().url())
   if(fileMode&&u.protocol==='file:'||!fileMode&&u.origin===new URL(origin).origin){
    if(u.pathname==='/api/weather')return r.fulfill({json:weather})
    if(u.pathname==='/api/papers')return r.fulfill({json:{at:Date.now(),total:1,source:'OpenAlex',items:[article]}})
    return r.continue()
   }
   if(!['data:','blob:','about:'].includes(u.protocol))errors.push('external request '+u.hostname)
   return r.abort()
  })
  await p.addInitScript(()=>{
    const eml=n=>'From: folder <sample@test.invalid>\r\nSubject: Folder sample '+n+'\r\nMessage-ID: <folder-'+n+'@test.invalid>\r\nDate: Mon, 21 Dec 2026 10:30:01 +0800\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nTest text '+n
    let count=1
    window.testAddFile=()=>count++
    window.showDirectoryPicker=async options=>{
      if(options.mode!=='read')throw Error('Expected read-only')
      return {name:'Synthetic EML',queryPermission:async()=> 'granted',async *values(){
        for(let n=0;n<count;++n)yield {kind:'file',name:n+'.eml',getFile:async()=>new File([eml(n)],n+'.eml',{lastModified:n+1})}
        yield {kind:'file',name:'ignored.txt',getFile(){throw Error('ignore non-mail')}}
      }}
    }
  })
  const go=async route=>{
   if(!p.url().startsWith(origin))await p.goto(origin+'#'+route,{waitUntil:'domcontentloaded'})
   else await p.evaluate(v=>{if(location.hash==='#'+v)window.dispatchEvent(new HashChangeEvent('hashchange'));else location.hash=v},route)
   await p.waitForFunction(v=>{const [view,tab]=v.split('?')[0].split('/');return document.body.dataset.view===view&&(!tab||document.querySelector('.subnav [aria-current]')?.getAttribute('href')==='#'+view+'/'+tab)},route)
   await p.locator('main h1').first().waitFor({state:'visible'})
   await p.evaluate(()=>document.fonts.ready)
   await p.waitForTimeout(50)
  }
  const action=(name,id)=>'[data-act="'+name+'"]'+(id===undefined?'':'[data-id="'+id+'"]')
  const loc=(selector,base=p)=>base.locator(selector)
  const top=()=>p.locator('dialog[open]').last()
  const inModal=(name,id)=>top().locator(action(name,id)+':visible').first()
  const main=(name,id)=>p.locator('main '+action(name,id)+':visible').first()
  const click=(name,id)=>main(name,id).click()
  const choose=(name,id)=>inModal(name,id).click()
  const fill=(name,val,base=top())=>base.locator('[name="'+name+'"]').fill(val)
  const change=(name,val,base=top())=>base.locator('[name="'+name+'"]').selectOption(val)
  const send=(name,base=top())=>base.locator('[data-form="'+name+'"] button[type=submit]').first().click()
  const screenshot=async name=>{await p.waitForTimeout(190);await p.screenshot({path:path.resolve('work/screens/test-'+name+'-'+width+'.png')})}
  const noDialog=async()=>{await p.waitForFunction(()=>!document.querySelector('dialog[open]'))}
  // Only for cleanup. Never confirm an unrelated destructive action.
  const discardDialogs=async()=>{
   for(let i=0;i<12;i++){
    const [count,discard]=await p.locator('dialog[open]').evaluateAll(sheets=>[
     sheets.length,sheets.at(-1)?.hasAttribute('data-discard')
    ])
    if(!count)return
    if(!discard){await close();continue}
    // The confirmation closes first. Its native close event resolves the
    // editor's promise later, so wait for both dialogs before touching another.
    assert(count>=2,'discard prompt without an editor')
    await p.locator('dialog[open][data-discard] [data-yes]').click()
    await p.waitForFunction(n=>document.querySelectorAll('dialog[open]').length<=n,count-2)
   }
   assert.equal(await top().count(),0,'unexpected modal loop during cleanup')
  }
  const close=async()=>{if(await top().count()){await choose('close');await p.waitForTimeout(45)}}
  const expect=async (selector,pattern,base=p)=>{const t=base.locator(selector).filter({hasText:pattern}).first();await t.waitFor({state:'visible'})}
  const inspect=async(label)=>{
   const report=await p.evaluate(()=>{
    const out=[]
    if(document.documentElement.scrollWidth>window.innerWidth+1)out.push('page scroll')
    if(document.querySelector('.subnav')?.scrollWidth>document.querySelector('.subnav')?.clientWidth+1)out.push('overflow nav')
    for(const el of document.querySelectorAll('main *,dialog[open] *,#header *,#footer *')){
     const r=el.getBoundingClientRect()
     if(!r.width||el.closest('.visually-hidden,.skip,[hidden],svg,.table-scroll,.plot-scroll,.chart-wrap'))continue
     if(r.right>innerWidth+1||r.left< -1){
      let parent=el.parentElement
      while(parent&&getComputedStyle(parent).overflowX==='visible')parent=parent.parentElement
      if(parent&&['auto','scroll'].includes(getComputedStyle(parent).overflowX)&&parent.scrollWidth>parent.clientWidth)continue
      out.push('overflow '+el.tagName+' '+el.className+' '+el.textContent.slice(0,22));if(out.length>=5)break
     }
    }
    if(document.querySelectorAll('h1').length!==1)out.push('invalid h1')
    const unnamed=document.querySelectorAll('button:not([aria-label]):not([title]):empty')
    if(unnamed.length)out.push('unnamed '+unnamed.length)
    return out
   })
   if(report.length)console.log('Review',label,report.join(' | '))
   return report
  }
  return {p,go,click,top,choose,main,inModal,fill,change,send,close,discardDialogs,expect,screenshot,noDialog,errors,inspect,fileMode,width,origin}
 }
 try{await routine({create,origin,browser,svc,fileMode})}finally{await browser.close();if(!fileMode)await svc.shutdown()}
}
module.exports={run,caseRoot,day,article,sampleMail,weather}

