const {test,before}=require('node:test'),assert=require('node:assert/strict')
require('../public/lib/mail-notices.js')
let n
before(async()=>{n=await import('../public/app/notice.mjs')})
test('粘贴通知支持跨年的明天和同日多个时间，不储存通知全文',()=>{
 const {drafts}=n.parseText('学术讲座预告\n时间：明天 14:30-16:00。地点：天璇楼 601。报名截止：今天 17:45。','2026-12-31')
 assert.equal(drafts.length,2)
 assert.deepEqual(drafts.map(d=>[d.key,d.date,d.start,d.end,d.location]),[['event','2027-01-01','14:30','16:00','天璇楼 601'],['deadline','2026-12-31','17:45','','']])
 assert(!JSON.stringify(drafts).includes('学术讲座预告'))
})
test('本地起止时段与明确时区分开处理，保留全天日期',()=>{
 const m=n.analyzeNotice({subject:'会议',body:'会议时间：2026年12月31日 09:00-11:30。报名截止：2026年12月28日。'})
 assert.deepEqual(n.wallTime(m.event),{date:'2026-12-31',start:'09:00',end:'11:30'})
 assert.deepEqual(n.wallTime(m.deadline),{date:'2026-12-28',start:'',end:''})
 const international=n.analyzeNotice({body:'会议时间：2026-12-31T17:30-05:00。'})
 assert.equal(international.event.iso,'2026-12-31T17:30:00-05:00')
 assert.deepEqual(n.wallTime(international.event),{date:'2027-01-01',start:'06:30',end:''})
})
test('取消、满额、日期冲突与无效日期不猜测成提醒',()=>{
 const a='活动时间：2026年12月28日 09:00。报名截止：2026年12月27日。'
 assert.equal(n.parseText(a+'活动已取消','2026-12-25').drafts.length,0)
 assert.deepEqual(n.parseText(a+'报名已满','2026-12-25').drafts.map(d=>d.key),['event'])
 assert.equal(n.parseText(a+'活动时间：2026年12月29日 09:00。','2026-12-25').drafts.length,1)
 assert.equal(n.parseText('活动时间：2月30日','2026-12-25').drafts.length,0)
})
