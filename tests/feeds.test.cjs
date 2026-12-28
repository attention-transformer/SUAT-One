'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {extract,fields}=require('../server/feeds.cjs')
const data=require('../public/data/campus.json')
test('新栏目都附有公开页面和明确分类',()=>{
 const seen=new Set()
 for(const src of data.feeds){
  assert(!seen.has(src.id));seen.add(src.id)
  assert.equal(fields[src.id],src.group,src.id)
  assert.equal(new URL(src.url).protocol,'https:')
  assert.equal(data.resources.find(r=>r.id===src.id)?.url,src.url)
 }
})
test('硕博公告使用拆开的发布日期，避开标题中的学年和个人公示',()=>{
 const source={id:'phdNews',title:'博士招生公告',url:'https://yz.suat-sz.edu.cn/zsxx/bs/zsgg.htm'}
 const build=(id,date,label)=>`<li><a href="/info/1008/${id}.htm"><div class="time"><h3>${date}</h3><h6>2026<svg></svg></h6></div><div class="txt"><h4>${label}</h4></div></a></li>`
 const result=extract(source,build(1,'12<span>/</span>16','2027年1月10日博士联合培养招生计划')+build(2,'02/30','无效发布日期的公告')+build(3,'12/10','考生拟录取名单公示'))
 assert.equal(result.length,1)
 assert.equal(result[0].date,'2026-12-16')
 assert.equal(result[0].group,'机会')
 assert.equal(result[0].title,'2027年1月10日博士联合培养招生计划')
})
test('药学院页面取卡片日期，不用内文提及的另一日',()=>{
 const r=extract({id:'pharmResearch',title:'科研动态',url:'https://pharm.suat-sz.edu.cn/kxyj/kydt.htm'},'<a href="/info/1022/1734.htm"><div class="date"><div class="d1">05.18</div><div class="d2">/ 2026</div></div><h4>科研活动回顾与展望</h4><p>2026-05-15 举办</p></a>')
 assert.equal(r[0].date,'2026-05-18');assert.equal(r[0].title,'科研活动回顾与展望')
})
test('带图片的学生活动页面提取同卡片发布日期，不混淆新闻正文提及日期',()=>{
 const url='https://suat-sz.edu.cn/swyxgcxy/xwdt/zhxw.htm'
 const card=(id,date)=>'<li><div><a href="/info/1041/'+id+'.htm" title="参观学习报道"><img></a></div><div><a href="/info/1041/'+id+'.htm" title="参观学习报道">新闻标题<p>2026年11月12日开展</p><div class="time">'+date+'</div></a></div></li>'
 const results=extract({id:'w1416',title:'学生活动',url},card(10,'2026.12.10')+card(11,'2026.11.27'))
 assert.deepEqual(results.map(n=>n.date),['2026-12-10','2026-11-27'])
})
test('校方列表与历史缓存只保留微信原文定位字段，分享参数不同只算一次',()=>{
 const {articleURL,safeURL,combine}=require('../server/feeds.cjs')
 const link='https://mp.weixin.qq.com/s?__biz=MzI2MTU%3D&mid=1001&idx=2&sn=abcd1234'
 const shared=link+'&scene=12&sharer_shareinfo=someone&tracking='+'a'.repeat(700)+'#wx'
 assert.equal(safeURL(shared),link)
 assert.equal(articleURL(shared),link)
 assert.equal(safeURL(link+'&mid=42'),'')
 assert.equal(safeURL('https://mp.weixin.qq.com/s?__biz=X&mid=1&idx=2'),'')
 const short='https://mp.weixin.qq.com/s/abc123456_xyz'
 assert.equal(safeURL(short+'?from=chi&click_id=one'),short)
 const result=combine([{source:'w1',title:'学院报道',url:shared,id:'bookmark'},{source:'w2',title:'12.10 学院报道',url:link,id:'new',date:'2026-12-10'}])
 assert.equal(result.length,1);assert.equal(result[0].id,'bookmark')
 assert.equal(result[0].url,link);assert.equal(result[0].date,'2026-12-10')
 assert.deepEqual(result[0].also,['w2'])
 assert.deepEqual(combine([{source:'book',title:'简报',url:'https://suat-handbook.netlify.app/briefing',originals:[shared,link,short+'?src=xx']}])[0].originals,[link,short])
 assert(!data.news.some(item=>item.url.includes('mp.weixin.qq.com')&&item.url!==articleURL(item.url)))
})
