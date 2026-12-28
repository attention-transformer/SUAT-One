import {feedParser,accountParser} from './feed-parser.mjs'
import accounts from '../data/accounts.json' with {type:'json'}

// A URL is a temporary local key during extraction. Before a row is published,
// derive exactly the same bookmark ID as the desktop reader, using WebCrypto.
const parser=feedParser(url=>url)
const {fromPage,teamJSON}=accountParser(accounts,parser)
const catalog={id:'book',title:'万事通简报',url:parser.bookBase+'/briefing'}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const encoder=new TextEncoder()
async function idFor(url){
 const digest=await crypto.subtle.digest('SHA-256',encoder.encode(url))
 return Array.from(new Uint8Array(digest,0,9),b=>b.toString(16).padStart(2,'0')).join('')
}
export function dueFeeds(feeds,previous={},now=Date.now(),force=false,incomplete=false){
 const history=new Map(previous?.reports?.map(r=>[r.id,r]))
 return [...feeds,catalog].filter(src=>{
  const r=history.get(src.id)
  if(!r||r.url!==src.url||r.checked>now||!r.checked)return true
  if(incomplete&&r.count)return false
  const interval=force?60_000:r.count?6*3600_000:Math.min(6*3600_000,1800_000*2**Math.min(4,Math.max(0,(r.failures||1)-1)))
  return now-r.checked>=interval
 })
}
const hints={
 tls:'无法验证安全连接，请检查系统时间或稍后重试',
 socket:'网络连接失败，请切换网络后重试',
 timeout:'连接超时，请稍后重试',
 redirect:'原站跳转到其他地址，已停止读取',
 size:'页面超过 3 MB，已停止读取',
 limit:'访问过于频繁，请稍后重试'
}
function failure(e){
 if(e?.code&&Object.hasOwn(hints,e.code))return hints[e.code]
 return /^HTTP \d{3}$/.test(e?.message)?e.message:'原站暂时无法读取'
}
export async function readFeed(id,signal){
 const result=await fetch('./__public/'+encodeURIComponent(id),{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal,headers:{'X-Daily-Reader':'1'}})
 if(!result.ok)throw Object.assign(Error('HTTP '+result.status),{code:result.headers.get('X-Daily-Issue')})
 const data=await result.arrayBuffer()
 if(data.byteLength>3145728)throw Error('size')
 try{return new TextDecoder('utf-8',{fatal:true}).decode(data)}
 catch{return new TextDecoder('gb18030',{fatal:true}).decode(data)}
}

export async function pullPhone({queue,previous,seed,signal,get=readFeed,clock=Date.now,gap=1150,progress=()=>{}}){
 const hostQueues=new Map(),groups=[],prior=new Map([...seed,...(previous?.items||[])].map(row=>[row.url,row]))
 const history=new Map(previous?.reports?.map(r=>[r.id,r]))
 const articles=[],entries=[]
 for(const source of queue){
  const host=new URL(source.url).host
  if(!hostQueues.has(host))hostQueues.set(host,[])
  hostQueues.get(host).push(source)
 }
 groups.push(...[...hostQueues.values()].sort((a,b)=>b.length-a.length))
 let checked=0,completed=0,total=0,success=0
 const stopping=()=>!!signal?.aborted
 async function handbook(){
  let items=[]
  try{items=parser.briefIndex(await get('book',signal),[...prior.values()])}catch{/* The public data repository can update before the index does. */}
  for(let day=0;day<4&&!stopping();day++){
   const date=new Date(clock()+28800000-day*86400000).toISOString().slice(0,10)
   if(gap&&day)await wait(gap)
   if(stopping())break
   try{
    const text=await get('daily-'+date,signal)
    if(JSON.parse(text)?.publishedDaily!==true)continue
    articles.push(...teamJSON(text,date).map(row=>({...row,observed:date})))
   }catch(e){if(e?.message!=='HTTP 404'&&!(e instanceof SyntaxError))break}
  }
  const todo=items.filter(n=>!n.originals?.length&&!n.readDetail).sort(parser.order).slice(0,4)
  for(const item of todo){
   if(gap)await wait(gap)
   if(stopping())break
   try{
    const html=await get('brief-'+item.url.split('/').at(-1),signal)
    if(parser.briefDetail(item,html))articles.push(...fromPage(html).map(row=>({...row,observed:item.date})))
   }catch{/* A missing detail page remains eligible on the next run. */}
  }
  return items
 }
 async function worker(){
  while(groups.length&&!stopping()){
   for(const [index,src] of groups.shift().entries()){
    if(index&&gap)await wait(gap)
    if(stopping())return
    let records=[],reason=''
    try{
     records=src.id==='book'?await handbook():parser.extract(src,await get(src.id,signal))
     if(!records.length)reason=src.id==='book'&&articles.length?'未读到目录，已补充公开简报原文':'未读到可核对的条目'
     else for(const row of records){
      const old=prior.get(row.url)
      if(old){
       if(!row.date&&!row.event)row.date=old.date
       if(!row.event||old.event===row.event)for(const field of ['event','time','end','location'])if(!row[field]&&old[field])row[field]=old[field]
       if(old.title.startsWith(row.title))row.title=old.title
      }
     }
    }catch(e){reason=failure(e)}
    if(stopping())return
    const last=history.get(src.id),count=records.length
    checked=clock()
    history.set(src.id,{...src,count,reason,checked,success:count?checked:last?.success||0,
     failures:count?0:Math.min(10,1+(last?.failures||0)),fresh:records.filter(row=>!prior.has(row.url)).length})
    if(count){total+=count;success=checked;entries.push(...records)}
    progress(++completed,queue.length)
   }
  }
 }
 await Promise.all(Array.from({length:3},worker))
 if(!completed)return null
 const items=parser.combine(entries,previous?.items||[]).slice(0,4000)
 const posts=parser.combine(articles,previous?.articles||[]).slice(0,1500)
 const keys=new Map()
 for(const row of [...items,...posts]){
  if(!keys.has(row.url))keys.set(row.url,prior.get(row.url)?.id||idFor(row.url))
 }
 await Promise.all([...items,...posts].map(async row=>{row.id=await keys.get(row.url)}))
 return {kind:'suat-public/2',checked,success:success||(articles.length?checked:previous?.success)||0,items,articles:posts,reports:[...history.values()],completed,total:total+articles.length}
}
