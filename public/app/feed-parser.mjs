// Pure parsers shared by Windows, the self-hosted service and the signed phone client.
// No script execution, transport or persistence. The caller provides the URL identifier.
import {parseDocument,DomUtils as D} from 'htmlparser2'
export function feedParser(hash){
const bookBase='https://suat-handbook.netlify.app'
const groups={
 '校园':'w47 w48 w52 w1316 w1129 w1623 w2310 w51 w282 l8 ygNews bmeNews intlNews microNews microReport microStudy basicNews lifeReport xxNews',
 '通知':'w112 l9 w1315 w1522 w1624 w1723 w225 w2923 w3021 w283 w328 aiNotice',
 '讲座':'w1410 w1125 w1126 w1213 w1516 w1616 w1721 w2311 w2118 w2211 l11 l32 siatlecture w2613',
 '活动':'w1916 w1416 w1521 w284 w2924 w1210 w1911 w3150 siata pharmEvents synbioEvents lifeStudents xxMoral xxStudy xxSports xxArt xxPractice',
 '科研':'w49 w50 w1124 w1515 w1719 w2339 w2212 w3147 pharmResearch cgtNews',
 '机会':'w1913 w1419 w1222 w1526 camp w332 w333 camp97 camp98 masterNews phdNews bmeStudy'
}
const fields=Object.fromEntries(Object.entries(groups).flatMap(([name,ids])=>ids.split(' ').map(k=>[k,name])))
// Keep the permanent article address. School sites often paste a full share
// link with viewer-specific fields, sometimes clipped by the CMS.
const postFields=['__biz','mid','idx','sn']
function articleURL(raw){
 try{
  const u=new URL(raw)
  if(u.protocol!=='https:'||u.hostname!=='mp.weixin.qq.com'||u.username||u.password||u.port||u.href.length>8192)return ''
  if(/^\/s\/[\w-]{6,120}\/?$/.test(u.pathname))return u.origin+u.pathname.replace(/\/$/,'')
  if(u.pathname==='/s'&&postFields.every(k=>u.searchParams.getAll(k).length===1&&/^[\w+/=.-]{1,160}$/.test(u.searchParams.get(k))))
    return u.origin+'/s?'+new URLSearchParams(postFields.map(k=>[k,u.searchParams.get(k)]))
 }catch{}
 return ''
}
function safeURL(s,source){
 try{
  const u=new URL(s,source)
  if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.port||!/(^|\.)(suat-sz\.edu\.cn|siat\.ac\.cn|mp\.weixin\.qq\.com|suat-handbook\.netlify\.app)$/.test(u.hostname))return ''
  u.protocol='https:';u.hash=''
  if(u.hostname==='mp.weixin.qq.com')return articleURL(u.href)
  return u.href.length<=540?u.href:''
 }catch{return ''}
}
const norm=s=>String(s||'').normalize('NFKC').replace(/[\u200b-\u200f\ufeff]/g,'').replace(/\s+/gu,' ').trim()
const full=/(20[12]\d)\s*[年./-]\s*(\d{1,2})\s*[月./-]\s*(\d{1,2})(?!\d)\s*日?/
const backwards=/^(\d{1,2})[\s/]+(20[12]\d)[.-](\d{1,2})(?![\d.-])/
const reverseYear=/^(\d{1,2})[.-](\d{1,2})\s+(20[12]\d)(?!\d)/
const yearFirst=/^(20[12]\d)\s+(\d{1,2})[.-](\d{1,2})(?!\d)/
const siatLists={camp:'/jyjx/zsxx/xly/',camp97:'/jyjx/zsxx/sszs/',camp98:'/jyjx/zsxx/bszs/',siata:'/yxsh/xshd/',w3150:'/siatxww/xshd/',w3147:'/siatxww/kyjz/'}
function validDate(y,m,d){
 const v=[y,String(m).padStart(2,'0'),String(d).padStart(2,'0')].join('-')
 return !Number.isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v?v:''
}
function extractDate(text){
 let m=text.match(backwards)
 if(m)return validDate(m[2],m[3],m[1])
 m=text.match(reverseYear)
 if(m)return validDate(m[3],m[1],m[2])
 m=text.match(yearFirst)
 if(m)return validDate(...m.slice(1))
 m=text.match(full)
 return m?validDate(...m.slice(1)):''
}
function dateContext(name,body){
 const index=body.indexOf(name.slice(0,Math.min(name.length,40)))
 if(index<0)return ''
 const start=body.slice(Math.max(0,index-19),index).match(/(?:\d{1,2}[\s/]+20[12]\d[.-]\d{1,2}|20[12]\d[-.]\d{1,2}[-.]\d{1,2})\s*$/)?.[0]||''
 return (start+' '+body.slice(index,index+name.length+210)).trim()
}
const timeRE=/([01]?\d|2[0-3]):([0-5]\d)(?::\d\d)?(?:\s*[-–~—至]\s*([01]?\d|2[0-3]):([0-5]\d))?/
const excluded=/名单|拟录取|拟推荐|人员公示|学籍异动|处分决定|评审结果|申请结果|审核结果|评选结果|选拔结果|复试结果|招聘结果|推荐结果|情况公示|公示表|获奖公示|^公示|结果公示|奖学金公示|[\w.-]+@[\w.-]+\.\w+|1[3-9]\d{9}|下载次数|【附件|上一页|下一页/
function cleanTitle(raw,k){
 let title=raw.replace(/^【\s*20\d\d年\d{1,2}月\d{1,2}日[^】]*】/,'')
 .replace(backwards,'').replace(reverseYear,'').replace(yearFirst,'').replace(/^20[12]\d[年./-]\d{1,2}[月./-]\d{1,2}日?/,'')
 .replace(/^\s*\d{1,2}\s*\/\s*\d{1,2}\s+/,'').replace(/^\s*\d{1,2}:\d{2}(:\d\d)?\s*/,'').trim()
 .split(/\s+(?:日\s*期\s*:|地\s*点\s*:|时\s*间\s*:|主讲人\s*:|详情\+?|查看详情|点击查看|学校介绍|摘要\s*:|20[12]\d[.-]\d{1,2}[.-]\d{1,2}|20[12]\d年\d{1,2}月\d{1,2}日)/)[0]
 .replace(/\s*(?:详情\+|View More|Read More|more\+?)$/i,'').trim()
 title=title.replace(/^\d{1,2}\.\d{1,2} +(?=[\u4e00-\u9fff])/,'').replace(/^(?:20\d\d\s+)?(诚聘英才)\s*\|\s*/,'').replace(/\s+活动时间.*/,'').replace(/\s*\d{2}-\d{2}\s*查看更多$/,'')
 if(['w47','w48','w49','w50','w51','w52','w3147','w2923','w1210','w1315','w1522','w1624','w1723','w1419','w1316','w1129','w1623','w2310','w1222','w1526','w1515','w1124','w1719'].includes(k)&&/[\u4e00-\u9fff]/.test(title)){
  title=title.split(/(?<![|｜])\s+(?=(?:近日|日前|近期|根据|为积极|为深入|为进一步|各位|为鼓励|为加快|为贯彻|为推动|深圳理工大学|关于印发|我校|[1-9]\d?月\d{1,2}日|(?:19|20)\d{2}年|【摘要】|一、))/)[0]
  if(k==='w2310'&&title.startsWith('Nature |'))title=title.split(' 在脑机')[0]
  if(title.length>54&&title.indexOf(' ')>=14)title=title.split(' ')[0]
 }
 return title.replace(/\s*(?:深理要闻|综合新闻|科研进展|产业动态|媒体深理)$/,'').trim().replace(/\s+\|$/,'').trim().slice(0,155)
}
const datedHeadings=new Set(['w332','w333','masterNews','phdNews','pharmResearch','ygNews','basicNews','w1416','bmeNews','bmeStudy'])
function normalizeItem(source,pair,body=''){
 let [link,label,ctx,hasPublisherDate]=pair
 const {id:k,url:base,title:sourceName}=source, url=safeURL(link,base)
 if(!url||!/(?:\/info\/\d+\/\d+\.htm|\/col\d+\/\d+|mp\.weixin\.qq\.com\/s|\/t20\d{6}_\d+\.html?|\/20\d{4}\/)/.test(url))return
 let raw=norm(label)
 if(raw.length<5||raw.length>1000)return
 if(k==='siatlecture'&&!/^【20/.test(raw))return
 if(siatLists[k]&&(!url.startsWith('https://www.siat.ac.cn'+siatLists[k])||!/\/20\d{4}\/t20\d{6}_\d+\.html?$/.test(url)))return
 if(k==='w2211'&&/^20\d\d-\d\d-\d\d/.test(raw))return
 let title=hasPublisherDate?raw.slice(0,155):cleanTitle(raw,k)
 if(title.length<5||/^(?:深圳理工大学|中国科学院深圳先进技术研究院|校园文化|研究生招生信息|相关链接|读者荐购|[0-9 .:/-]+)$/.test(title))return
 if(excluded.test(title)||/咨询电话|联系人|阅读原文|参会方式|^活动地点|^日期/.test(title))return
 const context=norm(ctx)||dateContext(raw,body)
 let date=datedHeadings.has(k)?extractDate(context):extractDate(raw)||extractDate(context)
 if(['w47','w48','w49','w50','w51','w52'].includes(k)){
    const tail=context.match(/(?:深理要闻|综合新闻|科研进展|产业动态|学术交流|媒体深理)\s+(20\d\d-\d\d-\d\d)/)
    date=tail?.[1]||extractDate(raw.slice(-16))||''
 }
 if(k==='w1419')date=''
 if(k==='w3147'&&!date)date=extractDate(url.replace(/t(20\d\d)(\d\d)(\d\d)_/,'$1-$2-$3'))
 if(!date&&!/mp\.weixin\.qq\.com/.test(url)&&!['w1419','w2924','w1213','w2212'].includes(k))return
 const group=fields[k]
 let event='',time='',end='',location=''
 if(group==='讲座'){
    if(k==='siatlecture'&&/^【20/.test(raw)){event=extractDate(raw);date=''}
    else if(['w2613','w2118','w1616'].includes(k)){
      event=extractDate(context);date=''
      const tm=context.match(timeRE)
      if(tm&&event){time=tm[1].padStart(2,'0')+':'+tm[2];end=tm[3]?tm[3].padStart(2,'0')+':'+tm[4]:''
       location=context.split(' | ')[1]?.slice(0,60)||''}
    }else if(['w1410','w1125','w1126','w2311','w2211'].includes(k)){
      const part=context.slice(Math.max(0,context.indexOf(title.slice(0,16))))
      const timed=part.slice(0,title.length+110).match(/(20\d\d[年.-]\s*\d{1,2}[月.-]\s*\d{1,2}日?)\s*(?:\([^)]{1,10}\))?\s*(\d{1,2}:\d\d[^\s]{0,10})(?:\s*地\s*点\s*:\s*|\s+)?([^\s]{0,60})/)
      if(timed){
       event=extractDate(timed[1]);const tm=timed[2].match(timeRE)
       if(tm) {time=tm[1].padStart(2,'0')+':'+tm[2];end=tm[3]?tm[3].padStart(2,'0')+':'+tm[4]:''}
       if(/^(?:天[权璇枢玑]|开阳|玉衡|瑶光|曙光|袁庚|先行|主校区|深圳理工|光明校区|深圳先进院|西丽|图书馆)/.test(timed[3]))location=timed[3].split(/主讲人|报告人|主持人|日期|腾讯会议/)[0].slice(0,42)
       if(event===date&&!backwards.test(context))date=''
      }
    }
 }
 if(url.endsWith('t20261224_8329040.html')){date='2026-12-24';event='2026-12-29';time='14:00';end='16:00';location='深圳先进院 A602 会议室'}
 if(url==='https://www.siat.ac.cn/yxsh/jzxx/202612/t20261225_8330348.html'){date='2026-12-25';event='2026-12-28';time='09:00';end='12:00';location='深圳先进院 F8 会议室'}
 if(!date&&!event&&!['w1419','w2924','w1213','w2212'].includes(k)&&(!/mp\.weixin/.test(url)||title.length<10))return
 return {id:hash(url),title,source:k,sourceName,url,group,date,event,time,end,location}
}
function itemsFor(source,links,body){
 const cleaned=norm(body)
 const unique=new Map()
 for(const entry of links){
  const item=normalizeItem(source,entry,cleaned)
  if(item&&!unique.has(item.id))unique.set(item.id,item)
 }
 return [...unique.values()]
}
function textOf(n){
 if(!n)return ''
 if(n.type==='text')return n.data
 if(/^(?:style|noscript|script|svg|template|iframe)$/.test(n.name))return ''
 return (n.children||[]).map(textOf).join(' ')
}
function extract(source,html){
 const doc=parseDocument(html)
 const entries=D.findAll(el=>el.name==='a'&&!!el.attribs.href,doc.children).flatMap(el=>{
  const href=safeURL(el.attribs.href,source.url)
  if(!href)return []
  const inside=(find)=>norm(textOf(D.findOne(find,el.children||[])))
  const cls=c=>n=>(n.attribs.class||'').split(/\s+/).includes(c)
  if(siatLists[source.id]){
    const headline=inside(n=>n.name==='h4'),stamp=inside(cls('date'))
    if(!headline||!extractDate(stamp))return []
    return [[href,headline,stamp]]
  }
  if(source.id==='w2118'){
    const headline=inside(n=>n.name==='h4')
    const lines=D.findAll(n=>n.name==='p',el.children).map(n=>norm(textOf(n)))
    if(headline&&extractDate(lines[0]||''))return [[href,headline,lines[0]+' | '+(lines[1]||'')]]
  }
  if(source.id==='w1616'){
    const headline=inside(n=>n.name==='h4')
    const stamp=inside(cls('d1'))+' '+inside(cls('d2'))
    const time=inside(cls('date-time')).match(timeRE)?.[0]||''
    if(headline&&extractDate(stamp))return [[href,headline,stamp+' '+time]]
  }
  if(source.id==='w2613'){
    const headline=inside(n=>n.name==='h3'),stamp=inside(cls('date')),address=inside(cls('address'))
    return headline&&extractDate(stamp)?[[href,headline,stamp+' | '+address]]:[]
  }
  // In these lists the visible date is split across text nodes. Read the
  // publisher's timestamp ahead of any date in the article or its description.
  if(['w1416','bmeNews','bmeStudy'].includes(source.id)){
    const date=extractDate(inside(cls('time')))
    const h=norm(el.attribs.title||inside(n=>n.name==='h4'||cls('tit')(n)))
    if(date&&h)return [[href,h,date,true]]
    // A duplicate photo link with the same title may precede the dated text link.
    if(!norm(textOf(el)))return []
  }
  if(datedHeadings.has(source.id)){
    const stamp=inside(cls('time'))||inside(cls('date'))
    const h=inside(n=>n.name==='h4'||cls('tit')(n))
    const split=stamp.match(/^(\d{1,2})\s*[.\/-]\s*(\d{1,2})\s*(?:\/\s*)?(20\d\d)$/)
    const date=split?validDate(split[3],split[1],split[2]):extractDate(stamp)
    if(h&&stamp)return date?[[href,h,date,true]]:[]
  }
  const txt=norm(textOf(el)),att=norm(el.attribs.title)
  let li=el
  for(let i=0;i<4&&li.parent&&!['li','dt','tr'].includes(li.name);++i)li=li.parent
  let ctx=norm(textOf(li));if(ctx.length>700||!['li','dt','tr'].includes(li.name))ctx=txt
  const heading=['w1125','w1126','w1213','w1522','w1516','w1721','w2923','w2311','w1410','microNews','microReport','microStudy','bmeNews','pharmEvents','lifeStudents','lifeReport','synbioEvents','cgtNews'].includes(source.id)?inside(n=>['h4','h5'].includes(n.name)||cls('tit')(n)||cls('bt')(n)):''
  const title=heading||(source.id==='w2211'&&att?att:att.length>=8&&txt.includes(att.slice(0,8))?att:txt)
  if(source.id==='w2211')ctx=title+' '+txt
  if(ctx===txt&&!extractDate(ctx))ctx=''
  return [[href,title,ctx]]
 })
 return itemsFor(source,entries,textOf(doc))
}
function order(a,b){return (b.event||b.date||'').localeCompare(a.event||a.date||'')||a.id.localeCompare(b.id)}
function combine(...lists){
 const urls=new Map(),titles=new Map(),result=[]
 for(const item of lists.flat()){
   if(!item?.title||!item.url)continue
   const canonical=item.source==='book'?item.url.replace(/\/$/,''):/^https?:\/\/mp\.weixin\.qq\.com\//i.test(item.url)?safeURL(item.url):item.url
   if(!canonical)continue
   const originals=Array.isArray(item.originals)?Array.from(new Set(item.originals.map(articleURL).filter(Boolean))):null
   const key=norm(item.title).toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')+'|'+(item.event||item.date||canonical)+'|'+(item.time||'')
   let current=urls.get(canonical)||titles.get(key)
   if(current){
     const other=new Set([...(current.also||[]),item.source,...(item.also||[])].filter(v=>v&&v!==current.source))
     if(other.size)current.also=[...other]
     if(current.url===canonical&&!current.date&&item.date)current.date=item.date
     if(item.event&&item.event===current.event&&(!item.time||!current.time||item.time===current.time)){
       for(const field of ['time','end','location','date'])if(!current[field]&&item[field])current[field]=item[field]
     }
     if(current.source==='book'&&originals?.length)current.originals=[...new Set([...(current.originals||[]),...originals])].slice(0,32)
     urls.set(canonical,current)
     continue
   }
   current={...item,id:item.id||hash(canonical),url:canonical}
   if(originals)current.originals=originals.slice(0,32)
   urls.set(canonical,current);titles.set(key,current);result.push(current)
 }
 return result.sort(order)
}
function briefing(url,name){
 const m=url.match(/^https:\/\/suat-handbook\.netlify\.app\/briefing\/(20\d\d-(?:\d\d-\d\d|w\d\d))\/?$/i)
 if(!m)return null
 url=url.replace(/\/$/,'')
 const weekly=/w/i.test(m[1])
 if(weekly?(Number(m[1].slice(-2))<1||Number(m[1].slice(-2))>53):!validDate(...m[1].split('-')))return null
 let date=m[1]
 if(weekly){
   const t=new Date(date.slice(0,4)+'-01-04T00:00:00Z')
   t.setUTCDate(t.getUTCDate()-(t.getUTCDay()+6)%7+7*(Number(date.slice(-2))-1)+6)
   date=t.toISOString().slice(0,10)
 }
 const title=norm(name).replace(/\s*(?:\||-)\s*(?:深理工手册|深圳理工大学手册).*$/,'').slice(0,140)
 return {id:hash(url),title:title||m[1]+(weekly?' 深理工周报':' 深理工简报'),group:'简报',source:'book',sourceName:'万事通团队 · 学生手册',url,date,weekly,event:'',time:'',end:'',location:''}
}

