'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
test('完整课表对比只列出同学期未手动调整的旧课次，跳过已完成项',async()=>{
 const {missingTermCourses,cleanEvent}=await import('../public/app/domain.mjs')
 const old=cleanEvent({title:'范例',kind:'课程',source:'教务直连',term:'秋',termCourse:true,date:'2026-09-30',start:'08:30',end:'09:55',location:'A'})
 const updated={...old,location:'B'}
 const past=[old,{...old,source:'本地表格'},{...old,term:'春'},{...old,termCourse:false},{...old,done:true}]
 assert.deepEqual(missingTermCourses([updated],past),[old])
 assert.deepEqual(missingTermCourses([old],past),[])
 assert.deepEqual(missingTermCourses([updated,{...updated,term:'夏'}],past),[])
 assert.deepEqual(missingTermCourses([{...updated,termCourse:false}],past),[])
})
const {courseGrid,calendar}=require('../server/term-grid.cjs')
const {modeFor,pickJSON,cleanTable,educationService,tm}=require('../server/education.cjs')
const {academicPages}=require('../server/official.cjs')
const base='https://jw.suat-sz.edu.cn/student/for-std/'
const demo={
 semester:{id:5,nameZh:'示例学期',startDate:'2026-08-24',endDate:'2026-12-15',dateWeekComparisons:[{week:1,weekdayNum:1,date_:'2026-08-24'},{week:2,weekdayNum:1,date_:'2026-09-02'}]},
 studentTableVms:[{studentId:55553,person:{phone:'private'},timeTableLayout:{courseUnitList:[{indexNo:1,startTime:830,endTime:910},{indexNo:2,startTime:'09:15',endTime:'09:55'}]},activities:[
  {courseName:'实验甲',lessonCode:'LAB-1',startUnit:1,endUnit:2,weekday:1,weekIndexes:[1,2,2,3],experiment:true,room:'203',building:'天权2',campus:'主校区',teachers:['范老师'],studentName:'private'},
  {courseName:'实验乙',weekday:1,weekIndexes:[1],startTime:'1015',endTime:'1150',teacherPrivate:'private'},
  {courseName:'取消',date:'2026-09-08',startUnit:1,endUnit:2,cancelled:true}
 ]}]
}
test('教务登录和个人信息页不参与读取，多域或海外镜像不可替代校方',()=>{
 for(const [name,url] of Object.entries(academicPages))assert.equal(modeFor(url),name)
 for(const link of [base+'login','http://jw.suat-sz.edu.cn/student/for-std/course-table',base+'personal-info','https://jw.suat-sz.edu.cn.invalid/student/for-std/course-table','https://example.com/student/for-std/grade/sheet',base+'course-table-other'])assert.equal(modeFor(link),'')
 assert.equal(modeFor(base+'lesson-search'),'rooms')
 assert.equal(tm('8:05'),'08:05');assert.equal(tm('25:12'),'')
})
test('课表按学校日历展开调课日和实验课，缺失的对照不擅自补填，不传身份字段',async()=>{
 const grid=courseGrid(demo)
 assert.equal(grid.rows.length,4)
 assert(grid.warnings.some(s=>s.includes('缺少日期')))
 assert.equal(grid.rows[3][1],'2026-09-02')
 assert.deepEqual(grid.rows[1].slice(0,9),['实验甲','2026-08-24','08:30','09:55','1-2','主校区 天权2 203','范老师','LAB-1','示例学期'])
 assert.equal(JSON.stringify(grid).includes('private'),false)
 assert.equal(JSON.stringify(grid).includes('55553'),false)
 const {tableRows}=await import('../public/app/imports.mjs')
 const result=tableRows(pickJSON('courses',demo),'课程')
 assert.equal(result.errors.length,0);assert.equal(result.data.length,3)
 assert(result.data[0].note.includes('实验课'))
 assert.equal(courseGrid(demo,{id:6}),null)
 const missing=structuredClone(demo);delete missing.semester.dateWeekComparisons
 const dates=courseGrid(missing)
 assert.equal(dates.estimates,4)
 assert(dates.warnings.some(s=>s.includes('推算')))
 const invalid=calendar({startDate:'2026-08-25'})
 assert.equal(invalid(1,1).date,'')
})
test('缺少日期或周次时不得生成课次，重复日期对照冲突须提示',()=>{
 assert.equal(calendar({dateWeekComparisons:[{week:1,weekdayNum:3,date_:'2026-08-26'},{week:1,weekdayNum:3,date_:'2026-08-27'}]})(1,3).date,'')
 assert.equal(courseGrid({activities:[{courseName:'样例',weekIndexes:[0],weekday:1,startUnit:1}]}).rows.length,0)
 assert.equal(courseGrid({...demo,studentTableVms:[{},{}]}),null)
})
test('按数据类型选列，考试保留座号，成绩保留过程分，不读其他内容',async()=>{
 const {tableRows}=await import('../public/app/imports.mjs')
 const exams=pickJSON('exams',{data:{studentExamArranges:[{courseName:'测试课',examTime:'2026-12-26 14:30–16:30',seatNumber:'05',examRoomName:'天权 101',person:{name:'private'}}]}})
 const parsed=tableRows(exams,'考试')
 assert.equal(parsed.data[0].seat,'05');assert.equal(parsed.data[0].start,'14:30')
 const grades=pickJSON('grades',{semesterId2studentGrades:{3:[{courseName:'测试课',credits:2,gradeLevel:{nameZh:'A'},gpa:4,midtermScore:89,studentCode:'private'}]}})
 const g=tableRows(grades,'成绩')
 assert.equal(g.data[0].midterm,'89');assert.equal(g.data[0].letter,'A')
 const rooms=cleanTable([['授课校区','姓名','课程名称','日期时间地点人员'],['主校区','private','测试课','1周 星期一 1节 天权2-104']],'rooms')
 assert.deepEqual(rooms.rows[0],['授课校区','日期时间地点人员'])
 assert(!JSON.stringify({rooms,exams,grades}).includes('private'))
 assert.equal(cleanTable([['学号','姓名','电话'],['a','b','c']],'grades'),null)
})
test('教务读取需明确授权，预览半小时过期，遇到重新登录立即停刷',async()=>{
 let open=false,now=1e6,login=false
 const frame={url:()=>login?'https://jw.suat-sz.edu.cn/login':academicPages.grades,evaluate:async()=>({term:'',tables:[[['课程名称','等级','学分','学号'],['测试课','A','2','private']]]})}
 const page={frames:()=>[frame],mainFrame:()=>frame,isClosed:()=>false}
 const browser={active:()=>open,visible:()=>open,close:async()=>{open=false},open:async()=>{open=true},pages:()=>[page]}
 const school=educationService({browser,clock:()=>now})
 const doIt=async action=>{assert(school.command(action,true));await school.idle()}
 assert.equal(school.command('open',false),false);assert.equal(school.command('scan',true),false)
 await doIt('open');await doIt('scan')
 assert.equal(school.get('grades').rows.length,2)
 assert(!JSON.stringify(school.status()).includes('测试课'))
 now+=30*60000;school.tick();assert.equal(school.get('grades'),null)
 await doIt('scan');await doIt('toggle');assert(school.status().auto)
 login=true;await doIt('scan');assert.equal(school.status().stage,'login')
 assert.equal(school.status().auto,false);assert.equal(school.get('grades'),null)
 await doIt('close');await school.shutdown()
})
test('考试时间地点合并栏提取座位和时段，取消、多个场次、缺时不生成错误日程',async()=>{
 const {tableRows,examBlock}=await import('../public/app/imports.mjs')
 const place='2026年12月29日（周二） 8:30～10:30;地点：天权2-104 座位号：(008)'
 const grid=cleanTable([['课程名称','时间地点','学号','状态'],['样例',place,'private','已安排'],['取消',place,'private','已取消']],'exams')
 assert.equal(grid.rows[0].length,3)
 const parsed=tableRows(grid.rows,'考试')
 assert.equal(parsed.data.length,1);assert.equal(parsed.errors.length,1)
 const item=parsed.data[0]
 assert.deepEqual([item.date,item.start,item.end,item.seat,item.location],['2026-12-29','08:30','10:30','008','天权2-104'])
 assert.throws(()=>examBlock('时间待定'))
 assert.throws(()=>examBlock(place+' / 16:00-17:00'))
 assert.throws(()=>examBlock('2026-12-12 8:00-7:00 XX'))
})
test('多个学期成绩列可以顺序不同，保留最终成绩，跳过不相关表格',async()=>{
 const {mergeTables}=require('../server/education.cjs')
 const {tableRows}=await import('../public/app/imports.mjs')
 const result=mergeTables([[['课程名称','学期','学分','最终成绩','学号'],['同名课','2025-2026-2','2','B+','private']],[['部门','联系电话'],['无关','private']],[['学期','学分','课程名称','等级','平时成绩'],['2026-2027-1','2','同名课','A','82']]],'grades')
 assert(!JSON.stringify(result).includes('private'))
 const parsed=tableRows(result.rows,'成绩')
 assert.deepEqual(parsed.data.map(g=>[g.letter,g.term]),[['B+','2025-2026-2'],['A','2026-2027-1']])
})

