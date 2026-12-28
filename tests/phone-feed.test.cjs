'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {dueFeeds,pullPhone}=require('../public/app/phone-feed.mjs')
const {hash,extract}=require('../server/feeds.cjs')
const data=require('../public/data/campus.json')
const source=data.feeds.find(row=>row.id==='phdNews')
const page='<li><a href="/info/1008/1001.htm"><div class="time"><h3>12<span>/</span>16</h3><h6>2026<svg></svg></h6></div><div class="txt"><h4>2027年1月10日博士联合培养招生计划</h4></div></a></li>'
const book=dueFeeds([])[0]
const sitemap='<loc>https://suat-handbook.netlify.app/briefing/2026-12-12/</loc><loc>https://bad.invalid/2026-12-19</loc>'
const url='https://mp.weixin.qq.com/s/abcdefg012345'
const html='<h1>十二月日报</h1><ul><li>讲座报名入口 <span class="briefing-glance-source"><a href="'+url+'">深圳理工大学</a></span></li></ul>'
const start=Date.UTC(2026,11,27)
test('手机和桌面目录使用相同 ID，更新简报时不访问任意外链',async()=>{
 const seen=[]
 const get=async id=>{seen.push(id);return ({book:sitemap,'brief-2026-12-12':html,phdNews:page})[id]}
 const r=await pullPhone({queue:[source,book],seed:[],get,gap:0,clock:()=>start})
 assert.equal(r.completed,2)
 assert.equal(r.total,3)
 assert.deepEqual(seen.filter(s=>!s.startsWith('daily-')).sort(),['book','brief-2026-12-12','phdNews'])
 assert.equal(seen.filter(s=>s.startsWith('daily-')).length,4)
 const fresh=r.items.find(item=>item.source==='phdNews')
 assert.deepEqual(fresh,extract(source,page)[0])
 assert.equal(r.items.find(item=>item.source==='book').title,'十二月日报')
 assert.equal(r.articles[0].id,hash(url))
 assert.equal(r.articles[0].sourceName,'深圳理工大学')
 assert.deepEqual(dueFeeds([source],r,start+3600_000),[])
 assert.equal(dueFeeds([source],r,start+6*3600_000).length,2)
 seen.length=0
 const second=await pullPhone({queue:[book],seed:[],previous:r,get,gap:0,clock:()=>start+1e5})
 assert.deepEqual(seen.filter(s=>!s.startsWith('daily-')),['book'])
 assert.equal(second.articles.length,1)
 assert.equal(second.items.length,2)
})
test('手机仅重试失败栏目，保留原记录和最后成功时间，手动刷新有间隔',async()=>{
 const success=await pullPhone({queue:[source,book],seed:[],get:async id=>id==='phdNews'?page:sitemap,gap:0,clock:()=>start})
 const time=start+350000
 const fail=await pullPhone({queue:[source],seed:[],previous:success,get:async()=>{throw Error('HTTP 503')},gap:0,clock:()=>time})
 assert.equal(fail.total,0)
 assert.deepEqual(fail.items,success.items)
 const row=fail.reports.find(r=>r.id===source.id)
 assert.equal(row.success,start)
 assert.equal(row.reason,'HTTP 503')
 assert.equal(row.failures,1)
 assert.deepEqual(dueFeeds([source],fail,time+60001,true,true).map(x=>x.id),[source.id])
 assert.deepEqual(dueFeeds([source],fail,time+10000,true,true),[])
 assert.deepEqual(dueFeeds([source],{reports:[success.reports.find(r=>r.id==='book')]},time,true,true),[source])
 const tls=await pullPhone({queue:[source],seed:[],previous:fail,get:async()=>{throw Object.assign(Error('sensitive detail'),{code:'tls'})},gap:0,clock:()=>time+100000})
 assert.match(tls.reports.find(r=>r.id===source.id).reason,/安全连接/)
 assert.doesNotMatch(JSON.stringify(tls),/sensitive/)
 assert.deepEqual(dueFeeds([source],fail,time+1,true).map(x=>x.id),['book'])
 assert.deepEqual(dueFeeds([source],fail,time+10000),[])
 assert.deepEqual(dueFeeds([source],fail,time+1800000).map(x=>x.id),[source.id])
})
test('手机离开前台中断本轮请求，不把用户中断登记为栏目故障',async()=>{
 const ctrl=new AbortController()
 const result=await pullPhone({queue:[source,source],seed:[],gap:0,signal:ctrl.signal,get:async()=>page,progress:()=>ctrl.abort()})
 assert.equal(result.completed,1)
 assert.equal(result.reports[0].failures,0)
 const none=await pullPhone({queue:[source],seed:[],signal:ctrl.signal,get:()=>assert.fail()})
 assert.equal(none,null)
})
test('索引晚于公开数据时按日期补录，排除未发布、来源不明和重复原文',async()=>{
 const get=async id=>{
  if(id==='book')throw Error('HTTP 503')
  const date=id.slice(6)
  const article={sourceName:'SUAT学生工作',title:'校内合成测试',sourceUrl:url}
  return JSON.stringify({date,publishedDaily:date.endsWith('25'),items:[article,article,{...article,sourceName:'未知账号',sourceUrl:url+'2'}]})
 }
 const r=await pullPhone({queue:[book],seed:[],gap:0,get,clock:()=>start})
 assert.equal(r.items.length,0)
 assert.equal(r.articles.length,1)
 assert.equal(r.articles[0].observed,'2026-12-25')
 assert.equal(r.articles[0].account,'mpStudent')
 assert.equal(r.reports[0].count,0)
 assert.match(r.reports[0].reason,/补充/)
})
