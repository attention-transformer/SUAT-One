'use strict'
// Use only the public rider-facing board. No location, signed-in profile or direct calls
// to private bus endpoints. A fresh document prevents a station switch from reusing an old result.
const fs=require('node:fs')
const {browserFiles,engine,official}=require('./official.cjs')
const lines=require('../public/data/bus-stops.json')
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const {parseBoard,matchesBoard,terminalSelected,routeName,urlFor,ageLimit}=require('../public/app/official-board.mjs')
async function visibleBoard(page){
 const url=page.url()
 if(!official(url,'web.chelaile.net.cn'))return null
 const stops=page.locator('a.list__item__link')
 const active=page.locator('.list__item--active a.list__item__link')
 const list=await stops.allInnerTexts()
 const selected=await active.count()===1?await active.first().innerText({timeout:1100}):''
 const title=await page.locator('h1').first().innerText({timeout:1600})
 const body=await page.locator('body').innerText({timeout:1200})
 return {url,title,stops:list,active:list.indexOf(selected),body}
}
async function visibleCity(page){
 const url=page.url()
 if(!official(url,'jtzsweb.jtys.sz.gov.cn'))return null
 const boxes=page.locator('.stop-box'),names=await boxes.locator('.station-name .names').allInnerTexts()
 const ids=await boxes.locator('.index').allInnerTexts()
 const selected=page.locator('.stop-box:has(.currentActive) .index.staActive')
 const active=await selected.count()===1?Number(await selected.first().innerText({timeout:1000}))-1:-1
 const title=(await page.locator('h3.title').first().innerText({timeout:1500})).replace(/路\s*电子站牌\s*$/,'')
 const display=(await page.locator('body').innerText({timeout:1200})).split('票价')[0]
 const marker=[...display.matchAll(/末\s*\d{1,2}:\d\d/g)].at(-1)
 // Only use the announcement above the fare. Never return the vehicle plate.
 const body=marker?display.slice(marker.index+marker[0].length).replace(/粤[A-Z][A-Z0-9·•]+/gi,'\n').trim():''
 return {url,source:'jtzs',title,active,stops:names.map((name,i)=>ids[i]+' '+name),body}
}
async function municipal(ctx,line,index,onLimit,clock){
 const page=await ctx.newPage()
 page.setDefaultTimeout(4300)
 let blocked=false
 page.on('response',r=>{if(official(r.url(),'jtzsweb.jtys.sz.gov.cn')&&[401,403,429].includes(r.status())){blocked=true;onLimit()}})
 await page.goto(line.city,{waitUntil:'domcontentloaded',timeout:8500})
 if(blocked)throw Error('limited')
 const stops=page.locator('.stop-box .station-name .names')
 await stops.nth(9).waitFor({timeout:6800})
 const initial=await visibleCity(page)
 if(!matchesBoard({...initial,active:index},line,index))throw Error('changed')
 // The city board is a mobile page. A mouse click can leave the previous stop selected.
 await stops.nth(index).tap({timeout:3700})
 await wait(1100)
 let signature='',terminal=false
 for(let i=0;i<7;i++){
  if(blocked)throw Error('limited')
  const view=await visibleCity(page)
  terminal=terminalSelected(view,line,index)
  const row=parseBoard(view,line,index,clock())
  if(row){
   const {at,expires,...data}=row
   const current=JSON.stringify(data)
   if(current===signature)return row
   signature=current
  }else signature=''
  await wait(400)
 }
 throw Error(terminal?'terminal':'empty')
}
function service({read,clock=Date.now,enabled=true}={}){
 let browser,start,closing=false,job,limitedUntil=0,lastRequest=-Infinity,idle
 const cache=new Map()
 const closeBrowser=async()=>{
  clearTimeout(idle)
  if(start)await start.catch(()=>{})
  const old=browser;browser=null
  if(old)await old.close().catch(()=>{})
 }
 async function browserInstance(){
  clearTimeout(idle)
  if(browser?.isConnected())return browser
  const executablePath=browserFiles().find(p=>fs.existsSync(p))
  if(!executablePath)throw Error('browser')
  start=engine().launch({executablePath,headless:true,chromiumSandbox:true,args:['--disable-background-networking'],timeout:10500})
  try{browser=await start;return browser}finally{start=null}
 }
 async function live(line,index,source){
  const b=await browserInstance()
  if(closing)throw Error('stopped')
  const ctx=await b.newContext({locale:'zh-CN',timezoneId:'Asia/Shanghai',viewport:{width:412,height:844},isMobile:true,hasTouch:true,acceptDownloads:false,serviceWorkers:'block',permissions:[]})
  try{
   if(source==='jtzs')return await municipal(ctx,line,index,()=>{limitedUntil=clock()+300000},clock)
   const page=await ctx.newPage()
   page.setDefaultTimeout(5200)
   let blocked=false
   page.on('response',r=>{if(official(r.url(),'web.chelaile.net.cn')&&[401,403,429].includes(r.status())){blocked=true;limitedUntil=clock()+300000}})
   const target=urlFor(line,index)
   if(!official(target,'web.chelaile.net.cn'))throw Error('origin')
   await page.goto(target,{waitUntil:'domcontentloaded',timeout:11000})
   if(blocked)throw Error('limited')
   await page.locator('a.list__item__link').nth(line.stops.length-1).waitFor({timeout:6600})
   const doc=await visibleBoard(page)
   if(!doc||blocked)throw Error('empty')
   if(doc.active!==index){
    // A short route link may initially highlight the terminal, which has the same name as stop 1.
    if(!matchesBoard({...doc,active:index},line,index))throw Error('changed')
    await page.locator('a.list__item__link').nth(index).click({timeout:3400})
    await wait(1500)
   }
   let previous=''
   for(let retry=0;retry<6;retry++){
    if(blocked||closing)throw Error('limited')
    const view=await visibleBoard(page)
    const result=parseBoard(view,line,index,clock())
    if(result){
     const {at,expires,...fields}=result
     const signature=JSON.stringify(fields)
     if(signature===previous)return result
     previous=signature
    }else previous=''
    await wait(480)
   }
   throw Error('empty')
  }finally{await ctx.close().catch(()=>{});if(!closing){idle=setTimeout(closeBrowser,65000);idle.unref?.()}}
 }
 async function query(id,index,source){
  const line=lines.find(l=>l.id===id)
  if(source===undefined&&Number.isInteger(index))source=line?.preferred?.[index]||'jtzs'
  if(!['jtzs','chelaile'].includes(source)||!line||!Number.isInteger(index)||index<0||index>=line.stops.length-1)return {error:'station'}
  if(!enabled||closing)return {error:'offline'}
  const key=source+':'+id+':'+index,now=clock(),old=cache.get(key)
  if(old&&now>=old.started&&now-old.started<19000&&old.board.expires>now)return {board:old.board}
  if(now<limitedUntil)return {error:'limited',retry:limitedUntil}
  if(job)return key===job.key?job.work:{error:'busy',retry:now+2600}
  if(now-lastRequest<1800)return {error:'busy',retry:lastRequest+1900}
  lastRequest=now
  const work=(async()=>{
   try{
    const row=await (read||live)(line,index,source)
    if(!row||row.source!==source||row.line!==id||row.index!==index||row.station!==line.stops[index]||row.expires<=clock())return {error:'empty'}
    cache.set(key,{started:now,board:row})
    return {board:row}
   }catch(e){
    if(limitedUntil>clock())return {error:'limited',retry:limitedUntil}
    return {error:['browser','changed','terminal'].includes(e.message)?e.message:'empty'}
   }
  })()
  job={key,work}
  try{return await work}finally{job=null}
 }
 return {query,shutdown:async()=>{closing=true;cache.clear();await closeBrowser()}}
}
module.exports={parseBoard,matchesBoard,terminalSelected,routeName,urlFor,service,visibleBoard,visibleCity,ageLimit}