test('教务成绩页占位符标记待出分，保留真实零绩点和有效成绩，缺失或异常字段不会被当作已出分',async()=>{
 const {tableRows}=await import('../public/app/imports.mjs')
 const {planGrades}=await import('../public/app/domain.mjs')
 const head=['课程名称','学分','绩点','成绩','学期','期中成绩']
 const rows=[head,['示例','2','--','—','本学期','–'],['示例二','2','—','0','本学期'],['示例三','2','0','F','本学期'],['示例四','2','-','A-','本学期'],['示例五','2','－','待公布','本学期','85'],['示例六','2','异常','-','本学期'],['示例七','2','','','本学期']]
 const r=tableRows(rows,'成绩')
 assert.deepEqual(r.data.map(x=>x.letter),['待出分','F','A-','待出分'])
 assert.deepEqual(r.data.map(x=>x.points),[null,0,3.7,null])
 assert.equal(r.data[0].pass,false)
 assert.equal(r.data[0].midterm,'')
 assert.equal(r.data[3].midterm,'85')
 assert.equal(r.errors.length,3)
 const final=tableRows([head,['示例','2','3','B','本学期']],'成绩')
 assert.equal(planGrades(final.data,r.data).updates.length,1)
})

test('从学校登录实际落地的 /home/ 发起同步，首页只用来导航，不读取个人资料',async()=>{
 let url='',opened=[]
 const frame={url:()=>url,evaluate:()=>assert.fail('不得从首页提取资料')}
 const pages=[{frames:()=>[frame],mainFrame:()=>frame,isClosed:()=>false}]
 const browser={active:()=>true,visible:()=>true,open:async()=>{},close:async()=>{},pages:()=>pages,
  openAcademic:async mode=>{opened.push(mode);return {url:()=>academicPages[mode]}}}
 const school=educationService({browser})
 const run=async action=>{assert(school.command(action,true));await school.idle()}
 await run('open')
 for(url of ['https://id.suat-sz.edu.cn/home/','https://jw.suat-sz.edu.cn/home/login','https://jw.suat-sz.edu.cn/login','http://jw.suat-sz.edu.cn/home/']){
   await run('sync');assert.equal(opened.length,0)
 }
 url='https://jw.suat-sz.edu.cn/home/'
 await run('scan')
 assert.equal(school.status().stage,'landing')
 assert.equal(opened.length,0)
 await run('sync')
 assert.deepEqual(opened,['courses','exams','grades'])
 assert.equal(school.status().direct,true)
 assert.equal(school.status().records.length,0)
 await school.shutdown()
})
test('区分已选学期空表、未选学期、学期变动与登录失效，不留下新预览',async()=>{
 let issue='empty'
 const frame={url:()=>academicPages.courses,evaluate:async()=>({issue})}
 const page={frames:()=>[frame],mainFrame:()=>frame,isClosed:()=>false}
 const browser={active:()=>true,visible:()=>true,close:async()=>{},open:async()=>{},pages:()=>[page],
  openAcademic:async name=>({url:()=>academicPages[name]})}
 const school=educationService({browser})
 const run=async action=>{assert(school.command(action,true));await school.idle()}
 try{
  await run('open')
  for(const [reason,stage] of [['empty','noRows'],['semester','selection'],['change','selection'],['login','login']]){
   issue=reason
   await run('sync')
   assert.equal(school.status().stage,stage)
   assert.deepEqual(school.status().records,[])
  }
 }finally{await school.shutdown()}
})
