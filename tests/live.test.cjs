const {parseBoard,urlFor,routeName,ageLimit,service}=require('../server/arrivals.cjs')
const [A,B]=require('../public/data/bus-stops.json')
const assert=require('node:assert/strict'),test=require('node:test')
const clock=Date.parse('2026-12-26T15:35:05+08:00')
function fixture(l,index,source,body){
 return {body,source,url:source==='jtzs'?l.city:urlFor(l,index),active:index,stops:l.stops.map((s,i)=>String(i+1)+' 深理工'+s),title:routeName(l)}
}
test('18 个上车站的公开站牌链接按线路、站名和站序核对',()=>{
 for(const l of [A,B]){
  assert.equal(l.links.length,9)
  for(let i=0;i<9;i++){
   const u=new URL(urlFor(l,i))
   assert.equal(u.hostname,'web.chelaile.net.cn')
   const fragment=decodeURIComponent(u.hash).split('/')
   assert.equal(fragment[4],'深理工'+l.stops[i])
   assert.equal(fragment[5],'深理工'+l.stops[i+1])
   assert.equal(+fragment[6],i+1)
   assert(fragment[7].includes(l.code))
  }
 }
})
test('市交通运输局电子站牌的分钟、站距与公里分开解析，忽略车牌',()=>{
 const doc=fixture(B,7,'jtzs','5\n分\n3站 / 0.8km\n粤B示例')
 const b=parseBoard(doc,B,7,clock)
 assert.equal(b.state,'arrival');assert.equal(b.minutes,5);assert.equal(b.stops,3)
 assert.equal(b.clock,'15:40');assert.equal(b.distance,'0.8km')
 assert(!JSON.stringify(b).includes('粤'));assert.equal(b.expires,clock+ageLimit)
 assert.equal(parseBoard({...doc,body:'即将到站'},B,7,clock).state,'near')
 assert.equal(parseBoard({...doc,body:'等待发车……'},B,7,clock).state,'waiting')
 assert.equal(parseBoard({...doc,body:'末班已过'},B,7,clock).state,'closed')
 assert.equal(parseBoard({...doc,body:'1\n分\n0站 / 0.1km'},B,7,clock).stops,0)
})
test('拒绝站名相同的反向和终点、空白、过期提示、页面变更与非正式来源',()=>{
 const doc=fixture(A,0,'chelaile','等事宜\n等待发车\n上一班4分钟前发车\n发车时间预测\n同站线路\n1 深理工瑶光区')
 const b=parseBoard(doc,A,0,clock)
 assert.equal(b.previous,'上一班4分钟前发车')
 assert.equal(b.state,'waiting')
 assert.equal(b.minutes,undefined)
 assert.equal(parseBoard(doc,B,0),null)
 const wrong=[{active:9},{source:'jtzs'},{url:'https://not-chelaile.net.cn/'},{stops:[...doc.stops].reverse()},{body:'上一班11分钟前过站'},{body:''},{body:'验证失败'},{body:'开往深圳'}]
 for(const bad of wrong)assert.equal(parseBoard({...doc,...bad},A,0),null)
})
test('并发查询合并，缓存短时失效，暂停时不请求网络',async()=>{
 let n=0,t=clock
 const s=service({clock:()=>t,read:async(line,index,source)=>{n++;return parseBoard(fixture(line,index,source,'等待发车'),line,index,t)}})
 const both=await Promise.all([s.query('A',1),s.query('A',1)])
 assert.deepEqual(both[0].board,both[1].board);assert.equal(n,1)
 t+=12500;await s.query('A',1);assert.equal(n,1)
 t+=9000;await s.query('A',1);assert.equal(n,2)
 assert.equal((await s.query('B',9)).error,'station')
 assert.equal((await s.query('B',1,'other')).error,'station')
 await s.shutdown()
 assert.equal((await s.query('A',1)).error,'offline')
 assert.equal(n,2)
})
test('到站提醒只对当前有效的正式到站数据触发，分钟数和站数分别核对',async()=>{
 const {nearArrival,ageLimit}=await import('../public/app/official-board.mjs')
 const now=Date.now(),b={at:now,expires:now+ageLimit,source:'jtzs',state:'arrival',minutes:3,stops:2}
 assert(nearArrival(b,'3',now));assert(!nearArrival(b,'1',now));assert(!nearArrival(b,'stop',now))
 assert(nearArrival({...b,minutes:null,stops:1},'stop',now))
 for(const patch of [{source:'personal'},{state:'waiting'},{minutes:-2},{expires:now},{expires:now+ageLimit+10},{minutes:null},{at:now+5000}])assert(!nearArrival({...b,...patch},'3',now))
 assert(!nearArrival(b,'3',now+ageLimit+1));assert(nearArrival({...b,state:'near'},'stop',now))
})
test('B 线第 1 站使用能选中起点的站牌，另选同名终点时不输出到站时间',async()=>{
 const {terminalSelected}=require('../server/arrivals.cjs')
 const city=fixture(B,9,'jtzs','1 分')
 assert.equal(terminalSelected(city,B,0),true)
 assert.equal(terminalSelected(city,B,2),false)
 assert.equal(terminalSelected({...city,active:0},B,0),false)
 assert.equal(terminalSelected({...city,title:'其他线路'},B,0),false)
 assert.equal(parseBoard(city,B,0),null)
 let t=clock
 const s=service({clock:()=>t,read:async(line,index,source)=>{
  if(line===B&&index===0&&source==='jtzs')throw Error('terminal')
  return parseBoard(fixture(line,index,source,'等待发车'),line,index,t)
 }})
 assert.equal((await s.query('B',0)).board.source,'chelaile')
 t+=2300
 assert.deepEqual(await s.query('B',0,'jtzs'),{error:'terminal'})
 t+=2300
 assert.equal((await s.query('B',1)).board.source,'jtzs')
 assert.equal((await s.query('B',0,null)).error,'station')
 await s.shutdown()
})
