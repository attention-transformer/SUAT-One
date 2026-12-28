const test=require('node:test'),assert=require('node:assert/strict')
const tools=import('../public/app/booking-tools.mjs')
const data=import('../public/app/data.mjs'),finder=import('../public/app/place-find.mjs')
const base={days:2,useDay:'2027-01-03',openAt:'10:00',lead:5,count:4,useFrom:'14:00',useUntil:'15:30'}
test('体适能放号跨月，提前提醒和使用冲突分开检查',async()=>{
 const {releasePlan,bookingLimit}=await tools
 const now=Date.parse('2026-12-29T15:00+08:00')
 const plan=releasePlan(base,'羽毛球馆',[{date:base.useDay,start:'14:10',end:'15:20',title:'课程'}],now)
 assert.equal(plan.length,4)
 assert.equal(plan[0].trigger,Date.parse('2027-01-01T09:55+08:00'))
 assert.equal(plan[0].reminder.lead,5)
 assert.equal(plan[0].conflicts.length,1)
 assert.equal(plan[1].conflicts.length,0)
 assert.equal(plan[3].reminder.date,'2027-01-22')
 for(const bad of [{days:''},{count:18},{useUntil:'13:00'},{openAt:''},{openAt:'24:00'},{days:8},{days:0,openAt:'14:01'}])assert.throws(()=>releasePlan({...base,...bad},'测试',[],now))
 assert.match(bookingLimit('rooms',{date:base.useDay,start:'13:00',end:'15:30'},'2027-01-02'),/2 小时/)
 assert.match(bookingLimit('xilirooms',{date:base.useDay,start:'13:00',end:'14:00'},'2026-12-27'),/提前/)
})
test('Windows 中文识别的文字只提取预约字段，敏感行和未确认状态不得写入',async()=>{
 const {fromScreenshot}=await import('../public/app/reservation.mjs')
 const sample='体 适 能 预 约 成 功\n使 用 日 期 ： 2026 一 12 一 28\n使 用 时 段 ： 19 ： 00 一 20 ： 00\n场 地 ： 羽 毛 球 馆 3 号 场\n订 单 号 ： 987654321\n入 场 码 ： 123456\n预 约 人 ： 示 例 人 员'
 assert.deepEqual(fromScreenshot(sample),{date:'2026-12-28',start:'19:00',end:'20:00',location:'羽毛球馆 3 号场',inferred:false})
 assert.throws(()=>fromScreenshot(sample+'\n已 取 消'),/失效/)
 assert.throws(()=>fromScreenshot(sample+'\n 21 : 00 — 22 : 00'),/多个/)
 assert(!fromScreenshot(sample.replace('3 号 场','3 号 场 1 2 3 4 5 6')).location)
 const {png}=require('../server/ocr.cjs')
 assert.throws(()=>png(Buffer.from('not-image').toString('base64')))
})
test('运动地点和楼号带不同依据，校区过滤正确，设备记录有时效',async()=>{
 const {refs,places,placeById:p}=await data,{directPlace,placeMode,scorePlace}=await finder
 for(const v of places)for(const r of v.links||[])assert(refs[r]?.url,v.id+':'+r)
 assert(p.badminton.links.includes('book46'));assert.match(p.badminton.area,/开阳 3/)
 assert.equal(directPlace('羽毛球场在哪？').id,'badminton')
 assert.equal(directPlace('西丽心理咨询怎么约').id,'counsel-xili')
 assert.equal(directPlace('西丽网线在哪里领'),null)
 assert.equal(directPlace('天权2 AED').id,'aed')
 assert.equal(p.aed.points.reduce((n,item)=>n+item.length-1,0),22)
 assert.equal(p.buildings.points.length,25)
 assert.equal(placeMode(p.rooms,'book'),true);assert.equal(placeMode(p['sport-tennis'],'hours'),false)
 assert.equal(scorePlace('开阳3号楼 羽毛球',p.badminton)>0,true)
 assert.equal(scorePlace('开阳3号楼 篮球',p.badminton),0)
 assert.equal(p['model-pool'].sports,undefined)
})
test('图书馆变更公告按时间和校区匹配，过期、异地、未来公告不串入',async()=>{
 const {placeById:p,campus}=await data,{facilityNotices}=await finder
 const recent=facilityNotices(p.mainlib,campus.news,'2026-12-26')
 assert(recent.some(r=>/延长闭馆/.test(r.title)))
 const feed=[{source:'l9',title:'西丽馆临时闭馆',date:'2026-12-22'},{source:'l9',title:'图书馆闭馆',date:'2027-01-01'}]
 assert.equal(facilityNotices(p.mainlib,feed,'2026-12-26').length,0)
 assert.equal(facilityNotices(p.xili,feed,'2026-12-26').length,1)
 assert.equal(facilityNotices(p.mainlib,campus.news,'2027-03-20').length,0)
})
test('闭馆不能借用主馆时间，联合通知覆盖指定馆舍，设备时段与场馆分开',async()=>{
 const {placeById:p,places}=await data,{directPlace,placeMode,facilityNotices,scorePlace}=await finder
 const day='2026-12-26'
 const feed=['主图和西丽馆开馆时间调整','明珠馆恢复开放公告'].map(title=>({date:day,title,source:'l9'}))
 assert.equal(directPlace('明珠校区图书馆几点开？').id,'mingzhu')
 assert.match(p.mingzhu.availability,/闭馆/);assert.equal(p.mingzhu.hours,undefined)
 assert.equal(facilityNotices(p.mingzhu,feed,day)[0].title,feed[1].title)
 for(const room of [p.mainlib,p.xili,p.rooms,p['return-xili']]){
  assert.deepEqual(facilityNotices(room,feed,day),[feed[0]])
 }
 assert.match(p.rooms.hostHours,/08:30/);assert.equal(placeMode(p.rooms,'hours'),false)
 assert.equal(directPlace('西丽图书馆静音舱').id,'xilirooms')
 assert.equal(directPlace('西丽馆自助还书').id,'return-xili')
 assert.equal(directPlace('五典坊在哪').id,'lib-media')
 assert(scorePlace('天权2号楼 AED',p.aed)>0)
 assert(scorePlace('天权3号楼 练琴',p['dawn-music'])>0)
 for(const item of places.filter(p=>/^(dawn|pioneer|yg|yuan)-/.test(p.id))){
  assert(item.links.includes('book46'))
  assert.match(item.area,/天权 [345] 号楼/)
 }
})
