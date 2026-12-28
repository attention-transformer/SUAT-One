'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {accounts,accountsService,teamJSON,readingCover,mergeArticles,articleURL,syncTeam}=require('../server/accounts.cjs')
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os')
const a=accounts[0],stamp=Date.parse('2026-12-20T18:31:05Z'),day='2026-12-21'
const post=(who=a)=>readingCover(who,{title:'样例 • 通知',reviewId:who.bookId+'_test~slug_'+who.id,publishTime:stamp/1000,bookId:who.bookId,private:'secret'})
const team={date:day,items:[{sourceName:a.name,sourceUrl:post().url,title:'合并',publishedDate:day,timeOrDeadline:'12月31日',expiresAt:'2026-12-31',section:'deadline'}]}
test('11 个固定公众号，原文链接限可信域及路径，排除跟踪参数和错误归属',()=>{
 assert.equal(accounts.length,11)
 for(const k of ['id','name','bookId'])assert.equal(new Set(accounts.map(x=>x[k])).size,11)
 for(const x of accounts){
  assert.match(x.bookId,/^MP_WXS_\d+$/)
  assert.equal(post(x).account,x.id);assert.equal(post(x).date,day)
  assert(!JSON.stringify(post(x)).includes('secret'))
  assert.equal(post(x).url,'https://mp.weixin.qq.com/s/test_slug_'+x.id)
 }
 assert.equal(readingCover(a,{title:'错号',reviewId:accounts[1].bookId+'_testabcdefghijk'}),null)
 assert.equal(articleURL(post().url+'?session=test'),post().url)
 for(const url of ['https://mp.weixin.qq.com.invalid/s/abcde1234','http://mp.weixin.qq.com/s/abcde1234','https://mp.weixin.qq.com:90/s/abcde1234','https://mp.weixin.qq.com/s?x=1','javascript:alert(1)'])assert.equal(articleURL(url),'')
 assert.equal(readingCover(a,{title:'示例',url:post().url,publishedDate:'2026-12-20T18:31:05Z'}).date,day)
})
test('简报和直接读取共享原文去重，多日刷新保留最早收录时间和有效日期',async()=>{
 const arr=teamJSON(JSON.stringify(team),day)
 assert.equal(arr.length,1)
 assert.equal(teamJSON(JSON.stringify({...team,publishedDaily:false}),day).length,0)
 const merged=mergeArticles([{...post(),date:'',observed:'2026-12-29'}],[{...post(),date:'',observed:'2026-12-23'}],arr)
 assert.equal(merged.length,1);assert(merged[0].alsoTeam);assert.equal(merged[0].channel,'reader')
 assert.equal(merged[0].date,day);assert.equal(merged[0].observed,'2026-12-23');assert.equal(merged[0].expires,'2026-12-31')
 const {issues}=await import('../public/app/mp-issues.mjs')
 const sample=[...merged,...merged,{...post(accounts[1]),date:'',observed:'2026-12-27'},{...post(accounts[2]),date:'2026-12-28'}, {date:'2026-12-27',url:'invalid'}]
 const weeks=issues(sample,true)
 assert.equal(weeks.length,2);assert.equal(weeks[1].items.length,2)
 assert.equal(weeks[1].start,day);assert.equal(weeks[1].end,'2026-12-27');assert.equal(weeks[1].undated,1)
 assert.equal(issues(sample).length,3)
})
test('新日报在历史队列之前，即使简报有暂时故障后续仍能补录',async()=>{
 const log=[]
 const result=await syncTeam({now:stamp,gap:0,download:async url=>{
   log.push(url)
   if(url.endsWith('/sitemap.xml'))return Array.from({length:18},(_,i)=>'<loc>https://suat-handbook.netlify.app/briefing/2026-w'+(30+i)+'</loc>').join('')
   if(url.endsWith('/'+day+'.json'))return JSON.stringify(team)
   throw new Error('HTTP 503')
 }})
 assert.equal(result.items.length,1)
 assert(log[1].endsWith(day+'.json'))
 assert.deepEqual(result.history,[day])
 assert(result.failed)
})
test('用户同意后按 2 小时间隔依次更新，限频与重新登录立即停止，重启保留已读到的公开资料',async t=>{
 const base=await fs.mkdtemp(path.join(os.tmpdir(),'suat-reader-'))
 t.after(()=>fs.rm(base,{recursive:true,force:true}))
 let now=stamp,n=0,personal=false,stop='',at=0
 const clock=()=>now
 const opts={base,clock,pause:0,download:async()=>{throw Error('HTTP 404')},
   reader:{open:async v=>{if(v)personal=true;return {}},visible:()=>personal,close:async()=>{personal=false}},
   read:async (page,acct)=>{n++;return n===at?{state:stop}:{state:'ok',items:[post(acct)]}}}
 const service=accountsService(opts)
 await service.load()
 const command=async mode=>{assert(await service.command(mode,true));await service.idle()}
 assert(!await service.command('direct',false));assert(!await service.command('direct',true))
 await command('login')
 assert.equal(n,0)
 await command('direct')
 assert.equal(n,11);assert.equal(service.items().length,11)
 assert.equal(service.status().sources.filter(s=>s.state==='ok').length,11)
 assert(!await service.command('direct',true))
 now+=7199000;service.tick();await service.idle()
 assert.equal(n,11)
 now+=1001;stop='pause';at=14;service.tick();await service.idle()
 assert.equal(n,14);assert.equal(service.status().sources[2].state,'pause')
 assert(service.status().enabled)
 now+=7200000;stop='login';at=15;service.tick();await service.idle()
 assert.equal(n,15);assert(!service.status().enabled);assert(service.status().waiting)
 now+=7200000;service.tick();await service.idle();assert.equal(n,15)
 await service.shutdown()
 const next=accountsService(opts)
 await next.load();assert(!next.status().enabled);assert.equal(next.items().length,11);await next.shutdown()
})
test('学校栏目的微信原文按有效链接去重，没有匹配的业务标识不推断作者',async()=>{
 const {accountArticles,publicKey,isOriginal}=await import('../public/app/mp-issues.mjs')
 const {mergeHeadlines}=await import('../public/app/state.mjs')
 const biz=btoa(a.bookId.slice('MP_WXS_'.length))
 const link='https://mp.weixin.qq.com/s?__biz='+biz+'&mid=7&idx=1&sn=exampletest0302'
 const col={id:'example',url:link+'&scene=4',title:'示例',date:'2026-12-04',source:'test',sourceName:'示例栏目'}
 const web=[col,{...col,url:link+'&extra=1'},{...col,url:post().url+'?a=1'},{...col,url:link.replace(biz,'bm90LWxpc3RlZA==')}]
 const posts=accountArticles(web,[post()])
 assert.equal(publicKey(col.url),publicKey(link))
 assert.equal(posts.length,2)
 assert.equal(posts[1].channel,'column')
 assert.equal(posts[1].account,a.id)
 const all=mergeHeadlines(web,posts).filter(isOriginal)
 assert.equal(all.length,3)
 assert.equal(all.filter(x=>x.account===a.id).length,2)
 assert.equal(isOriginal({url:'https://mp.weixin.qq.com.invalid/s/testtest'}),false)
})

