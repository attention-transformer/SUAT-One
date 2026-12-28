'use strict'
const fs=require('node:fs/promises'),path=require('node:path')
const feeds=require('./feeds.cjs')
const {bookBase,articleURL}=feeds
const {getText}=require('./refresh.cjs')
const {officialWindow,official}=require('./official.cjs')
const accounts=require('../public/data/accounts.json')
const teamURL='https://raw.githubusercontent.com/kale2222/suat-handbook/main/data/briefings/'
const dayAt=n=>new Date(n+28800000).toISOString().slice(0,10)
const {validDay,item,teamJSON,fromPage}=require('../public/app/feed-parser.mjs').accountParser(accounts,feeds)
function readingCover(a,c){
 if(!c||typeof c!=='object')return null
 const id=String(c.reviewId||''),prefix=a.bookId+'_'
 if(id.startsWith('MP_WXS_')&&!id.startsWith(prefix))return null
 const slug=id.startsWith(prefix)?id.slice(prefix.length):id
 const url=articleURL(c.url||c.articleUrl)||(/^[A-Za-z0-9_~-]{10,80}$/.test(slug)?'https://mp.weixin.qq.com/s/'+slug.replace(/~/g,'_'):'')
 const rawStamp=c.publishTime??c.publishedTime??c.publishAt??c.pubTime??c.createTime??c.publishDate??c.publishedDate??''
 const stamp=Number(rawStamp)
 const publishedDate=stamp>1000000000&&stamp<4102444800000?dayAt(stamp<1e11?stamp*1000:stamp):typeof rawStamp==='string'&&/^(20\d\d-\d\d-\d\d)T.*(Z|[+-]\d\d:?\d\d)$/.test(rawStamp)&&Number.isFinite(Date.parse(rawStamp))?dayAt(Date.parse(rawStamp)):String(rawStamp).slice(0,10)
 return item(a,{title:c.title,sourceUrl:url,publishedDate},'reader')
}
// Called ONLY from the user's explicitly enabled dedicated WeRead session. A
// session failure ends this pass. No copying of login state into the application.
async function readCover(page,account){
 if(!official(page.url(),'weread.qq.com'))return {state:'login'}
 const info=await page.evaluate(async id=>{
  if(location.origin!=='https://weread.qq.com'||!/^MP_WXS_\d+$/.test(id))return {state:'login'}
  const r=await fetch('/api/mp/cover?bookId='+encodeURIComponent(id),{cache:'no-store',credentials:'same-origin',redirect:'error',signal:AbortSignal.timeout(9500)})
  if(r.status===401||r.status===403)return {state:'login'}
  if(r.status===429)return {state:'pause'}
  if(!r.ok)return {state:'failed'}
  const j=await r.json(),e=Number(j.errcode??j.errCode??j.data?.errcode??0)
  if(e===-2010||e===-2012)return {state:'login'}
  if(e)return {state:'failed'}
  const values=[j,j.data,j.cover,j.data?.cover,...[j,j.data].flatMap(s=>['articles','reviews','items'].flatMap(k=>Array.isArray(s?.[k])?s[k].slice(0,30):[]))].filter(Boolean)
  const keys=['title','reviewId','publishTime','publishedTime','publishAt','pubTime','publishedDate','publishDate','createTime','url','articleUrl']
  return {state:'ok',values:values.map(o=>Object.fromEntries(keys.filter(k=>['string','number'].includes(typeof o?.[k])).map(k=>[k,String(o[k]).slice(0,650)])))}
 },account.bookId)
 if(info.state!=='ok')return info
 const items=info.values.map(c=>readingCover(account,c)).filter(Boolean)
 return items.length?{state:'ok',items}:{state:'empty'}
}
function mergeArticles(...lists){
 const m=new Map()
 for(const a of lists.flat()){
  if(!a||articleURL(a.url)!==a.url||!a.url||!accounts.some(x=>x.id===a.account))continue
  const b=m.get(a.url)
  if(!b)m.set(a.url,{...a})
  else{
   const best=b.channel==='reader'?b:a
   const observed=[a.observed,b.observed].filter(validDay).sort()[0]
   m.set(a.url,{...best,date:b.date||a.date,...(observed?{observed}:{}),expires:b.expires||a.expires,timing:b.timing||a.timing,alsoTeam:b.channel!==a.channel||!!b.alsoTeam||!!a.alsoTeam})
  }
 }
 return [...m.values()].sort((a,b)=>(b.date||b.observed||'').localeCompare(a.date||a.observed||'')).slice(0,2400)
}
// Both URLs name the same public file in the same branch. Never forward
// account cookies, follow URLs from metadata, or retry an access decision.
function transientDownload(error){
 return error?.name==='TimeoutError'||/^HTTP (?:5(?:00|02|03|04)|408)$/.test(error?.message)||
  ['ECONNRESET','ETIMEDOUT','EAI_AGAIN','UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT','UND_ERR_SOCKET'].includes(error?.cause?.code)
}
function contentsFile(envelope,day){
 const file=JSON.parse(envelope)
 if(file?.type!=='file'||file.path!=='data/briefings/'+day+'.json'||file.encoding!=='base64'||
    !Number.isSafeInteger(file.size)||file.size<1||file.size>1048576||typeof file.content!=='string')throw Error('简报文件标识有误')
 const body=file.content.replace(/[\r\n]/g,'')
 const bytes=Buffer.from(body,'base64')
 if(bytes.length!==file.size||bytes.toString('base64')!==body)throw Error('简报文件不完整')
 const raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes)
 if(JSON.parse(raw)?.date!==day)throw Error('简报日期不符')
 return raw
}
async function syncTeam({now=Date.now(),download=getText,signal,history=[],gap=550,days=4,full=false}={}){
 let ok=0,failed=0
 const rows=[],records=[],pending=new Map()
 let remaining=4
 async function daily(day){
   try{return await download(teamURL+day+'.json',signal,['raw.githubusercontent.com'])}
   catch(err){
    if(!remaining||signal?.aborted||!transientDownload(err))throw err
    remaining--
    const location='https://api.github.com/repos/kale2222/suat-handbook/contents/data/briefings/'+day+'.json?ref=main'
    try{return contentsFile(await download(location,signal,['api.github.com']),day)}
    catch(err){
     if(err.message==='HTTP 403'||err.message==='HTTP 429')remaining=0
     throw err
    }
   }
 }
 async function read(url,fetchText=download){
   if(signal?.aborted)throw Error('stopped')
   if(ok+failed&&gap)await new Promise(resolve=>setTimeout(resolve,gap))
   if(signal?.aborted)throw Error('stopped')
   try{
    const body=await fetchText(url,signal)
    if(signal?.aborted)throw Error('stopped')
    ok++;return body
   }catch(err){
    if(signal?.aborted)throw Error('stopped')
    if(err.message!=='HTTP 404')failed++
    return ''
   }
 }
 const site=await read(bookBase+'/sitemap.xml')
 for(const [,slug] of site.matchAll(/<loc>https:\/\/suat-handbook\.netlify\.app\/briefing\/(20\d\d-(?:\d\d-\d\d|w\d\d))\/?<\/loc>/gi)){
   if(!history.includes(slug)||full)pending.set(slug,true)
 }
 for(let i=0;i<days;i++){
  const d=dayAt(now-i*86400000)
  if(!pending.has(d))pending.set(d,false)
 }
 const touched=new Set()
 const recent=dayAt(now-(days-1)*86400000)
 const priority=d=>validDay(d)&&d>=recent?1:0
 for(const [d,listed] of [...pending].sort(([a],[b])=>priority(b)-priority(a)||b.localeCompare(a)).slice(0,full?42:12)){
   if(signal?.aborted)throw Error('stopped')
   let found=[]
   if(validDay(d)){
     const json=await read(d,daily)
     if(json)try{found=teamJSON(json,d)}catch{failed++}
   }
   if(listed&&!found.length){
     const html=await read(bookBase+'/briefing/'+d)
     if(html)found=fromPage(html)
   }
   if(found.length){
    touched.add(d)
    rows.push(...found.map(v=>({...v,observed:validDay(d)?d:dayAt(now)})))
    records.push({date:d,count:found.length,site:listed})
   }else if(listed&&d<recent&&ok&&failed===0&&/^20\d\d-w\d\d$/.test(d))touched.add(d)
 }
 return {items:mergeArticles(rows),history:[...new Set([...history,...touched])].sort().slice(-250),ok,failed,records}
}
function accountsService({base,change=()=>{},download,clock=Date.now,initial,reader,read=readCover,pause=2000}){
 const file=path.join(base,'subscriptions-v1.json')
 const client=reader||officialWindow({base,name:'reader',onClose:()=>bump()})
 let data={items:[],history:[],reports:{},teamAt:0,teamOK:0,enabled:false,readAt:0,seedAt:0},busy='',progress=0,reason='',revision=0,job,closed=false,controller,lastClick=0,saving=Promise.resolve(),waiting=false
 function bump(){change('accounts',++revision)}
 function save(){
  const snapshot=JSON.stringify(data)
  saving=saving.catch(()=>{}).then(async()=>{await fs.mkdir(base,{recursive:true});await fs.writeFile(file+'.part',snapshot,{mode:0o600});await fs.rename(file+'.part',file)})
  return saving
 }
 async function load(){
  try{
   const d=JSON.parse(await fs.readFile(file,'utf8'))
   if(d&&Array.isArray(d.items)&&Array.isArray(d.history)&&d.reports)data={...data,...d}
  }catch{}
  if(initial?.items)data.items=mergeArticles(data.items,initial.items)
 }
 const status=()=>({rev:revision,busy,progress,reason,waiting,visible:client.visible(),teamAt:data.teamAt,teamOK:data.teamOK,readAt:data.readAt,enabled:data.enabled,
  sources:accounts.map(({name,id})=>({id,name,...data.reports[id],count:data.items.filter(a=>a.account===id).length}))})
 async function task(mode){
  controller=new AbortController()
  try{
   if(mode==='login'){
     await client.open(true);waiting=true;reason='请在微信读书官网完成登录，然后回到这里检查。';return
   }
   if(mode==='team'){
     const result=await syncTeam({now:clock(),download,signal:controller.signal,history:data.history,gap:pause?650:0})
     data.teamAt=clock()
     if(result.ok){data.items=mergeArticles(result.items,data.items);data.history=result.history;data.teamOK=clock()}
     if(result.failed||!result.ok)reason='部分简报来源暂时不可用，已保留旧记录。'
   }else if(mode==='direct'){
     const page=await client.open(false)
     await page.waitForLoadState?.('domcontentloaded',{timeout:11000}).catch(()=>{})
     data.readAt=clock()
     let login=false,ok=0
     for(const a of accounts){
       if(controller.signal.aborted||closed||!data.enabled)break
       if(progress&&pause)await new Promise(resolve=>setTimeout(resolve,pause))
       if(controller.signal.aborted||closed||!data.enabled)break
       const result=await read(page,a).catch(()=>({state:'failed'}))
       if(controller.signal.aborted||closed||!data.enabled)break
       const prev=data.reports[a.id]||{}
       data.reports[a.id]={state:result.state,checked:clock(),success:result.state==='ok'?clock():prev.success||0}
       progress++;bump()
       if(result.state==='login'){
          reason='微信读书尚未登录或登录已失效，定时直连已暂停。';login=true;data.enabled=false;waiting=true;break
       }
       if(result.state==='pause'){reason='原站要求稍后再试，已停止本轮。';break}
       if(result.state==='ok'){
         waiting=false;ok++
         const observed=dayAt(clock())
         data.items=mergeArticles(result.items.map(x=>({...x,observed})),data.items)
       }
       if(result.state==='failed'&&progress>=3&&accounts.slice(progress-3,progress).every(x=>data.reports[x.id]?.state==='failed')){reason='连续读取失败，已结束本轮。';break}
     }
     if(!ok&&!login&&data.enabled){
       if(!reason)reason='本轮未识别到文章，请在微信读书核对登录状态。'
       if(waiting){data.enabled=false;reason+=' 尚未开启定时直连。'}
     }
     if(!client.visible()||(!login&&!waiting&&progress===accounts.length))await client.close()
   }
   await save()
  }catch(e){
   if(!closed&&!controller.signal.aborted)reason=mode==='login'?'无法打开官方登录窗口。请检查浏览器安装并关闭旧登录窗口。':'检查未完成，请稍后重试。已保留取得的条目。'
   if(mode==='direct'&&!closed){
     data.readAt=clock()
     if(waiting)data.enabled=false
     await save().catch(()=>{})
   }
   if(!client.visible())await client.close().catch(()=>{})
  }finally{busy='';bump()}
 }
 function start(mode,manual=false){
  if(busy||closed||!['login','team','direct'].includes(mode))return false
  if(mode==='direct'&&!data.enabled)return false
  if(mode!=='login'){
    const last=mode==='team'?data.teamAt:data.readAt
    if(last&&clock()-last<(manual?60000:mode==='team'?4*3600000:2*3600000))return false
  }
  if(manual&&lastClick&&clock()-lastClick<1400)return false
  if(manual)lastClick=clock()
  busy=mode;progress=0;reason='';bump()
  job=task(mode);return true
 }
 async function command(mode,consent){
   if(mode==='pause'){
     data.enabled=false;waiting=false
     if(busy!=='team'){controller?.abort();await client.close();await job}
     else await client.close()
     reason='公众号直连已暂停。浏览器登录状态可在微信读书官网退出。';await save();bump();return true
   }
   if(!['login','direct','team'].includes(mode))return false
   if(mode!=='team'&&consent!==true)return false
   if(mode==='direct'&&(!data.enabled||waiting)&&!client.visible())return false
   if(mode==='direct'&&!busy&&!data.enabled){data.enabled=true;data.readAt=0;lastClick=0}
   if(mode==='direct'&&client.visible()&&!busy&&waiting){data.readAt=0;lastClick=0}
   const launched=start(mode,true)
   if(mode==='direct'&&!launched&&!data.readAt)data.enabled=false
   return launched
 }
 const tick=()=>{if(!busy&&!closed){if(data.enabled&&!waiting&&start('direct'))return;start('team')}}
 async function shutdown(){closed=true;controller?.abort();await client.close();await job;await saving.catch(()=>{})}
 return {status,load,tick,command,items:()=>data.items,shutdown,idle:async()=>{await job}}
}
module.exports={accounts,accountsService,articleURL,mergeArticles,fromPage,teamJSON,readingCover,syncTeam,readCover}

