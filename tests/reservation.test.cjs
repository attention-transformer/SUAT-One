'use strict'
const {test,before}=require('node:test'),assert=require('node:assert/strict')
let parse
before(async()=>{const {reservationSlot}=await import('../public/app/reservation.mjs');parse=s=>reservationSlot(s,'2026-12-26')})
test('运动预约使用场次的日期和时段，只提取必要信息',()=>{
 const raw='预约状态：预约成功\n姓名：测试用户甲\n学号：120001120065\n订单号：532881812\n使用日期：2026年12月28日\n运动时间：１９：００～２０：３０\n场馆：开阳羽毛球馆\n场地编号：3\n入场码：251251\n创建日期：2026/12/25\n支付时间：2026-12-25 20:25\n取消截止时间：2026-12-27 21:00'
 const p=parse(raw)
 assert.deepEqual(p,{date:'2026-12-28',start:'19:00',end:'20:30',location:'开阳羽毛球馆 3 号场',inferred:false})
 assert.doesNotMatch(JSON.stringify(p),/测试用户甲|120001120065|251251|532881812/)
})
test('跨年简写需近期且唯一，讨论间地点不携带核销信息',()=>{
 assert.deepEqual(parse('使用日期：1月2日\n时段：8:30至10:00\n地点：主图 205 讨论间'),{date:'2027-01-02',start:'08:30',end:'10:00',location:'主图 205 讨论间',inferred:true})
 assert.throws(()=>parse('5月6日 11:00-13:00'),/年份/)
 assert.equal(parse('场馆：图书馆 码 88889877\n2026-12-28 11:00-13:00').location,'')
 assert.equal(parse('场地：名字\n2026-12-28 11:00-13:00').location,'')
})
test('失效、待审、跨日、多时段或只写下单时间不能生成预约草稿',()=>{
 for(const status of ['已取消','已过期','待支付','退款中','预约未成功','待审核','未预约成功','审核未通过'])assert.throws(()=>parse(status+' 2026-12-28 19:00-20:00'),/失效/)
 for(const s of ['2026-12-25 23:00-01:00','2026-12-27 19:00-20:00、19:30-21:00','2026-12-27 19:00-20:00 2026-12-28','2026-02-30 15:00-16:00','下单日期：2026-12-28\n下单时间：10:00-11:00','2026-12-28 下午 1:00-2:00'])assert.throws(()=>parse(s))
})

