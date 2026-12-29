'use strict'
// Academic data crosses the boundary through whitelisted fields only. This module
// does not submit a login, construct student-specific requests or inspect identity responses.
const {officialWindow,official,homes}=require('./official.cjs')
const {courseGrid,readCoursePage}=require('./term-grid.cjs')
const site='jw.suat-sz.edu.cn'
const landing=url=>official(url,site)&&/^\/(?:home\/?$|student\/(?:home|index)(?:\/|$))/.test(new URL(url).pathname)
const modes=['courses','exams','grades','rooms']
const {heads,plain,visibleTables,keepHeader,cleanTable,mergeTables,roomBundle}=require('./academic-tables.cjs')
const first=(...v)=>v.map(x=>plain(x)).find(Boolean)||''
const label=v=>first(v?.nameZh,v?.nameCn,v?.name,v?.title,v)
const dateOf=x=>{
 const m=plain(x).match(/(20\d{2})[-年/.]?(\d{1,2})[-月/.]?(\d{1,2})/)
 if(!m)return ''
 const value=[m[1],m[2].padStart(2,'0'),m[3].padStart(2,'0')].join('-')
 return !isNaN(Date.parse(value))&&new Date(value).toISOString().startsWith(value)?value:''
}
function tm(v){
 const t=plain(v).match(/(?:^|[ T])(\d{1,2}):?(\d\d)(?::\d\d)?(?:$|\s)/)
 return t&&+t[1]<24&&+t[2]<60?t[1].padStart(2,'0')+':'+t[2]:''
}
function modeFor(url){
 if(!official(url,site))return ''
 const s=new URL(url).pathname
 if(!/^\/student\/for-std\//.test(s))return ''
 if(/\/course-table(?:\/|$)/.test(s))return 'courses'
 if(/\/exam-arrange(?:\/|$)/.test(s))return 'exams'
 if(/\/grade\/sheet(?:\/|$)/.test(s))return 'grades'
 if(/\/(lesson-search|course-search|lesson-table)(?:\/|$)/.test(s))return 'rooms'
 return ''
}
function makeGrid(mode,items){
 const data=Array.from(new Map(items.map(r=>[JSON.stringify(r),r])).values()).slice(0,12500)
 return data.length?[heads[mode],...data]:[]
}
const allowedNested=/^(?:data|items|rows|result|results|lessons|courseUnits|lessonList|scheduleList|scheduleGroups|activities|schedules|timetable|courseTable|lessonScheduleList|lessonScheduleVms|lessonScheduleVMS|lessonScheduleDetails|studentTableVms|courseTablePrintVms|activityList|records|page|content|list|examArranges|examArrangements|arranges|grades|gradeList|semesterId2studentGrades|semester2studentGrades|semesterGrades|studentGrades|studentGradeVms|studentExamArranges|studentExamArrangeVms|courseTableVms|classActivities|timeTable|\d{1,8})$/i
function pickJSON(mode,data,term=''){
 if(mode==='courses'){
  const grid=courseGrid(data)
  if(grid?.rows?.length)return grid.rows
 }
 const rows=[]
 let visited=0
 function visit(v,ctx={},level=0){
  if(!v||typeof v!=='object'||level>9||++visited>70000||rows.length>=12500)return
  if(Array.isArray(v)){for(const x of v)visit(x,ctx,level+1);return}
  const course=first(v.courseName,v.courseNameZh,v.courseNameCn,label(v.course),v.lesson?.courseName,label(v.lesson?.course),ctx.course)
  const title=first(course,mode==='exams'&&v.examName,mode==='courses'&&v.lessonName)
  const sem=first(v.semesterName,label(v.semester),ctx.sem,term)
  const section=first(v.lessonCode,v.lesson?.code,v.lessonNo,v.classNo,ctx.section)
  const teachers=Array.isArray(v.teachers)?v.teachers.map(label).filter(Boolean).join('、'):first(v.teacherNames,v.teacherName,v.teachers,ctx.teachers)
  const date=dateOf(first(v.date,v.teachDate,v.scheduleDate,v.lessonDate,v.courseDate,v.examDate,v.examTime,v.startDateTime,v.startTime))
  const place=first(v.roomName,v.roomNameZh,label(v.room),label(v.classroom),v.examRoomName,v.examPlace,v.location,v.address,Array.isArray(v.rooms)?v.rooms.map(label).join('、'):'')
  const start=tm(first(v.startTime,v.beginTime,v.examStartTime,v.startDateTime))
  const end=tm(first(v.endTime,v.finishTime,v.examEndTime,v.endDateTime))
  if(mode==='courses'&&title&&date){
    const from=Number(v.startUnit??v.startSection??v.startSession),to=Number(v.endUnit??v.endSection??v.endSession??from)
    const period=Number.isInteger(from)&&Number.isInteger(to)&&from>0&&to>=from&&to<=12?from+'-'+to:''
    if(start&&end||period)rows.push([title,date,start,end,period,place,teachers,section,sem])
  }else if(mode==='exams'&&title&&date){
    const time=first(v.examTime,v.time).match(/\d{1,2}:\d\d/g)||[]
    const a=start||tm(time[0]),b=end||tm(time[1])
    if(a&&b)rows.push([title,date,a,b,place,first(v.seatNo,v.seatNumber,v.seat,v.examSeatNo,v.seatCode,v.seatNum),sem])
  }else if(mode==='grades'&&title){
    const credit=first(v.credits,v.credit,v.course?.credits,v.course?.credit)
    const grade=first(label(v.gradeLevel),v.gradeLevelName,v.gradeText,v.gradeName,v.finalGrade,v.grade,v.score,v.gaGrade)
    const point=first(v.gpa,v.gp,v.gradePoint,v.gradePoints,v.point)
    if(credit&&(grade||point||v.usualScore!=null||v.midtermScore!=null)){
     rows.push([title,credit,grade,point,first(v.totalScore,v.overallScore,v.gaGrade),first(v.usualScore,v.processScore),first(v.midtermScore),first(v.examScore,v.finalScore),sem,first(label(v.courseType),label(v.courseCategory))])
    }
  }else if(mode==='rooms'){
    const segment=plain(v.dateTimePlacePerson||v.scheduleText||v.scheduleStr||v.dateTimePlace||v.schedule,6000)
    if(/周.*节/.test(segment))rows.push([first(label(v.campus),v.campusName),segment])
  }
  for(const [k,n] of Object.entries(v))if(allowedNested.test(k))visit(n,{course,sem,section,teachers},level+1)
 }
 visit(data)
 return makeGrid(mode,rows)
}
function educationService({base,change=()=>{},clock=Date.now,browser}){
 const snapshots=new Map(),captured=new Map()
 let busy=false,rev=0,stage='closed',note='',auto=false,expires=0,lastCheck=0,started=false,job,stopping=false,direct=false,epoch=0
 const send=()=>change('education',++rev)
 const clear=()=>{epoch++;snapshots.clear();captured.clear();expires=0}
 function observe(p){
  p.on('response',async res=>{
    // Only tables that the signed-in student has opened, delivered by that page.
    const mode=modeFor(res.url())
    if(!mode||!started||!res.ok()||!/^application\/json/i.test(res.headers()['content-type']||'')||Number(res.headers()['content-length'])>9000000)return
    try{
      const frame=res.frame(),id=epoch,url=frame.url()
      if(modeFor(frame.url())!==mode)return
      const json=await res.json()
      if(frame.url()!==url||epoch!==id||modeFor(frame.url())!==mode||!started)return
      const rows=pickJSON(mode,json)
      // A changed filter with no results must not resurrect the previous selection.
      if(rows.length>1)captured.set(frame,{mode,rows,url,at:clock()})
      else if(Array.isArray(json)||Array.isArray(json?.rows)||Array.isArray(json?.data)||Array.isArray(json?.items)||Array.isArray(json?.studentTableVms))captured.delete(frame)
    }catch{}
  })
  p.on('framedetached',f=>captured.delete(f))
  p.on('close',()=>{for(const f of captured.keys())if(f.page()===p)captured.delete(f)})
  p.on('framenavigated',f=>{
   captured.delete(f)
   if(!started||f!==p.mainFrame())return
   const u=f.url()
   if(/^https:/.test(u)&&(!official(u,site)||/\/(login|sso|signin|logout)(\/|$)/i.test(new URL(u).pathname))){clear();auto=false;direct=false;stage='login';note='请在学校页面完成身份认证。';send()}
  })
 }
 const client=browser||officialWindow({name:'education',base,onPage:observe,onClose:()=>{auto=false;started=false;direct=false;stage='closed';clear();send()}})
 const status=()=>({rev,busy,stage,visible:client.visible(),note,auto,direct,lastCheck,expires,
   records:[...snapshots.values()].filter(r=>clock()-r.at<30*60000).map(({mode,rows,at,via,warnings,changed})=>({mode,count:rows.length-1,at,via,issues:warnings.length,...(changed?{changed:true}:{})}))})
 async function openAdditional(){
  const pages=client.pages().filter(p=>!p.isClosed())
  const before=epoch
  // The school can finish SSO at /home/ even for a deep link. Only use that
  // exact landing page to open the standard read-only destinations.
  if(!pages.some(p=>p.frames().some(f=>modeFor(f.url())||landing(f.url()))))return false
  for(const name of ['courses','exams','grades']){
   if(stopping||!started||!client.active()||before!==epoch)return false
   if(pages.some(p=>p.frames().some(f=>modeFor(f.url())===name)))continue
   const p=await client.openAcademic(name)
   if(!p||!official(p.url(),site)||/\/(?:login|sso|signin)(?:\/|$)/i.test(new URL(p.url()).pathname))return false
  }
  return before===epoch
 }
 async function scan(withCalendar=false){
  let n=0,tables=0,home=false,courseIssue='',login=false,pages=client.pages().slice(-12)
  const problems=[],roomPages=[],semesters=[]
  const pending=new Map()
  const add=(mode,rows,via,warnings=[])=>{
    if(!mode||!rows||rows.length<2||JSON.stringify(rows).length>8*1024*1024)return false
    const at=clock()
    pending.set(mode,{mode,rows,via,at,warnings})
    return true
  }
  const scanEpoch=epoch
  for(const page of pages){
    for(const frame of page.frames().slice(0,20)){
      const u=frame.url()
      if(!official(u,site)){if(frame===page.mainFrame()&&/^https:/.test(u))login=true;continue}
      if(/\/(login|sso|signin)(\/|$)/i.test(new URL(u).pathname)){login=true;continue}
      if(landing(u)){home=true;continue}
      let mode=modeFor(u)
      if(mode&&frame.locator&&await frame.locator('input[type=password]:visible').count().catch(()=>0)){login=true;continue}
      if(!mode&&/^\/student\/for-std\//.test(new URL(u).pathname)){
       const roomHeader=await frame.locator('table th:visible').filter({hasText:/日期\s*时间\s*地点\s*人员/}).count().catch(()=>0)
       if(roomHeader)mode='rooms'
      }
      if(!mode||stopping)continue
      tables++
      try{
        if(withCalendar&&mode==='courses'){
         try{
          const raw=await frame.evaluate(readCoursePage)
          if(stopping||!started||frame.url()!==u)continue
          if(raw?.issue==='login'){login=true;continue}
          if(['semester','empty','change'].includes(raw?.issue))courseIssue=raw.issue
          if(raw?.semester)semesters.push(raw.semester)
          const result=raw?.issue?null:courseGrid(raw,raw?.semester)
          if(result?.rows?.length>1&&add(mode,result.rows,'所选学期课表',result.warnings))continue
          problems.push(raw?.issue==='semester'?'请在课表选择学期。':raw?.issue==='change'?'学期已切换，请重新读取。':raw?.issue==='empty'?'该学期没有课表条目。':result?.warnings?.length?'课表日期不够明确，请核对学期校历。':'未能读取学期打印表，已尝试当前表格。')
          if(['change','empty','semester','size'].includes(raw?.issue)||result?.warnings?.length)continue
         }catch{problems.push('学期打印表未返回，已尝试当前表格。')}
        }
        // Ignore unrelated columns, particularly person identifiers and contact details.
        const result=await frame.evaluate(visibleTables,keepHeader.source)
        const response=captured.get(frame)
        const rendered=mergeTables(result.tables,mode)
        const current=response&&response.mode===mode&&response.url===u&&clock()-response.at<30*60*1000
        // A visible selection is more authoritative than a response from an earlier filter.
        const data=rendered?.rows||(current&&(!withCalendar||mode!=='courses')?response.rows:null)
        if(!data||!started||frame.url()!==u)continue
        if(mode==='rooms'){
         const labels=result.roomTerms||[]
         roomPages.push({rows:data,term:labels[0]||result.term,mixed:labels.length>1})
         continue
        }
        const semIndex=data[0].indexOf('学期')
        if(result.term&&semIndex>=0&&current&&data===response.rows&&data.slice(1).some(r=>r[semIndex]&&r[semIndex]!==result.term)&&mode==='courses')continue
        const rows=result.term?(semIndex<0?data.map((r,i)=>[...r,i?result.term:'学期']):data.map((r,i)=>r.map((c,j)=>i&&j===semIndex&&!c?result.term:c))):data
        add(mode,rows,current&&data===response.rows?'教务页面数据':'当前可见表格')
      }catch{}
    }
  }
  lastCheck=clock()
  if(stopping||!started||!client.active()){stage='closed';clear();return}
  if(scanEpoch!==epoch)return
  const packed=roomBundle(roomPages,semesters)
  if(packed?.issue)problems.push(packed.issue)
  else if(packed){
   const {rows,...meta}=packed
   if(add('rooms',rows,packed.dates?'开课页与校历对照':'教务开课页面'))Object.assign(pending.get('rooms'),meta)
   else problems.push('本次开课表过大，请导出后按校区筛选。')
  }
  // Compare in memory and publish only a flag. Reordering the same rows
  // is common on reload, so it does not count as a schedule change.
  for(const [mode,item] of pending){
   const prev=snapshots.get(mode)
   if(!prev||prev.via!==item.via)continue
   const canonical=rows=>JSON.stringify([rows[0],...rows.slice(1).map(v=>JSON.stringify(v)).sort()])
   item.changed=canonical(prev.rows)!==canonical(item.rows)||JSON.stringify(prev.dates)!==JSON.stringify(item.dates)
  }
  snapshots.clear()
  n=pending.size
  for(const [mode,value] of pending)snapshots.set(mode,value)
  expires=n?Math.min(...[...pending.values()].map(r=>r.at))+30*60*1000:0
  if(login){stage='login';auto=false;direct=false;clear();note='请在学校原站登录。已导入的本机课表和成绩会保留。'}
  else if(n){stage='ready';note='读取了 '+n+' 种学习数据。请核对后保存。'+problems.join('')}
  else if(home&&!tables){stage='landing';note='当前在教务首页。点“同步课表、考试和成绩”可打开对应页面，或在教务窗口进入全校开课查询。'}
  else if(courseIssue){stage=courseIssue==='empty'?'noRows':'selection';note=problems.join('')+'请在教务窗口核对学期后重新同步。'}
  else{stage='empty';note='还没有读到可导入的行。请打开个人课表、考试安排、成绩单或全校开课结果，等表格显示后再读取。'+problems.join('')}
 }
 async function perform(mode){
  try{
    if(mode==='open'){
      started=true
      await client.open(true)
      if(!snapshots.size){
       const atHome=client.pages().some(p=>p.frames().some(f=>landing(f.url())))
       stage=atHome?'landing':'waiting'
       note=atHome?'当前在教务首页。点“同步课表、考试和成绩”可打开对应页面。':'请在学校原站登录，打开要同步的表格。'
      }else{stage='ready';note='已回到教务窗口。若更改了学期或筛选条件，请重新读取。'}
    }else if(mode==='close'){
      started=false;direct=false;auto=false;clear();await client.close();stage='closed';note='已清除待导入记录。退出学校账号请在学校页面办理。'
    }else{
      if(!client.active())throw Error()
      if(mode==='sync'){
        direct=await openAdditional()
        if(!direct){note='请先在学校页面登录，打开个人课表后再同步。';stage='login';auto=false;clear();return}
        await new Promise(r=>setTimeout(r,1200))
      }
      if(mode==='reload'){
        for(const p of client.pages()){
          if(!modeFor(p.url())||p.isClosed())continue
          captured.delete(p.mainFrame())
          await p.reload({waitUntil:'domcontentloaded',timeout:13000})
        }
        await new Promise(r=>setTimeout(r,2300))
      }
      await scan(mode==='sync'||mode==='reload'&&direct)
    }
  }catch{stage='error';auto=false;clear();note='学校页面尚未就绪。请检查校园网或学校 VPN、浏览器和登录状态。'}
  finally{busy=false;send()}
 }
 function command(mode,consent){
  if(busy||stopping||!['open','close','scan','reload','toggle','sync'].includes(mode))return false
  if(mode!=='close'&&consent!==true)return false
  if(mode!=='open'&&mode!=='close'&&!client.visible())return false
  if(mode==='toggle'){auto=!auto;send();return true}
  busy=true;note='';send();job=perform(mode);return true
 }
 function tick(){
   for(const [f,r] of captured)if(clock()-r.at>=30*60*1000)captured.delete(f)
   if(expires&&clock()>=expires){clear();stage=client.active()?'waiting':'closed';note='预览已过期，需要重新读取。';send()}
   if(auto&&!busy&&client.visible()&&clock()-lastCheck>15*60000)command('reload',true)
 }
 async function shutdown(){stopping=true;started=false;clear();await client.close();await job}
 const get=mode=>modes.includes(mode)&&expires>clock()?snapshots.get(mode)||null:null
 return {status,tick,command,get,shutdown,observe,idle:async()=>{await job}}
}
module.exports={roomBundle,modeFor,cleanTable,mergeTables,pickJSON,educationService,dateOf,tm}

