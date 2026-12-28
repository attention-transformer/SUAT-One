'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const tools=import('../public/app/dorm-tools.mjs'),data=import('../public/app/data.mjs')
test('按分分摊宿舍账单，余数、我的份额、合计全部一致',async()=>{
 const {splitUtilities}=await tools
 const s={water:'20.06',electricity:'80.01',other:'',count:'4',position:'4'}
 const {shares,amount,mine}=splitUtilities(s)
 assert.equal(shares.reduce((n,x)=>n+x,0),amount);assert.deepEqual(shares,[2502,2502,2502,2501]);assert.equal(mine,2501)
 for(const patch of [{water:-1},{water:1.001},{water:'1e3'},{position:5},{count:0},{position:'1.5'}])assert.throws(()=>splitUtilities({...s,...patch}))
})
test('取衣提醒按北京时间向上取整，支持跨年，不替用户查询设备状态',async()=>{
 const {laundry}=await tools
 const r=laundry({minutes:30,appliance:'烘干',location:' 2 号机'},Date.parse('2026-12-31T23:45:13+08:00'))
 assert.equal(r.date,'2027-01-01');assert.equal(r.start,'00:16');assert.equal(r.lead,0);assert.equal(r.location,'2 号机')
 assert.throws(()=>laundry({minutes:0,appliance:'洗衣'}))
})
test('设施参考时段按日期和时段边界，不把用餐、24 小时自习当作门禁许可',async()=>{
 const {regularHours}=await tools,{placeById:p,refs}=await data
 const pick=(id,day,t)=>regularHours(day,t,p).find(row=>row.p.id===id)
 for(const row of regularHours('2026-12-27','08:59',p))assert(refs[row.source].url)
 const sunday='2026-12-27'
 assert(pick('eat-court17',sunday,'08:59').hit)
 assert(!pick('eat-court17',sunday,'09:00').hit)
 assert(!pick('eat-court18',sunday,'08:00').hit)
 assert(!pick('eat-merak',sunday,'12:00').hit)
 assert(pick('eat-merak','2026-12-28','12:00').hit)
 assert(!pick('mingzhu',sunday,'12:00'))
 assert.match(pick('yg-水贝书屋',sunday,'23:59').caveat,/门禁/)
 assert.equal(pick('badminton',sunday,'15:00'),undefined)
})
test('新增袁庚书院房间与使用规则可按别名查到，有可定位的校方依据',async()=>{
 const {placeById:p,refs}=await data,{directPlace}=await import('../public/app/place-find.mjs')
 for(const [name,id] of [['袁庚烘干机','yg-laundry'],['袁庚书院健身房','yg-gym'],['元羹堂','yuan-共享厨房'],['袁庚琴房','yg-music'],['24小时自习室','yg-水贝书屋']]){
  assert.equal(directPlace(name).id,id); assert.equal(p[id].evidence,'school')
  assert.match(refs[p[id].source].url,/suat-sz\.edu\.cn/)
 }
 assert(!directPlace('西丽24小时自习室'))
})