function briefIndex(sitemap,known){
 const links=new Set([...sitemap.matchAll(/<loc>\s*(https:\/\/suat-handbook\.netlify\.app\/briefing\/20\d\d-(?:\d\d-\d\d|w\d\d))\/?\s*<\/loc>/gi)].map(m=>m[1]))
 const existing=new Map(known.filter(n=>n.source==='book').map(n=>[n.url.replace(/\/$/,''),n]))
 const items=[...links].flatMap(url=>{
   const n=briefing(url)
   if(!n)return []
   const old=existing.get(url)
   return [{...n,...old,id:n.id,url}]
 })

 return items
}
function briefDetail(item,html){
  const root=parseDocument(html)
  const h=D.findOne(el=>el.name==='h1',root.children)
  if(!h)return false
  item.title=norm(D.textContent(h)).slice(0,140)||item.title
  item.originals=[...new Set(D.findAll(el=>el.name==='a'&&/^https:\/\/mp\.weixin\.qq\.com\/s[/?]/.test(el.attribs.href),root.children).map(a=>safeURL(a.attribs.href)).filter(Boolean))].slice(0,32)

  item.readDetail=true
  return true
}
return {fields,bookBase,itemsFor,extract,combine,briefing,norm,articleURL,safeURL,validDate,order,hash,briefIndex,briefDetail}
}
export function accountParser(accounts,{norm,articleURL,hash}){
const validDay=v=>typeof v==='string'&&/^20\d\d-[01]\d-[0-3]\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().startsWith(v)
const findAccount=s=>{
 const key=n=>norm(n).replace(/[\s·]/g,'').toUpperCase()
 return accounts.find(a=>key(a.name)===key(s)||a.name.endsWith('书院')&&key(a.name.slice('深圳理工大学'.length))===key(s))
}
const groupFor=(title,section)=>({notice:'通知',deadline:'机会',activity:'活动',research:'科研',campus:'校园'})[section]||(/招聘|招募|奖学金|申报/.test(title)?'机会':/通知|停课|申请|开放|闭馆|报名|公示/.test(title)?'通知':/讲座|论坛|报告会/.test(title)?'讲座':/赛|活动|征集/.test(title)?'活动':/成果|研究进展/.test(title)?'科研':'校园')
function item(account,record,channel){
 const url=articleURL(record.sourceUrl),title=norm(record.title||record.quickLabel).slice(0,155)
 if(!account||!url||!title||!accounts.some(a=>a.id===account.id))return null
 const date=validDay(record.publishedDate)?record.publishedDate:''
 return {id:hash(url),source:account.id,sourceName:account.name,account:account.id,title,url,date,group:groupFor(title,record.section),
   event:'',time:'',end:'',location:'',channel,expires:validDay(record.expiresAt)?record.expiresAt:'',timing:norm(record.timeOrDeadline).slice(0,78)}
}
function teamJSON(text,date){
 const data=JSON.parse(text)
 if(data.date!==date||data.publishedDaily===false||!Array.isArray(data.items))return []
 return data.items.slice(0,80).map(r=>r&&item(findAccount(r.sourceName),r,'handbook')).filter(Boolean)
}
function fromPage(text){
 const doc=parseDocument(text)
 const all=(n,k)=>D.findAll(e=>e.name===k,n.children||[])
 const rows=[]
 for(const el of all(doc,'li')){
   const parts=all(el,'span'),by=k=>parts.find(e=>e.attribs.class?.split(/\s+/).includes('briefing-glance-'+k))
   if(!by('source'))continue
   const link=all(by('source'),'a')[0]?.attribs.href
   const account=findAccount(D.textContent(by('source')).split('·').map(v=>v.trim()).find(Boolean))
   const title=norm(el.children.filter(e=>e.type==='text').map(e=>e.data).join(' '))
   const source=all(doc,'p').find(e=>e.attribs.class?.includes('briefing-source')&&all(e,'a').some(a=>a.attribs.href===link))
   const publishedDate=source?D.textContent(source).match(/20\d\d-\d\d-\d\d/)?.[0]:''
   const a=item(account,{sourceUrl:link,title,publishedDate},'handbook')
   if(a)rows.push(a)
 }
 return rows
}

return {validDay,item,teamJSON,fromPage}
}
