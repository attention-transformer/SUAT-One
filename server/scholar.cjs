'use strict'
const {getText}=require('./refresh.cjs')
const cache=new Map()
const sources=['api.openalex.org','www.ebi.ac.uk','api.open-meteo.com']
const fetchJSON=async url=>JSON.parse(await getText(url,null,sources))
function clean(s,n=260){return typeof s==='string'?s.replace(/<[^>]*>/g,'').trim().slice(0,n):''}
async function cached(key,period,read){
 const entry=cache.get(key)
 if(entry&&entry.until>Date.now())return entry.promise
 if(cache.size>64)cache.delete(cache.keys().next().value)
 const pending=read().catch(error=>{cache.delete(key);throw error})
 cache.set(key,{until:Date.now()+period,promise:pending})
 return pending
}
async function papers(input={}){
 const q=clean(input.q,100)
 const scope=input.scope==='all'?'all':input.scope==='medical'?'medical':'suat'
 return cached(JSON.stringify([q,scope]),3600000,async()=>{
   if(scope==='medical'){
    const u=new URL('https://www.ebi.ac.uk/europepmc/webservices/rest/search')
    u.search=new URLSearchParams({query:q||'AFF:"Shenzhen University of Advanced Technology"',pageSize:'24',format:'json'}).toString()
    const x=await fetchJSON(u.href)
    return {at:Date.now(),total:x.hitCount,source:'Europe PMC',items:x.resultList.result.filter(a=>a.title&&a.id).map(a=>({
      title:clean(a.title),date:clean(a.firstPublicationDate||a.pubYear),venue:clean(a.journalTitle,130),authors:clean(a.authorString,150),
      url:'https://europepmc.org/article/'+encodeURIComponent(a.source)+'/'+encodeURIComponent(a.id),
      doi:clean(a.doi),access:a.isOpenAccess==='Y',id:'europe-'+clean(a.source)+'-'+clean(a.id)
    }))}
   }
   const u=new URL('https://api.openalex.org/works')
   u.searchParams.set('per_page',input.seed?'100':'25')
   u.searchParams.set('select','id,title,doi,publication_date,primary_location,authorships,open_access,is_retracted')
   if(scope==='suat')u.searchParams.set('filter','institutions.id:I4405255904')
   if(q)u.searchParams.set('search',q)
   else u.searchParams.set('sort','publication_date:desc')
   const x=await fetchJSON(u.href)
   return {at:Date.now(),total:x.meta.count,source:'OpenAlex',items:x.results.filter(a=>!a.is_retracted&&a.title&&/^https:\/\/openalex.org\/W\d+$/.test(a.id)).map(a=>({
     title:clean(a.title),date:clean(a.publication_date),venue:clean(a.primary_location?.source?.display_name,130),
     authors:(a.authorships||[]).slice(0,4).map(t=>clean(t.author?.display_name,60)).filter(Boolean).join(', ')+((a.authorships||[]).length>4?' 等':''),
     url:a.id,doi:clean(a.doi).replace(/^https?:\/\/doi.org\//,''),access:!!a.open_access?.is_oa,id:a.id.split('/').pop()
   }))}
 })
}
async function weather(){
 return cached('weather',1800000,async()=>{
   const url='https://api.open-meteo.com/v1/forecast?latitude=22.81&longitude=113.96&current=temperature_2m,weather_code,relative_humidity_2m,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FShanghai&forecast_days=5'
   const {current,daily}=await fetchJSON(url)
   if(!Number.isFinite(current?.temperature_2m)||!daily?.time?.length)throw new Error('暂时无法读取天气')
   return {at:Date.now(),current,daily}
 })
}
module.exports={papers,weather}
