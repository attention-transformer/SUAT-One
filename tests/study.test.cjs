const {test,before}=require('node:test'),assert=require('node:assert/strict')
require('../public/lib/schedule.js')
globalThis.CampusAcademicExport=require('../public/lib/academic-export.js')
require('../public/lib/mail-import.js')
let d,im,bk,defaults,data,post
before(async()=>{
 [d,im,bk,{defaults},data,post]=await Promise.all(['domain','imports','backup','state','data','post'].map(s=>import('../public/app/'+s+'.mjs')))
})
const row={title:'微积分（一）',kind:'课程',date:'2026-12-30',start:'08:30',end:'09:55',location:'天璇楼 201'}
test('中国标准时间及日历边界',()=>{
 assert.equal(d.cst(Date.parse('2026-12-31T16:05Z')),'2027-01-01T00:05:00')
 assert.equal(d.weekStart('2027-01-03'),'2026-12-28')
 assert(d.validDate('2028-02-29'));assert(!d.validDate('2027-02-29'));assert(!d.validTime('24:01'))
 assert.throws(()=>d.cleanEvent({...row,end:'07:55'}));assert.throws(()=>d.cleanEvent({...row,date:'2026-13-05'}))
})
test('单双周与教学班身份，重导去重，重叠待确认',()=>{
 const a=d.repeated(14,row,'2027-01-28')
 assert.deepEqual(a.map(e=>e.date),['2026-12-30','2027-01-13','2027-01-27'])
 assert.equal(new Set(a.map(e=>e.group)).size,1)
 assert.equal(new Set(a.map(e=>e.id)).size,3)
 const r=d.previewImport([...a,{...row,section:'另一个班'},{...row,seat:'D04'},row],[])
 assert.equal(r.fresh.length,5);assert.equal(r.duplicates.length,1);assert.equal(r.conflicts.length,2)
 assert.equal(d.previewImport(a,r.fresh).fresh.length,0)
 assert.equal(d.previewImport([{...row,start:'09:55',end:'10:40'}],a).conflicts.length,0)
})
test('跨午夜的冲突与第二天的空档，全天任务阻止排入',()=>{
 const e=d.cleanEvent({...row,start:'23:20',end:'08:45',endDate:'2026-12-31'})
 const x=d.cleanEvent({...row,date:e.endDate})
 assert.equal(d.previewImport([x],[e]).conflicts.length,1)
 assert.equal(d.previewImport([e],[x]).conflicts.length,1)
 assert.deepEqual(d.freeTime([e],e.endDate,'08:00','11:30',30,[['09:30','10:00']]),[['08:45','09:30'],['10:00','11:30']])
 assert.deepEqual(d.freeTime([d.cleanEvent({...row,start:'',end:''})],row.date),[])
})
test('成绩 4.3 制，PF 及重复排除，学分与目标',()=>{
 const grades=[['A+',2],['P',1],['PF-F',1],['B-',2],['F',1],['A',20,true]].map(([letter,credits,omit],i)=>d.grade({title:'课'+i,credits,letter,omit}))
 const s=d.stats(grades)
 assert.equal(s.earned,5);assert.equal(s.weight,5);assert.equal(s.gpa,2.8)
 assert.equal(d.targetGrade(grades,3,1),4)
 assert.throws(()=>d.grade({title:'错',letter:'自填',credits:3,points:5}))
 const r=im.tableRows(im.readCSV(im.csv([['名称','等级','学分','课程绩点','是否排除'],...grades.map(g=>[g.title,g.letter,g.credits,g.points,g.omit?'是':'否'])])),'成绩')
 assert.deepEqual(r.errors,[]);assert.deepEqual(d.stats(r.data),s)
})
test('考试日期时刻拆分、节次、Excel 序号、非法日期反馈',()=>{
 const r=im.tableRows(im.readCSV('考试科目,考试时间,考试地点,座位号\n数据结构,2027年1月3日 09:00-11:00,图书馆,08\n外语,2027-02-30 11:00-12:00,教室,01'),'考试')
 assert.equal(r.data[0].date,'2027-01-03');assert.equal(r.data[0].start,'09:00');assert.equal(r.data[0].end,'11:00')
 assert.equal(r.data[0].seat,'08');assert.equal(r.errors.length,1)
 const [a,b]=im.tableRows([['课名','日期','节次','开始','结束'],['物理','2026/8/24','3-4'],['英语',46258,'',.5,.75]],'课程').data
 assert.equal(a.start,'10:15');assert.equal(a.end,'11:40');assert.equal(b.start,'12:00');assert.equal(b.end,'18:00')
 assert.throws(()=>im.readCSV('题名,日期\n"未闭合,时间'))
 assert.match(im.csv([['=1+2','@X']]),/'=1\+2/)
})
test('教务全校开课筛班、排课快照与停课日',async()=>{
 const text='课程名称,教学班代码,授课校区,日期时间地点人员\n概率论,ABC123,光明校区,1~4周 星期一 1~2节 天璇楼-101\n高数,ABC456,光明校区,1~8(单)周 星期二 3~4节 天枢楼-203'
 const file=new File([text],'示例.csv')
 const r=await im.readFile(file,'教务',{weekOne:'2026-08-24',lastDate:'2026-10-12',excludedDates:['2026-08-31']})
 assert.deepEqual(r.errors,[]);assert.equal(r.courses.length,2)
 assert.equal(r.roomData.rooms.length,2);assert.equal(r.roomData.slots.length,7)
 const e=d.courseEvents(r.courses);assert.equal(e.length,7);assert(e.some(t=>t.location.includes('天璇楼-101')))
 const result=globalThis.CampusSchedule.queryRooms(r.roomData,{campus:'光明校区',building:'天璇楼',date:'2026-08-24',start:1,end:2})
 assert.equal(result[0].status,'occupied')
 const unknown=globalThis.CampusSchedule.queryRooms(r.roomData,{campus:'光明校区',building:'天璇楼',date:'2026-08-25',start:1,end:2})
 assert.notEqual(unknown[0].status,'occupied')
})
test('ICS 例外日期、UTF-8 折行、UTC 校正和跨日日程往返',()=>{
 const raw='BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:sample\r\nDTSTART;TZID=Asia/Shanghai:20261221T083000\r\nDTEND;TZID=Asia/Shanghai:20261221T095500\r\nRRULE:FREQ=WEEKLY;COUNT=4\r\nEXDATE;TZID=Asia/Shanghai:20261228T083000\r\nSUMMARY:微积分\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n'
 const r=im.readICS(raw,'课程','2026-12-26');assert.deepEqual(r.errors,[])
 assert.deepEqual(r.data.map(e=>e.date),['2026-12-21','2027-01-04','2027-01-11'])
 const e=d.cleanEvent({...row,title:'测验，导出,兼容;性测试'.repeat(7),kind:'考试',note:'a,b;c\nd',start:'23:50',end:'00:20',endDate:'2026-12-31',lead:60})
 const day=d.cleanEvent({...row,title:'全天活动',kind:'活动',start:'',end:'',endDate:'2026-12-31'})
 const str=im.toICS([e,day])
 assert(str.includes('BEGIN:VALARM'));assert(str.split('\r\n').every(x=>Buffer.byteLength(x)<=75))
 const x=im.readICS(str,'课程','2026-12-26');assert.deepEqual(x.errors,[])
 assert.deepEqual(x.data.map(t=>[t.title,t.date,t.start,t.endDate,t.end,t.kind,t.note]),[e,day].map(t=>[t.title,t.date,t.start,t.endDate,t.end,t.kind,t.note]))
})
test('日历往返保留教学班、学期、教师、座位、独立备注以及三种提醒设置',()=>{
 const keys=['teacher','section','term','seat','lead','note']
 const pick=e=>keys.map(k=>e[k])
 const events=[-1,0,30].map((lead,i)=>d.cleanEvent({...row,kind:'考试',date:'2026-12-2'+(i+5),teacher:'陈老师，王老师',section:'物理 2 班 / A;1',term:'2026 秋',seat:'D-0'+(i+2),note:'带证件\n提前到达',lead}))
 const imported=im.readICS(im.toICS(events),'课程','2026-12-25')
 assert.deepEqual(imported.errors,[])
 assert.deepEqual(imported.data.map(pick),events.map(pick))
})
test('校巴完整站序、两个方向和输入格式',()=>{
 assert.deepEqual(d.parseTimetable('8：06、 10:30, 08:06 09:20'),['08:06','09:20','10:30'])
 assert.throws(()=>d.parseTimetable('24:78'))
 assert.equal(d.bestBus(data.busLines[0],'瑶光区','天玑区').unknown,false)
 assert.deepEqual(data.busLines[1].stops,[...data.busLines[0].stops].reverse())
 assert.equal(d.bestBus(data.busLines[0],'瑶光区','天玑区').steps,7)
 assert.equal(d.bestBus(data.busLines[1],'天玑区','开阳区'),null)
 assert.deepEqual(d.bestBus(data.busLines[1],'开阳区','天玑区').stops,['开阳区','天玑区'])
})
test('回归与退化输入',()=>{
 const r=d.regression([[1,3],[2,5],[3,7]])
 assert.equal(r.slope,2);assert.equal(r.intercept,1);assert.equal(r.r2,1)
 assert.throws(()=>d.regression([[1,1],[1,2]]))
})
test('设施有据、校区分开，基础索引完整且无无效链接',()=>{
 const valid=r=>/^https?:\/\//.test(r?.url)
 for(const x of [...data.campus.resources,...data.campus.handbook])assert.equal(data.refs[x.id].url,x.url,x.title)
 for(const p of data.places){
  if(p.evidence!=='model')assert(valid(data.refs[p.source]),p.name)
  if(p.booking)assert(valid(data.refs[p.booking]))
  if(p.sports)assert(!p.booking)
  if(p.campus==='西丽校区')assert(!p.spot)
 }
 for(const s of data.services)for(const r of s.links)assert(valid(data.refs[r]),s.id+' '+r)
 for(const list of [data.services,data.places,data.campus.people,data.campus.handbook,data.campus.news,data.campus.resources]){
  assert.equal(new Set(list.map(t=>t.id)).size,list.length)
 }
 assert.equal(data.campus.people.length,235)
 assert(data.campus.people.some(r=>r.tags.includes('OCT')))
 assert(data.campus.news.every(n=>valid(n)&&(!n.event||d.validDate(n.event))))
})
test('可携带的互助分享码只含白名单，过期与损坏会拒绝',()=>{
 const p=post.newPost({type:'约球',title:'周日羽毛球',text:'欢迎新手',date:d.plus(d.today(),3),expires:d.plus(d.today(),2),location:'开阳',contact:'现场见',secret:'not-exported'})
 const decoded=post.fromCode(post.asCode(p))
 assert.equal(decoded.title,p.title);assert(!decoded.own&&!decoded.secret&&!decoded.id)
 assert.throws(()=>post.fromCode('https://example.org/'))
 assert.throws(()=>post.fromCode('SUAT1.bad'))
 assert.throws(()=>post.newPost({...p,expires:d.plus(d.today(),-1)}))
})
test('明文备份排除个人邮箱，保留另一设备的邮件和运行权限',async()=>{
 const src=defaults(),target=defaults()
 src.importedMail=[{senderName:'合成发件人',subject:'私密样本',body:'测试邮件正文'}]
 src.events=[d.cleanEvent(row)];src.read=['mail:key','news:1'];src.favs=['mail:key','resource:l85'];src.profile.notify=true
 target.importedMail=[{body:'保留'}];target.favs=['mail:old']
 const bytes=await bk.encodeBackup(bk.snapshot(src))
 assert(!Buffer.from(bytes).toString().includes('私密样本'))
 const out=bk.restore(await bk.decodeBackup(bytes),target)
 assert(!Object.hasOwn(out,'importedMail'));assert.deepEqual(out.favs,['resource:l85','mail:old'])
 assert.equal(out.profile.notify,false);assert.deepEqual(out.events,src.events)
})
test('带密码的完整迁移，校验密码、文件完整性和安全字段',async()=>{
 const src=defaults(),pass='仅供单元测试的临时字符串'
 src.importedMail=[{senderName:'合成发件人',subject:'内部测试',body:'合成邮件正文',messageId:'unit@test.local'}]
 src.events=[d.cleanEvent(row)]
 src.grades=[d.grade({title:'数学',letter:'A',credits:2})]
 src.bills=[{id:d.id(),amount:23.7,date:d.today(),note:'午饭',income:false,type:'三餐'}]
 src.bus=[{id:d.id(),line:'A',date:d.today(),times:['09:00'],note:''}]
 src.board=[post.newPost({type:'约球',title:'打球',text:'好',expires:d.today()})]
 src.customLinks=[{id:d.id(),title:'主页',url:'https://www.suat-sz.edu.cn/'}]
 src.savedNews=data.campus.news;src.savedPapers=data.bibliography.items
 src.rooms={rooms:[{campus:'光明校区',building:'天璇楼',room:'101'}],slots:[{campus:'光明校区',building:'天璇楼',room:'101',date:d.today(),start:1,end:2}],coverage:[]}
 src.roomsInfo={imported:d.today()}
 const doc=bk.snapshot(src,{mail:true,rooms:true})
 await assert.rejects(()=>bk.encodeBackup(doc))
 const bytes=await bk.encodeBackup(doc,pass);assert(bk.isLocked(bytes))
 assert(!Buffer.from(bytes).toString().includes('合成邮件正文'))
 const out=bk.restore(await bk.decodeBackup(bytes,pass))
 for(const k of ['grades','events','bills','bus','board','customLinks'])assert.deepEqual(out[k],src[k])
 assert.equal(out.rooms.slots.length,1);assert.equal(out.importedMail[0].subject,'内部测试')
 await assert.rejects(()=>bk.decodeBackup(bytes,pass+'错'))
 bytes[bytes.length-2]^=1; await assert.rejects(()=>bk.decodeBackup(bytes,pass))
 src.customLinks[0].url='javascript:alert(1)';assert.throws(()=>bk.restore(doc))
 await assert.rejects(()=>bk.decodeBackup(Buffer.from('{"__proto__":{"key":1}}')))
})
test('过程成绩不计学分，同名同学期只补录待出分记录',()=>{
 const waiting=im.tableRows([['课程名称','平时成绩','期中成绩','学分','学期'],['高数',92,88,3,'第一学期']],'成绩').data[0]
 assert.equal(waiting.letter,'待出分');assert.equal(d.stats([waiting]).earned,0);assert.equal(d.stats([waiting]).gpa,null)
 const final=im.tableRows([['名称','课程绩点','期末成绩','总评成绩','学分','学期'],['高数',3.7,86,89,3,'第一学期']],'成绩').data[0]
 const plan=d.planGrades([final,final],[waiting])
 assert.equal(plan.fresh.length,0);assert.equal(plan.duplicates.length,1);assert.equal(plan.updates.length,1)
 assert.equal(plan.updates[0].id,waiting.id);assert.equal(plan.updates[0].midterm,'88');assert.equal(plan.updates[0].finalExam,'86')
 assert.equal(d.stats(plan.updates).earned,3)
 assert.equal(d.planGrades([final],[final]).updates.length,0)
 assert.equal(d.planGrades([final],[waiting,waiting]).updates.length,0)
 assert.equal(d.planGrades([final],[{...waiting,credits:4}]).updates.length,0)
 assert.equal(d.planGrades([final],[{...waiting,term:'第二学期'}]).fresh.length,1)
 const g=im.tableRows([['名称','成绩','学分'],['化学','85',3]],'成绩')
 assert.equal(g.data.length,0);assert.equal(g.errors.length,1)
})
test('考试学期和教学班信息备份还原，补考或重修可手动排除',()=>{
 const exams=im.tableRows([['考试科目','考试日期','开始时间','学期','教学班'],['英语','2027-01-10','13:20','2026秋','English002']],'考试')
 assert.equal(exams.data[0].term,'2026秋')
 const src=defaults();src.events=exams.data
 src.grades=[d.grade({title:'英语',letter:'B',credits:2,omit:true}),d.grade({title:'英语',letter:'A',credits:2,coursework:'已核对'})]
 const restored=bk.restore(bk.snapshot(src))
 assert.equal(restored.events[0].section,'English002');assert.equal(restored.events[0].term,'2026秋')
 assert.equal(restored.grades[1].coursework,'已核对');assert.equal(d.stats(restored.grades).earned,2);assert.equal(d.stats(restored.grades).gpa,4)
})
