'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const path=require('node:path'),fs=require('node:fs/promises')
const {serverFor}=require('../server/main.cjs')
const {combine,briefing,extract,bookBase,hash,safeURL}=require('../server/feeds.cjs')
const {studentBriefs,refreshService}=require('../server/refresh.cjs')
const {lectureDetails}=require('../server/details.cjs')
const seed=require('../public/data/campus.json')
const html='<ul><li><a href="./info/1024/1357.htm" title="公开办事通知">公开办事通知</a> 2026-12-01</li></ul>'
const loc='https://www.suat-sz.edu.cn/notice.htm'
const feed={id:'w112',title:'公共栏目',url:loc}
const sitemap=links=>links.map(s=>'<url><loc>'+bookBase+'/briefing/'+s+'</loc></url>').join('\n')
async function dir(t){
 const base=path.join(__dirname,'../work/tests')
 await fs.mkdir(base,{recursive:true})
 const unique=await fs.mkdtemp(path.join(base,'service-'))
 t.after(async()=>{for(const name of ['headlines.json','headlines.json.tmp'])await fs.unlink(path.join(unique,name)).catch(()=>{});await fs.rmdir(unique)})
 return unique
}
test('本机服务只绑定回环地址，初次加载和状态检查不调用收件箱',async t=>{
 const calls=[]
 const cli={async status(){calls.push('check');return false},async version(){return '0.0.0'},async authorize(){calls.push('auth')},async pull(){calls.push('pull')}}
 const svc=serverFor({base:await dir(t),updates:false,cli,vault:{supported:false,read:async()=>null},fetcher:async()=>{throw Error('No network in tests')}})
 const origin=await svc.listen(0)
 t.after(()=>svc.shutdown())
 assert.equal(svc.server.address().address,'127.0.0.1')
 const get=(p,headers={})=>fetch(origin+p,{headers})
 const root=await get('/')
 assert.equal(root.status,200)
 assert.deepEqual(await (await get('/api/health')).json(),{service:'SUAT One',schema:1,version:require('../package.json').version})
 assert.equal(root.headers.get('x-frame-options'),'DENY')
 assert.match(root.headers.get('content-security-policy'),/connect-src 'self'/)
 assert.match(await root.text(),/深理日常/)
 assert.equal((await get('/api/status')).status,403)
 assert.equal((await get('/api/session',{'x-suat-client':'one',origin:'https://test.invalid'})).status,403)
 const session=await get('/api/session',{'x-suat-client':'one'})
 assert.equal(session.headers.get('cache-control'),'no-store')
 const {key,allowStop}=await session.json()
 assert.equal(allowStop,false)
 const h={'x-suat-key':key,origin,'content-type':'application/json'}
 assert.equal((await get('/api/status',h)).status,200)
 const n=await (await get('/api/news',h)).json()
 assert.equal(n.feed.count,seed.feeds.length+1);assert.equal(n.items.length,seed.news.length)
 const mail=await (await get('/api/mail',h)).json()
 assert.deepEqual(mail.items,[])
 assert.deepEqual(calls,[])
 const post=(p,b='{}',headers=h)=>fetch(origin+'/api/'+p,{method:'POST',headers,body:b})
 assert.equal((await post('mail/connect')).status,400)
 assert.equal((await post('mail/clear')).status,400)
 assert.equal((await post('mail/check','{}',{...h,origin:'https://test.invalid'})).status,403)
 assert.equal((await post('mail/check','[]')).status,400)
 assert.equal((await post('mail/check','{}',{...h,'content-type':'text/plain'})).status,415)
 assert.equal((await post('mail/check',JSON.stringify({description:'a'.repeat(17000)}))).status,413)
 assert.equal((await post('stop','{"confirm":true}')).status,403)
 assert.equal((await post('mail/check')).status,200)
 await svc.mail.idle()
 assert.deepEqual(calls,['check'])
})
test('允许退出的服务需显式确认，重启后会话重新建立',async t=>{
 const base=await dir(t)
 const launch=async(port=0)=>{
  const service=serverFor({base,allowStop:true,updates:false,cli:{},vault:{read:async()=>null}})
  const url=await service.listen(port)
  t.after(()=>service.shutdown())
  const session=await (await fetch(url+'/api/session',{headers:{'x-suat-client':'one'}})).json()
  assert.equal(session.allowStop,true)
  return {service,url,key:session.key}
 }
 const {service,url,key}=await launch()
 const port=service.server.address().port
 const post=confirm=>fetch(url+'/api/stop',{method:'POST',headers:{'x-suat-key':key,origin:url,'content-type':'application/json'},body:JSON.stringify({confirm})})
 assert.equal((await post(false)).status,403)
 const closed=new Promise(resolve=>service.server.once('close',resolve))
 assert.deepEqual(await (await post(true)).json(),{stopping:true})
 await closed
 const restarted=await launch(port)
 assert.notEqual(restarted.key,key)
 assert.equal((await fetch(url+'/api/status',{headers:{'x-suat-key':key}})).status,403)
 assert.equal((await fetch(url+'/api/status',{headers:{'x-suat-key':restarted.key}})).status,200)
})
test('同名活动隔日举行保留多场，跨栏目发布只合并同场并保留来源',()=>{
 const a={title:'新生讲座',source:'w282',url:loc+'?one',event:'2027-01-05',time:'08:00'}
 const b={...a,url:loc+'?two',source:'w284'}
 const list=combine([a,b,{...a,url:loc+'?three',event:'2027-01-06'},{...a,url:loc+'?four',time:'10:00'}])
 assert.equal(list.length,3)
 assert.deepEqual(list.find(x=>x.source==='w282'&&x.url===a.url).also,['w284'])
 assert.equal(a.also,undefined)
 assert(!safeURL('https://unrelated.invalid/'))
 assert(!safeURL('https://sub.suat-sz.edu.cn.invalid/'))
})
test('公开页面解析排除个人公示，日期必须合法，使用对应栏目的标题非摘要',()=>{
 const result=extract(feed,html.replace('</ul>','<li><a href="info/1023/1358.htm">拟录取名单公示</a> 2026-12-01</li></ul>'))
 assert.equal(result.length,1);assert.equal(result[0].title,'公开办事通知')
 const link='202612/t20261202_1234567.html'
 const sample=extract({id:'camp98',url:'https://www.siat.ac.cn/jyjx/zsxx/bszs/',title:'博士招生'},'<a href="'+link+'"><div class="date">2026<span>12-02</span></div><h4>2027 年博士招生报名公告</h4><p>不包含此摘要</p></a>')
 assert.equal(sample[0].date,'2026-12-02');assert.equal(sample[0].title,'2027 年博士招生报名公告')
 const event=extract({id:'w2613',url:'https://bii.suat-sz.edu.cn/Events.htm',title:'讲座'},'<a href="/info/1011/1001.htm"><h3>Academic Talk</h3><dd class="date">2026.9.03 15:00-16:00</dd><dd class="address">天璇楼</dd></a>')[0]
 assert.deepEqual([event.event,event.time,event.end,event.location],['2026-09-03','15:00','16:00','天璇楼'])
 assert(!briefing(bookBase+'/briefing/2026-02-30'))
 assert(!briefing(bookBase+'/briefing/2026-w54'))
})
test('讲座正文只补齐同日明确时段，不将发布时间、延期或跨日猜成活动',()=>{
 const item={event:'2026-12-28',source:'siatlecture',url:'https://www.siat.ac.cn/yxsh/jzxx/202612/t20261225_8330348.html'}
 const page=s=>'<body>发布时间：2026-12-25<p>'+s+'讲座将于2026年12月28日（周一） 09:00-12:00在F8会议室召开。</p></body>'
 assert.deepEqual(lectureDetails(item,page('')),{date:'2026-12-25',time:'09:00',end:'12:00',location:'深圳先进院 F8 会议室'})
 assert(!lectureDetails(item,page('延期')).time)
 assert(!lectureDetails({...item,event:'2026-12-29'},page('')).time)
 assert.deepEqual(lectureDetails({...item,url:loc},page('')),{})
})
test('手册简报同网址去重，失败页面及每批以外的页面下次可补齐',async()=>{
 const entries=Array.from({length:9},(_,i)=>'2026-12-0'+(i+1))
 const href='https://mp.weixin.qq.com/s/mock_slug'
 let downloads=0
 const download=async url=>{
  if(url.endsWith('sitemap.xml'))return sitemap([...entries,entries[8]+'/',entries[8]])
  if(++downloads===1)throw Error('一次性故障')
  return '<h1>公开消息</h1><a href="'+href+'">原文</a><a href="'+href+'">原文</a><a href="https://example.net">其他</a>'
 }
 const entries1=await studentBriefs(undefined,[],download,0)
 assert.equal(entries1.length,9);assert.equal(downloads,7);assert.equal(entries1.filter(r=>r.readDetail).length,6)
 const entries2=await studentBriefs(undefined,entries1,download,0)
 assert.equal(downloads,10)
 for(const e of entries2)assert.deepEqual(e.originals,[href])
 assert.equal(briefing(bookBase+'/briefing/2026-w01/').id,hash(bookBase+'/briefing/2026-w01'))
})
test('栏目刷新抑制重复请求，断网、部分失败和重启保留上次条目',async t=>{
 let time=Date.now(),fail=0
 const options={base:await dir(t),clock:()=>time,gap:0,seed:{feeds:[feed],news:[]},download:async url=>{
  if(fail===2||fail===1&&url===loc)throw Error('unavailable')
  if(url===loc)return html
  if(url.endsWith('sitemap.xml'))return sitemap(['2026-12-21'])
  return '<h1>日报</h1>'
 }}
 const svc=refreshService(options)
 assert(svc.start());assert(!svc.start(true));await svc.idle()
 assert.equal(svc.news().length,2);assert(!svc.start(true))
 time+=6*60000;fail=1;assert(svc.start(true));await svc.idle()
 assert.equal(svc.status().reports.filter(t=>t.count).length,1);assert.equal(svc.news().length,2)
 time+=6*60000;fail=2;assert(svc.start(true));await svc.idle()
 assert.match(svc.status().lastError,/保留/);assert.equal(svc.news().length,2)
 await svc.shutdown()
 const resumed=refreshService(options)
 await resumed.load();assert.equal(resumed.news().length,2)
 await resumed.shutdown()
})
test('来源更新后立刻检查新增栏目，旧缓存始终保留可读',async t=>{
 const base=await dir(t)
 const options={base,seed:{feeds:[feed],news:[]},gap:0,download:async url=>url===loc?html:url.endsWith('sitemap.xml')?sitemap(['2026-12-21']):'<h1>简报</h1>'}
 const original=refreshService(options)
 assert(original.start());await original.idle();await original.shutdown()
 const same=refreshService(options)
 await same.load();assert(!same.start());await same.shutdown()
 const updated=refreshService({...options,seed:{feeds:[feed,{...feed,id:'later',url:loc+'?page=2'}],news:[]}})
 await updated.load();assert.equal(updated.news().length,2);assert(updated.start());await updated.idle()
 assert.equal(updated.status().reports.length,3)
 await updated.shutdown()
})
test('部分失败后按栏目退避重试，保留上次成功时间和健康栏目',async t=>{
 let time=Date.parse('2026-12-27T01:00Z'),broken=false
 const requests=[]
 const svc=refreshService({base:await dir(t),clock:()=>time,gap:0,seed:{feeds:[feed],news:[]},download:async url=>{
   requests.push(url)
   if(url===loc){if(broken)throw Error('HTTP 503');return html}
   if(url.endsWith('sitemap.xml'))return sitemap(['2026-12-21'])
   return '<h1>日报</h1>'
 }})
 svc.start();await svc.idle()
 const first=time
 time+=6*60000;broken=true;svc.start(true);await svc.idle()
 requests.length=0
 time+=29*60000;assert(!svc.start());time+=60000;assert(svc.start());await svc.idle()
 assert.deepEqual(requests,[loc])
 const [bad,good]=svc.status().reports
 assert.equal(bad.failures,2);assert.equal(bad.checked,time);assert.equal(bad.success,first);assert.equal(good.count,1)
 assert.equal(svc.status().progressTotal,1);assert.equal(svc.news().length,2)
 time+=31*60000;assert(!svc.start())
 time+=30*60000;broken=false;assert(svc.start());await svc.idle()
 assert.equal(svc.status().reports[0].failures,0)
 assert.equal(svc.status().reports[0].success,time)
 await svc.shutdown()
})
