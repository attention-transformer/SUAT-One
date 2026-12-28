'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const compare=import('../public/app/academic-diff.mjs'),domain=import('../public/app/domain.mjs')
const base={kind:'课程',title:'示例课程',term:'秋',termCourse:true,source:'教务直连',section:'LAB-1',start:'08:30',end:'09:55',date:'2026-12-22',location:'教室 105'}
test('调课和教室变更采用一对一匹配，保留本机标识、备注和提醒，不能改动个人或跨学期记录',async()=>{
 const {cleanEvent}=await domain,{compareClasses}=await compare
 const old=cleanEvent({...base,lead:120,note:'按时交报告'})
 const same=cleanEvent({...base,date:'2026-12-29'})
 const next=cleanEvent({...base,location:'教室 202',date:'2026-12-23'})
 const missing=cleanEvent({...base,title:'旧课次'})
 const list=[old,same,missing,cleanEvent({...base,done:true}),cleanEvent({...base,source:'本机编辑'}),cleanEvent({...base,term:'春'})]
 const diff=compareClasses([next,same],list)
 assert.deepEqual(diff.missing,[missing]);assert.deepEqual(diff.untouched,[same])
 assert.equal(diff.pairs.length,1)
 const {before,after,changed}=diff.pairs[0]
 assert.equal(before.id,old.id);assert.equal(after.lead,120);assert.equal(after.id,old.id);assert.equal(after.note,old.note)
 assert.deepEqual(changed,['时间','教室'])
 assert.equal(compareClasses([next,{...same,term:'春'}],list).pairs.length,0)
 assert.equal(compareClasses([{...next,location:''}],list).pairs.length,0)
 assert.equal(compareClasses([next,cleanEvent({...base,date:'2026-12-30'})],list).pairs.length,0)
})
test('只有同一学期、唯一匹配且未经个人改动的直连考试能建议换考场和座位',async()=>{
 const {cleanEvent}=await domain,{compareClasses}=await compare
 const exam={...base,kind:'考试',termExam:true,seat:'26'}
 const a=cleanEvent(exam),b=cleanEvent({...exam,seat:'29',location:'教室 111'})
 assert(a.termExam&&!a.termCourse)
 assert.deepEqual(compareClasses([b],[a]).pairs[0].changed,['考场','座位'])
 for(const patch of [{termExam:false},{done:true},{term:''},{term:'春'},{kind:'活动'}])assert.equal(compareClasses([b],[cleanEvent({...a,...patch})]).pairs.length,0)
 assert(!compareClasses([b],[a]).missing.length)
})
test('确认前不覆盖成绩，不误合并重修，不以空值删除分项',async()=>{
 const {grade}=await domain,{compareScores}=await compare
 const row={term:'春',title:'模拟课程',credits:2,letter:'B'}
 const old=grade({...row,coursework:'90',omit:true})
 const next=grade({...row,letter:'A',finalExam:'95'})
 const items=compareScores([next],[old])
 assert.equal(items.length,1);assert.equal(items[0].after.id,old.id)
 assert.equal(items[0].after.coursework,'90');assert.equal(items[0].after.finalExam,'95');assert(items[0].after.omit)
 assert.equal(old.letter,'B')
 for(const patch of [{credits:3},{term:''},{letter:'待出分'}])assert.equal(compareScores([grade({...next,...patch})],[old]).length,0)
 assert(!compareScores([next,next],[old]).length);assert(!compareScores([next],[old,old]).length)
})
test('教室排课差异按校区、房号和完整节次比较，同项不重复统计',async()=>{
 const {compareRoomData}=await compare
 const a={campus:'主校区',building:'楼',room:'101',date:'2026-12-27',start:1,end:2}
 assert.deepEqual(compareRoomData({slots:[a,a,{...a,room:'102'}]},{slots:[a,{...a,end:3}]}),{same:1,added:1,absent:1})
})
