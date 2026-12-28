'use strict'
// Micro-aggregator for a fixed list of public landing pages. No login cookies or arbitrary proxy.
const fs=require('node:fs/promises'),path=require('node:path')
const {extract,combine,briefIndex,briefDetail,bookBase,safeURL}=require('./feeds.cjs')
const {lectureDetails}=require('./details.cjs')
const {readPublic}=require('./siat-chain.cjs')
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const named={'suat-sz.edu.cn':1,'www.suat-sz.edu.cn':1}
async function getText(url,signal,extraHosts=[]){
 const original=new URL(url)
 for(let step=0;step<3;step++){
   const u=new URL(url)
   if(u.protocol!=='https:'||u.username||u.password||u.port||(!safeURL(url)&&!extraHosts.includes(u.hostname))||u.hostname!==original.hostname&&!(named[original.hostname]&&named[u.hostname]))throw new Error('目标不可用')
   const response=await readPublic(url,{redirect:'manual',signal:AbortSignal.any([AbortSignal.timeout(13000),...(signal?[signal]:[])]),headers:{accept:'application/json,text/html,application/xml;q=0.9,*/*;q=0.5','user-agent':'SUAT-One/2.0 (local public metadata reader)'}})
   if(response.status>=300&&response.status<400&&response.headers.has('location')){
     url=new URL(response.headers.get('location'),url).href;await response.body?.cancel();continue
   }
   if(!response.ok)throw new Error('HTTP '+response.status)
   const buffers=[];let n=0
   for await(const chunk of response.body){
     n+=chunk.byteLength
     if(n>3*1024*1024)throw new Error('页面过大')
     buffers.push(chunk)
   }
   const data=Buffer.concat(buffers)
   try{return new TextDecoder('utf8',{fatal:true}).decode(data)}catch{return new TextDecoder('gb18030').decode(data)}
 }
 throw new Error('重定向过多')
}
async function studentBriefs(signal,known,get=getText,gap=1250){
 const sitemap=await get(bookBase+'/sitemap.xml',signal)
 const items=briefIndex(sitemap,known)
 // Failed or deferred pages remain candidates next time, even after the index is cached.
 const fresh=items.filter(i=>!i.originals?.length&&!i.readDetail).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,7)
 for(const item of fresh){
  if(signal?.aborted)break
  if(gap)await delay(gap)
  if(signal?.aborted)break
  const html=await get(item.url,signal).catch(()=>'')
  if(!html)continue
  briefDetail(item,html)
 }
 return items
}
function refreshService({base,seed,change=()=>{},clock=Date.now,download=getText,interval=6*3600000,gap=1500}){
 const feeds=[...seed.feeds,{id:'book',title:'深理工简报和周报',url:bookBase+'/briefing'}]
 const cache=path.join(base,'headlines.json')
 let progressTotal=feeds.length
 let saved={news:[],checked:0,success:0,reports:[]},running=false,progress=0,active,rev=0,lastError='',stopped=false,job
 const status=()=>({checked:saved.checked,success:saved.success,reports:saved.reports,running,progress,progressTotal,count:feeds.length,rev,lastError,interval})
 // A cleaner URL must not break an existing bookmark or unread marker.
 const stableIds=new Map(seed.news.map(item=>[item.url,item.id]))
 const news=()=>combine(saved.news,seed.news).map(item=>stableIds.has(item.url)?{...item,id:stableIds.get(item.url)||item.id}:item)
 async function load(){
  try{
   const v=JSON.parse(await fs.readFile(cache,'utf-8'))
   if(v.schema===2&&Array.isArray(v.news)&&Array.isArray(v.reports)){
    // A changed source list should be checked at launch even if the old cache is still fresh.
    const matching=v.reports.filter(r=>feeds.some(src=>src.id===r?.id&&src.url===r.url))
    const current=new Set(matching.map(r=>r.id)).size===feeds.length
    saved={...v,reports:matching,checked:current?v.checked:0};rev++
   }
  }catch{}
 }
 async function refresh(selected){
   const requested=new Set(selected.map(s=>s.id))
   const previous=new Map(saved.reports.map(r=>[r.id,r]))
   progressTotal=selected.length
   running=true;progress=0;lastError='';active=new AbortController()
   const reports=[],entries=[],prior=new Map(news().map(n=>[n.id,n]))
   const websites=new Map()
   for(const src of selected){
    const host=new URL(src.url).hostname.replace(/^www\./,'')
    if(!websites.has(host))websites.set(host,[])
    websites.get(host).push(src)
   }
   const today=new Date(clock()+28800000).toISOString().slice(0,10)
   let detailCount=0
   const queue=[...websites.values()].sort((a,b)=>b.length-a.length)
   async function worker(){
    while(queue.length&&!stopped){
     const group=queue.shift()
     for(const [i,s] of group.entries()){
      if(i)await delay(gap)
      if(stopped)return
      let records=[],reason=''
      try{
       records=s.id==='book'?await studentBriefs(active.signal,[...prior.values()],download,gap):extract(s,await download(s.url,active.signal))
       if(!records.length)reason='未读到符合规则的条目'
       for(const m of records){
        const old=prior.get(m.id)
        if(old){
         // Keep previously checked event details if a new list contains only a title.
         const same=!m.event||old.event===m.event
         if(!m.date&&!m.event&&old.date)m.date=old.date
         if(same)for(const key of ['event','time','location','end'])if(!m[key]&&old[key])m[key]=old[key]
         if(m.title.length<old.title.length&&old.title.startsWith(m.title))m.title=old.title
        }
        if(m.source==='siatlecture'&&m.event>=today&&(!m.time||!m.location)&&detailCount<3&&/^https:\/\/www\.siat\.ac\.cn\/yxsh\/jzxx\/20\d{4}\/t20\d{6}_\d+\.html$/.test(m.url)){
         detailCount++
         if(gap)await delay(gap)
         if(stopped)return
         try{Object.assign(m,lectureDetails(m,await download(m.url,active.signal)))}catch{ /* Keep the original directory entry. */ }
        }
        entries.push(m)
       }
      }catch(e){reason=/^HTTP \d{3}$/.test(e.message)?e.message:'原站暂时无法读取'}
      progress++
      const last=previous.get(s.id),checked=clock(),count=records.length
      reports.push({id:s.id,title:s.title,url:s.url,count,reason,checked,
       success:count?checked:last?.success||(last?.count?saved.checked:0),
       failures:count?0:Math.min((last?.failures||0)+1,20),
       fresh:records.filter(x=>!prior.has(x.id)).length
      })
      change('feed-progress',progress)
     }
    }
   }
   try{
    await Promise.all(Array.from({length:3},worker))
    if(stopped)return
    const ok=reports.filter(r=>r.count>0).length
    if(!ok)lastError=requested.size===feeds.length?'公开来源暂时不可用，已保留上次结果。':'本次重试仍未读到内容，已保留上次结果。'
    const updated=new Map([...saved.reports,...reports].map(r=>[r.id,r]))
    const snapshot={schema:2,news:combine(entries,saved.news).slice(0,2400),checked:clock(),success:ok?clock():saved.success,
     fullCheck:requested.size===feeds.length?clock():saved.fullCheck||saved.checked,
     reports:feeds.map(s=>updated.get(s.id)).filter(Boolean)}
    await fs.mkdir(base,{recursive:true,mode:0o700})
    await fs.writeFile(cache+'.tmp',JSON.stringify(snapshot))
    await fs.rename(cache+'.tmp',cache)
    saved=snapshot;rev++
   }catch{lastError='无法保存本次更新，原记录已保留。'}
   finally{running=false;active=null;change('news',rev)}
 }
 function start(manual=false){
  if(running||stopped)return false
  const now=clock(),age=now-saved.checked
  if(saved.checked&&age>=0&&age<5*60000)return false
  let selected=feeds
  if(!manual&&saved.checked&&age>=0&&now-(saved.fullCheck||saved.checked)<interval){
    const previous=new Map(saved.reports.map(r=>[r.id,r]))
    selected=feeds.filter(s=>{
     const last=previous.get(s.id)
     if(!last)return true
     if(last.count)return false
     const wait=Math.min(interval,30*60000*2**Math.min(4,Math.max(0,(last.failures||1)-1)))
     return now-(last.checked||saved.checked)>=wait
    })
  }
  if(!selected.length)return false
  job=refresh(selected)
  return true
 }
 async function shutdown(){stopped=true;active?.abort();await job}
 return {status,news,load,start,shutdown,idle:async()=>{await job}}
}
module.exports={getText,studentBriefs,refreshService}
