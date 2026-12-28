const test=require('node:test'),assert=require('node:assert/strict')
require('../public/lib/schedule.js')
const exporter=require('../public/lib/academic-export.js')
const query=import('../public/app/room-query.mjs')
const start='2026-08-24'
const input=(...places)=>[['授课校区','日期时间地点人员'],...places.map(s=>['主校区','1周 星期一 1~2节 '+s])]
const parse=(...places)=>exporter.parse(input(...places),{weekOne:start})
test('无短横、空格、连接符和全角教室号应合并，不把姓名当房号',()=>{
 const found=parse('天璇楼-101 王老师','天璇楼 101','主校区天璇楼１０１','天璇楼—101','主校区 天枢3号楼1141','天权2-104','天权2号楼 104','玉衡2号楼C座-机房1','玉衡2C 机房 1','天权1A-603（物理实验室）','其他校区 天枢2-1楼A','千人厅','室外匹克球场','天权2104','未定','教师 张老师','天权1A-603 (物理实验室)')
 assert.equal(found.summary.segmentsWithoutRoom,3)
 assert.deepEqual(found.data.rooms.map(s=>s.building+'-'+s.room).sort(),['天璇楼-101','天枢3-1141','天权2-104','玉衡2号楼C座-机房1','天权1A-603(物理实验室)','天枢2-1楼A','其他教学场地-千人厅','其他教学场地-室外匹克球场'].sort())
 assert.equal(found.data.slots.length,8)
})
test('单周、周末、全角标点与同一节多个房间都保留，个人课程不乱猜地点',()=>{
 const rows=[['日期、时间、地点、人员','教学班代码','课程名称'],['第1—4周（单）星期一第1至2节 主校区 天权2-104、106；第1周 周日 3节 主校区 室外泳池','A','练习']]
 const opts={weekOne:start}
 const r=exporter.parse(rows,opts)
 assert.equal(r.data.slots.length,5)
 assert.deepEqual(r.data.slots.map(s=>s.date).sort(),['2026-08-24','2026-08-24','2026-08-30','2026-09-07','2026-09-07'])
 const own=exporter.parseCourses(rows,opts)
 assert.equal(own.summary.conflictingSlots,2);assert.equal(own.courses[0].slots[0].room,'')
})
const named=(building,room)=>({campus:'主校区',building,room})
const a=named('天权2','104'),b=named('天权2','102'),c=named('天枢3','115'),d=named('天权2','机房1')
const day={rooms:[a,b,c,d],slots:[{...a,date:start,start:1,end:2},{...b,date:start,start:3,end:4},{...a,date:start,start:5,end:6}],info:{first:start,last:'2026-09-12',imported:start}}
const clock={date:start,mode:'clock',from:'09:55',until:'10:15'}
test('按分钟查询使用半开区间和个人节次，全天没有楼栋记录的房间与专用场地不列为普通候选',async()=>{
 const {matchRooms}=await query
 const subset=(params={},grid)=>matchRooms(day,{...clock,kind:'clear',...params},grid,[],start).rows
 const rows=subset()
 assert.deepEqual(rows.map(r=>r.room),['104','102'])
 assert.equal(rows[0].gap,215);assert.equal(rows[1].gap,20)
 assert.equal(subset({from:'09:54'})[0].room,'102')
 assert.equal(subset({until:'10:16'})[0].room,'104')
 assert.equal(subset({from:'09:54',until:'10:16'}).length,0)
 assert.equal(subset({date:'2026-09-01'}).length,0)
 assert.equal(subset({date:'2026-10-25'}).length,0)
 const {periods}=await import('../public/app/data.mjs')
 const changed=structuredClone(periods);changed[2][0]='10:10'
 assert.deepEqual(subset({},changed).map(r=>r.room),['104'])
 assert.throws(()=>subset({until:'08:59'}))
 assert.throws(()=>subset({mode:'period',start:'4',end:'1'}))
 assert.equal(matchRooms(day,{...clock,kind:'clear'},periods,[start]).rows.length,0)
 assert(matchRooms(day,clock,periods,[], '2026-09-02').stale)
})
test('跨楼栋、过期、往期目录和自然问句',async()=>{
 const {roomDirectory,matchRooms,roomSearch}=await query
 assert.equal(roomDirectory.rooms.length,59);assert.equal(roomDirectory.slots.length,0)
 assert.equal(matchRooms(roomDirectory,{...clock,query:'天权2号楼104'}).rows[0].state,'directory')
 assert.equal(matchRooms(day,clock).rows.find(r=>r.room==='115').label,'楼内无记录')
 assert(matchRooms(day,{...clock,date:'2026-12-25'}).rows.every(r=>r.label==='超出范围'))
 const q=roomSearch('明天下午天权2有空教室吗',day.rooms,start)
 assert.deepEqual([q.date,q.start,q.end,q.block],['2026-08-25',5,8,'天权2'])
 const s=roomSearch('现在有哪些空教室',day.rooms,start,'09:00')
 assert.equal(s.until,'10:00')
 assert.equal(roomSearch('明天14:00-16:00天权2空教室',day.rooms,start).until,'16:00')
 assert.equal(roomSearch('今天有课吗？'),null)
 assert.equal(roomSearch('天璇楼101').query,'天璇楼101')
})
test('本机历史接受固定字段，额外教师、课程、个人资料均不返回',()=>{
 const {verify}=require('../server/room-archive.cjs')
 const got=verify({imported:start,missing:0,slots:[{...day.slots[0],title:'private',teacher:'private'}]})
 assert.equal(JSON.stringify(got).includes('private'),false)
 assert.throws(()=>verify({imported:start,missing:0,slots:[{...day.slots[0],start:-1}]}))
})
test('个人考试与课程只作为占用证据，不得把同楼其他房间推为空教室',async()=>{
 const {matchRooms,withPersonal}=await query
 const inc={kind:'考试',location:'[光明校区] 天权 2 号楼 104 教室',date:start,start:'09:40',end:'10:30'}
 const data=withPersonal({rooms:day.rooms,slots:[],info:{source:'directory'}},[inc,{...inc,location:'西丽校区 天权2-102'},{...inc,kind:'活动',location:'天权2-102'},{...inc,done:true,location:'天权2-102'}])
 const same=matchRooms(data,clock)
 assert.equal(same.personalCount,1)
 assert.equal(same.rows.find(r=>r.room==='104').label,'有考试')
 assert.equal(same.rows.find(r=>r.room==='102').state,'directory')
 assert.equal(matchRooms(data,{...clock,kind:'clear'}).rows.length,0)
 const merge=withPersonal(day,[inc])
 assert.deepEqual(matchRooms(merge,{...clock,kind:'clear'}).rows.map(r=>r.room),['102'])
 assert.equal(matchRooms(merge,{...clock,date:'2026-09-15'}).personalCount,0)
 assert(!withPersonal({...day,info:{...day.info,source:'history'}},[inc]).personal)
})
test('本科与研究生两份表合并去重，跨学期或无效文件整批拒绝',async()=>{
 global.CampusAcademicExport=exporter
 const {readRoomFiles}=await import('../public/app/imports.mjs')
 const file=(room,semester='2026秋')=>new File(['学期,授课校区,日期时间地点人员\n'+semester+',主校区,第1周 星期一 第1-2节 天权2-'+room],'test.csv')
 const opts={weekOne:start}
 const set=await readRoomFiles([file('102'),file('104'),file('104')],opts)
 assert.equal(set.roomData.rooms.length,2)
 assert.equal(set.summary.files,3)
 assert.equal(set.roomData.slots.length,2)
 assert.equal(set.summary.duplicateSlots,1)
 await assert.rejects(readRoomFiles([file('102'),file('104','2027春')],opts),/多个学期/)
 await assert.rejects(readRoomFiles([file('102'),new File(['a,b,c'],'test.csv')],opts),/第 2 份/)
})
test('同学期开课页面按教务校历调课，日期对照有冲突或缺失时不补排',()=>{
 const {roomBundle}=require('../server/education.cjs')
 const label='2026年秋季学期'
 const table=term=>({term,rows:[['日期时间地点人员','学号','授课校区'],['1~4周 星期一 1~2节 天权2-104','PRIVATE-CODE','光明校区']]})
 const term={nameZh:label,dateWeekComparisons:[{week:1,weekdayNum:1,date_:'2026-08-24'},{week:2,weekdayNum:1,date_:'2026-09-02'},{week:3,weekdayNum:1,date_:'2026-09-08'},{week:3,weekdayNum:1,date_:'2026-09-07'}]}
 const page=table(label)
 const bundle=roomBundle([page,table('2026 年 秋季 学期')],[term])
 assert.equal(bundle.files,2);assert.equal(bundle.rows.length,2)
 assert(!JSON.stringify(bundle).includes('PRIVATE-'))
 const parsed=exporter.parse(bundle.rows,{weekOne:'2025-02-03',lastDate:'2025-04-01',calendarDates:bundle.dates})
 assert.equal(parsed.summary.missingDates,2)
 assert.equal(parsed.summary.exactCalendar,true)
 assert.deepEqual(parsed.data.slots.map(s=>s.date).sort(),['2026-08-24','2026-09-02'])
 assert.match(roomBundle([page,table('2027年春季学期')],[term]).issue,/学期不一致/)
 assert.match(roomBundle([table(''),table('')]).issue,/无法确认/)
 assert.equal(roomBundle([table('2027年春季学期')],[term]).dates,null)
 assert.equal(roomBundle([table('')],[term]).dates,null)
 assert.match(roomBundle([{...page,mixed:true}]).issue,/学期/)
 assert.throws(()=>exporter.parse(bundle.rows,{calendarDates:{0:'2026-02-29'}}))
})