const targetRaw='https://raw.githubusercontent.com/kale2222/suat-handbook/main/data/briefings/'+day+'.json'
const targetContents='https://api.github.com/repos/kale2222/suat-handbook/contents/data/briefings/'+day+'.json?ref=main'
function contentsEnvelope(data=team,fields={}){
 const raw=Buffer.from(JSON.stringify(data))
 return JSON.stringify({type:'file',path:'data/briefings/'+day+'.json',encoding:'base64',content:raw.toString('base64').replace(/.{50}/g,'$&\n'),size:raw.length,...fields})
}
test('公开简报超时后通过同一仓库的文件接口补读一次，保留正常的去重及来源判断',async()=>{
 const calls=[]
 const result=await syncTeam({now:stamp,days:1,gap:0,download:async(url,signal,extra)=>{
  calls.push([url,extra])
  if(url.endsWith('/sitemap.xml'))return ''
  if(url===targetRaw)throw new DOMException('timeout','TimeoutError')
  if(url===targetContents)return contentsEnvelope()
  throw Error('unexpected')
 }})
 assert.equal(calls.length,3)
 assert.deepEqual(calls[1],[targetRaw,['raw.githubusercontent.com']])
 assert.deepEqual(calls[2],[targetContents,['api.github.com']])
 assert.equal(result.failed,0)
 assert.equal(result.items.length,1)
 assert.equal(result.items[0].url,team.items[0].sourceUrl)
 assert.deepEqual(result.history,[day])
})
test('未发布、拒绝、限频、证书错误以及主动取消时不改用其他入口',async()=>{
 for(const e of ['HTTP 404','HTTP 403','HTTP 429','HTTP 401','cert','cancel']){
  const calls=[],ctrl=new AbortController()
  const p=syncTeam({now:stamp,days:1,gap:0,signal:ctrl.signal,download:async url=>{
   if(url.endsWith('/sitemap.xml'))return ''
   calls.push(url)
   if(e==='cancel'){ctrl.abort();throw new DOMException('timeout','TimeoutError')}
   if(e==='cert')throw Error('certificate',{cause:{code:'CERT_HAS_EXPIRED'}})
   throw Error(e)
  }})
  if(e==='cancel')await assert.rejects(p)
  else {const r=await p;assert.equal(r.failed,e==='HTTP 404'?0:1);assert.deepEqual(r.history,[])}
  assert.deepEqual(calls,[targetRaw])
 }
})
test('备用返回需核对路径、日期、编码、长度，未发布日不计为断网',async()=>{
 const read=async pack=>syncTeam({now:stamp,days:1,gap:0,download:async url=>{
  if(url.endsWith('/sitemap.xml'))return ''
  if(url===targetRaw)throw Error('network',{cause:{code:'UND_ERR_CONNECT_TIMEOUT'}})
  if(!pack)throw Error('HTTP 404')
  return pack
 }})
 const none=await read('');assert.equal(none.failed,0);assert.deepEqual(none.items,[])
 for(const bad of [contentsEnvelope(team,{type:'dir'}),contentsEnvelope(team,{path:'other.json'}),contentsEnvelope(team,{encoding:'utf8'}),contentsEnvelope(team,{size:2}),contentsEnvelope({...team,date:'2026-12-12'}),contentsEnvelope(team,{content:'!@#$'})]){
   const r=await read(bad);assert.equal(r.failed,1);assert.equal(r.items.length,0);assert.deepEqual(r.history,[])
 }
})

test('单轮公开文件补读有上限，接口要求稍后重试时结束本轮补读',async()=>{
 for(const status of [429,403,502]){
  let calls=0
  const result=await syncTeam({now:stamp,days:8,gap:0,download:async url=>{
   if(url.endsWith('/sitemap.xml'))return ''
   if(new URL(url).hostname==='raw.githubusercontent.com')throw new DOMException('timeout','TimeoutError')
   calls++;throw Error('HTTP '+status)
  }})
  assert.equal(calls,status===502?4:1)
  assert.equal(result.failed,8)
  assert.deepEqual(result.items,[])
 }
})