test('连续自习按当天排课、前后预留和自己的考试筛选，区分本室与同楼证据',async()=>{
 const {matchRooms,studyWindows}=await query
 const data={...day,rooms:[...day.rooms,named('天权2','106')]}
 const result=matchRooms(data,{...clock,kind:'regular',from:'08:30',until:'15:15'},undefined,[],start)
 const find=(args={})=>studyWindows(result,{day:start,now:'08:30',duration:90,buffer:5,...args})
 assert.deepEqual(find().slots.map(v=>[v.room.room,v.from,v.until,v.level]),[['104','10:00','11:30',0],['102','08:30','10:00',1]])
 assert.equal(find({includeBuilding:true}).slots.at(-1).room.room,'106')
 assert.equal(find({includeBuilding:true}).slots.at(-1).level,2)
 const exam={kind:'考试',date:start,start:'09:45',end:'11:20',location:'另一处未列出的地方'}
 assert.deepEqual(find({events:[exam]}).slots.map(v=>v.from),['11:25','11:45'])
 assert.equal(find({now:'14:00'}).slots.length,0)
 assert.deepEqual(find({now:'11:20',events:[{...exam,done:true}]}).slots.map(v=>v.from),['11:20','11:45'])
 assert(!find({now:'12:00',events:[{...exam,start:'00:00',end:'23:59'}]}).slots.length)
 assert.throws(()=>find({duration:0}))
})
test('连续自习拒绝把过期、本机档案、停课日和无同日依据当作推荐',async()=>{
 const {matchRooms,studyWindows}=await query
 const r=matchRooms(day,{...clock,from:'08:30',until:'15:15'},undefined,[],start)
 for(const flags of [{historical:true},{stale:true},{off:true},{beyond:true},{dayCount:0}]){
  const found=studyWindows({...r,...flags},{day:start,now:'08:30'})
  assert.equal(found.slots.length,0);assert(found.reason)
 }
 assert(!studyWindows(r,{day:'2026-08-25',now:'08:30'}).slots.length)
})
