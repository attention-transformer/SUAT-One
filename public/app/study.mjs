import {removeRecord} from './removal.mjs'
import {db,rt,commit,checkpoint,updateProfile,api} from './state.mjs'
import {gradePoints,periods,landmarks,guessSpot,building,matches,refs,flat,places} from './data.mjs'
import {today,plus,fullDate,shortDate,relative,when,weekday,validDate,validTime,weekStart,offset,min,id,cleanEvent,grade,gradeKey,planGrades,stats,targetGrade,regression,courseEvents,previewImport,eventSort,eventTime} from './domain.mjs'
import {readFile,readRoomFiles,csv,tableRows} from './imports.mjs'
import {resultBlocks,$,$$,esc,icon,btn,ib,href,more,did,blank,dialog,close,topModal,toast,ask,section,panel,note,hint,row,reference,external,refsList,mapButton,worldButton,register,render,go,eventRow,status,picks,star,form,field,input,area,select,check,search,download,submit,showError,emit} from './ui.mjs'
import {openEvent,importBtn,addEvents} from './agenda.mjs'
import {schoolRecord,clearSchool} from './phone-school.mjs'
import {compareClasses,compareScores,compareRoomData} from './academic-diff.mjs'
import {termAdvice} from './terms.mjs'
import {roomPage} from './rooms.mjs'
import {placeName} from './room-query.mjs'
import {planning,toolsPage} from './study-tools.mjs'
const unique=v=>[...new Set(v)]
const credits=rows=>stats(rows)
const gradeText=g=>g==='PF-F'?'F（不计绩点）':g==='P'?'P（通过）':g
const breakdown=g=>[['平时',g.coursework],['期中',g.midterm],['期末',g.finalExam],['总评',g.overall]].filter(([,v])=>v).map(([n,v])=>n+' '+v).join('　')
const studyModes=['课程','考试','日程','成绩','教务','教室']
const labels=['课程','考试','日程','成绩','全校开课选班','教室排课']
const uploadTypes=studyModes.map((v,i)=>[v,labels[i]])
function importWindow(mode='课程'){
 if(!studyModes.includes(mode))mode='课程'
 const el=dialog('导入学习数据',form('readExport',
 field('数据类型',select('mode',uploadTypes,mode),'full')+
 `<div id="import-guide" class="full"></div>`+
 field('选择本机文件',input('file','','file','accept=".xlsx,.csv,.ics,.txt,.tsv" required'),'full','文件只在本机读取，单次不超过 25 MB。')+
 `<div id="term-settings" class="full"><div data-term-advice></div>${reference('w39','external','对照学校校历')}
 <div class="fields">${field('第一周周一',input('first',db.profile.weekOne,'date'))}${field('排课截止日',input('last',db.profile.lastDate,'date'))}</div>
 ${check('termVerified','我已按该学期校历核对周次与节次')}</div>`,'读取并预览',btn('下载空白模板','template',mode,'FileDown','link')),'editor')
 const refreshRange=()=>{
  const weekOne=$('[name=first]',el).value,lastDate=$('[name=last]',el).value
  $('[data-term-advice]',el).innerHTML=note(termAdvice({weekOne,lastDate})+'停课日和节次可在学期设置中修改。','fine')
  $('[name=termVerified]',el).checked=false
 }
 for(const node of $$('[name=first],[name=last],[name=file]',el))node.addEventListener('change',refreshRange)
 const update=()=>{
  refreshRange()
  const m=$('select[name=mode]',el).value
  $('input[name=file]',el).multiple=m==='教室'
  $('#term-settings',el).hidden=!['教务','教室'].includes(m)
  $('#import-guide',el).innerHTML=hint(({教务:'从教务系统“全校开课查询”导出 Excel，包含课程名称、教学班、日期时间地点人员等字段。预览时只选择自己修读的教学班。',教室:'可以同时选择本科、研究生等同学期的多张全校开课表。合并排课后查询教室，个人课表会保留。',成绩:'支持课程名称、学分、学期、等级或课程绩点。平时、期中、期末和总评成绩可选。只有过程成绩的课程会标为待出分。百分制请同时填教务绩点。',课程:'支持 ICS 日历，或包含名称、日期、开始时间、结束时间和地点的 Excel / CSV。教务系统的全校文件请选“全校开课选班”。',考试:'支持日历或含课程名称、考试日期、考试时间、考场、座位号的表格。请对照准考证复核。',日程:'导入 ICS、Excel 或 CSV，可包含多种安排。无时区的时间按北京时间读取。'})[m],'FileSpreadsheet')
  const t=$('[data-act=template]',el);t.dataset.id=m;t.hidden=['教务','教室'].includes(m)
 }
 $('select[name=mode]',el).onchange=update;update()
}
function scheduleSample({slots}){
 const days=unique(slots.map(s=>s.date)).sort()
 const loc=unique(slots.map(s=>s.campus)).join('、')
 const sample=[],seen=new Set()
 for(const slot of [...slots].sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start)){
   const name=placeName(slot),key=slot.campus+name
   if(seen.has(key))continue
   seen.add(key)
   sample.push(`<div class="preview-row"><strong>${esc(name)}</strong><span>${esc(slot.date)}　第 ${slot.start}${slot.end===slot.start?'':'–'+slot.end} 节</span></div>`)
   if(sample.length===8)break
 }
 const range=days[0]+(days.length>1?' 至 '+(days[0].slice(0,4)===days.at(-1).slice(0,4)?days.at(-1).slice(5):days.at(-1)):'')
 return section('排课抽样',status(days.length+' 天有记录'))+note([loc,range].filter(Boolean).join('　'))+
   `<div class="preview-lines">${sample.join('')}</div>`+note('每个地点只列首次排课，最多展示 8 个。保存后可按日期和楼栋查看。','fine')
}
function diffText(item,isGrade){
 return isGrade?[item.term,gradeText(item.letter),item.points!=null?item.points+' 绩点':'',breakdown(item),item.category].filter(Boolean).join('　'):
  [item.date,eventTime(item),item.location,item.seat?'座位 '+item.seat:'',item.teacher,item.section].filter(Boolean).join('　')
}
function changesPanel(pairs,old,isGrade){
 if(!pairs.length&&!old.length)return ''
 const row=pairs.map(({before,after,changed},i)=>`<label class="check academic-change">
 <input type="checkbox" data-update="${i}"><span class="rowtext"><strong>${esc(after.title)} · ${esc(changed.join('、'))}变更</strong>
 <span class="meta">原来　${esc(diffText(before,isGrade))}</span><span>本次　${esc(diffText(after,isGrade))}</span></span></label>`).join('')
 const missing=old.length?`<details class="issues"><summary>本次课表里未找到 ${old.length} 项原有课程</summary>
 ${note('缺少记录可能是退选、调课或本次页面没有加载完整。请先核对原站，只勾选需要移除的课次。')}
 ${old.map((r,i)=>check('missing'+i,'移除 '+r.title+'　'+diffText(r,false),false,'yes','data-missing="'+i+'"')).join('')}</details>`:''
 return (pairs.length?section('核对 '+pairs.length+' 项变更')+note('勾选后才会更新对应记录。未选中的变更保留本机原值。'+(!isGrade?'更新会保留日程编号、个人备注和提醒。':''))+
 check('dropOld','采用以下全部变更')+`<div class="change-list">${row}</div>`:'')+missing
}
function previewWindow(result,mode,term){
 const {courses=[],roomData,data,errors}=result
 const isGrade=mode==='成绩',isRoom=!!roomData
 if(!data.length&&!courses.length&&!roomData?.slots?.length)throw new Error('没有可导入的记录。'+(errors[0]||'请核对表头和日期范围。'))
 const onlyRooms=mode==='教室'&&isRoom
 const trusted=term?.source==='education'&&!errors.length
 const diff=trusted&&(mode==='课程'&&term?.via==='所选学期课表'||mode==='考试')?compareClasses(data,db.events):{pairs:[],missing:[],untouched:data}
 const pairs=trusted&&isGrade?compareScores(data,db.grades):diff.pairs
 const old=diff.missing
 const roomChanges=compareRoomData(db.rooms,roomData)
 const guard=checkpoint(),before=term?.source==='education'?JSON.stringify(isGrade?db.grades:isRoom?db.roomsInfo:db.events):''
 const notes=errors.length?`<details class="issues"><summary>${errors.length} 条解析提示，未识别部分不会导入</summary>${errors.slice(0,60).map(s=>note(s)).join('')}</details>`:''
 const content=`${notes}${isRoom?hint((result.summary?.exactCalendar?'已采用教务日期对照。':'')+(result.summary?.files>1?'合并了 '+result.summary.files+(term?.source==='education'?' 个开课页，已按排课时间和地点去重。':' 份表，去除 '+result.summary.duplicateSlots+' 个重复时段。'):'')+'识别了 '+roomData.rooms.length+' 个教学地点、'+roomData.slots.length+' 个排课时段。仅覆盖本次读取内容。'+(db.rooms?'保存会替换原排课快照。':''),'School'):''}
 ${courses.length?`<h3>选择自己修读的教学班</h3>${search('selectCourse','输入课程名或教学班代码')}<div class="course-choose"></div><div class="chosen-courses"></div>`:''}
 ${onlyRooms?scheduleSample(roomData):isRoom?check('replaceRooms','同时保存教室排课快照',!db.rooms):''}
 ${changesPanel(pairs,old,isGrade)}
 ${roomChanges?hint('与本机快照相比，时段相同 '+roomChanges.same+' 个、新增 '+roomChanges.added+' 个、未找到 '+roomChanges.absent+' 个。'+(roomChanges.absent?'请核对是否少了学期、校区或开课页。未找到不代表停课。':''),'Info',roomChanges.absent?'warn':''):''}
 <div class="preview"></div>
 <div class="error" hidden role="alert"></div>
 <div class="formend">${term?.source==='education'?btn('取消','cancelAcademicPreview'):btn('重新选择','backImport',mode)}${btn(onlyRooms?'保存排课':'确认导入','commitImport','','Check','btn primary')}</div>`
 const el=dialog('核对导入内容',content,'wide')
 const selected=new Set()
 function populate(q=''){
   if(!courses.length)return
   const found=courses.map((v,i)=>[v,i]).filter(([v])=>matches(q,v.title,v.section))
   $('.course-choose',el).innerHTML=found.length?found.slice(0,180).map(([course,i])=>`<label class="check choose-row"><input type="checkbox" data-course="${i}" ${selected.has(i)?'checked':''}><span class="rowtext"><strong>${esc(course.title)}</strong><span class="meta">${esc(course.section)}　${course.slots.length} 个时段</span></span></label>`).join('')+(found.length>180?note('列表较长，请搜索具体课程。'):''):note('没有匹配的教学班。')
 }
 function draw(){
  const include=onlyRooms||!!$('[name=replaceRooms]',el)?.checked
  let rows=courses.length?courseEvents([...selected].map(i=>courses[i]),db.profile.periods):diff.untouched
  if(courses.length)$('.chosen-courses',el).innerHTML=`<p class="muted">已选 ${selected.size} 个班　${[...selected].map(i=>esc(courses[i].title)).join('、')}</p>`
  const chosen=$$('[data-update]:checked',el).map(input=>pairs[Number(input.dataset.update)])
  const absent=$$('[data-missing]:checked',el).map(input=>old[Number(input.dataset.missing)])
  const master=$('[name=dropOld]',el)
  if(master){master.checked=chosen.length===pairs.length;master.indeterminate=!!chosen.length&&chosen.length<pairs.length}
  const remove=isGrade?[]:[...absent,...chosen.map(pair=>pair.before)]
  const gone=new Set(remove.map(e=>e.id))
  const revisions=chosen.map(pair=>pair.after)
  let fresh,duplicates,conflicts=[],updates=[]
  if(isGrade){
   ;({fresh,duplicates,updates}=planGrades(rows,db.grades))
   const revised=new Set(pairs.map(p=>gradeKey(p.after)))
   duplicates=duplicates.filter(g=>!revised.has(gradeKey(g)))
   updates.push(...revisions)
  }else ({fresh,duplicates,conflicts}=previewImport([...revisions,...rows],remove.length?db.events.filter(e=>!gone.has(e.id)):db.events))
  const planned=[...updates,...fresh]
  const warnings=conflicts.length?hint('有 '+conflicts.length+' 项与其他安排重叠。'+conflicts.slice(0,4).map(v=>v.event.date+' '+v.event.title+' / '+v.with[0].title).join('，'),'TriangleAlert','warn'):''
  $('.preview',el).innerHTML=onlyRooms?'':section(isGrade?'拟导入 '+planned.length+' 门成绩':'拟加入 '+fresh.length+' 项日程')+
   (updates.length>(isGrade?chosen.length:0)?hint('其中 '+(updates.length-chosen.length)+' 门将补录同学期、同名、同学分课程的最终成绩。保留原有的过程分数，表内有新分数时以本次为准。','Info'):'')+
   (duplicates.length?hint('将跳过 '+duplicates.length+' 项重复记录。'+(isGrade?'同学期同名课程视为重复，请核对重修记录。':'')):'')+warnings+
   `<div class="preview-lines">${planned.slice(0,80).map(r=>`<div class="preview-row"><strong>${esc(r.title)}</strong><span>${esc(isGrade?(r.term+'　'+r.credits+' 学分　'+gradeText(r.letter)+'　'+breakdown(r)):(r.date+'　'+eventTime(r)+'　'+r.location+(r.seat?' 座位 '+r.seat:'')))}</span></div>`).join('')}</div>`+(planned.length>80?note('为便于预览，仅展开前 80 项。'):'')
  const ok=$('[data-act=commitImport]',el)
  ok.disabled=!planned.length&&!remove.length&&!(include&&roomData?.slots?.length)
  el.plan={mode,guard,before,remove,absent,chosen,fresh,updates,duplicates,conflicts,roomData:include?roomData:null,summary:result.summary||{},term,errors}
 }
 el.addEventListener('change',e=>{
   if(e.target.name==='dropOld')for(const opt of $$('[data-update]',el))opt.checked=e.target.checked
   if(e.target.dataset.course!==undefined){const i=+e.target.dataset.course;e.target.checked?selected.add(i):selected.delete(i)}
   draw()
 })
 if(courses.length)$('[name=selectCourse]',el).oninput=e=>populate(e.target.value)
 if(term?.source==='education'){
   const expire=()=>{
    if(!el.open)return
    if(!rt.school?.records?.some(r=>r.mode===term.kind&&r.at===term.at)||Date.now()>=term.expires){
      el.close()
      toast('教务预览已清除或更新，请重新核对。')
    }
   }
   const timer=setTimeout(expire,Math.max(0,term.expires-Date.now()+50))
   window.addEventListener('suat-links',expire)
   el.addEventListener('close',()=>{clearTimeout(timer);window.removeEventListener('suat-links',expire);el.plan=null;if(term.phone&&rt.school?.records?.[0]?.at===term.at)clearSchool()},{once:true})
   expire()
 }
 populate();draw()
}
function gradeEditor(key){
 const g=db.grades.find(x=>x.id===key)||{}
 const fields=field('课程名称',input('title',g.title,'text','required autofocus maxlength="150"'),'full')+
 field('学分',input('credits',g.credits||'','number','min="0.01" step="0.01" required max="100"'))+
 field('课程成绩',select('letter',[['','选择等级'],...Object.keys(gradePoints).map(s=>[s,gradeText(s)])],g.letter||'','required'))+
 `<div class="full" id="manual-point" ${g.letter==='自填'?'':'hidden'}>${field('教务绩点',input('points',g.points??'','number','min="0" max="4.3" step=".01"'))}</div>`+
 field('学期',input('term',g.term||'','text','placeholder="例如 2026 秋" maxlength="60"'))+
 field('课程类别',input('category',g.category||'','text','placeholder="例如 专业必修" maxlength="40"'))+
 `<details class="full" ${breakdown(g)?'open':''}><summary>过程成绩与总评</summary>
 <div class="fields">${field('平时或过程成绩',input('coursework',g.coursework,'text','maxlength="120"'))}${field('期中成绩',input('midterm',g.midterm,'text','maxlength="40"'))}
 ${field('期末成绩',input('finalExam',g.finalExam,'text','maxlength="40"'))}${field('总评成绩',input('overall',g.overall,'text','maxlength="40"'))}</div>
 ${note('只记录原始分数。成绩还没公布时选“待出分”，暂不计入绩点与已获学分。','fine')}</details>`+
 `<div class="full">${check('omit','保留记录，排除本次试算（如重复修读）',g.omit)}</div>`+
 note('本科试算参照学生手册的 4.3 制。P 和二级制 F 不计入绩点。百分制请填教务系统给出的实际绩点。','full fine')
 const el=dialog(g.id?'编辑成绩':'记录成绩',form('grade',fields,'保存成绩',g.id?btn('删除记录','deleteGrade',g.id,'Trash2','text-danger'):''))
 $('form',el).itemKey=g.id
 $('[name=letter]',el).onchange=e=>$('#manual-point',el).hidden=e.target.value!=='自填'
}
function gradePage(update=false){
 const terms=unique(db.grades.map(g=>g.term||'未填学期'))
 const term=terms.includes(rt.gradeTerm)?rt.gradeTerm:'全部学期'
 const set=db.grades.filter(g=>term==='全部学期'||(g.term||'未填学期')===term)
 const s=credits(set),all=credits(db.grades),goal=+db.profile.goal
 const blocks=resultBlocks({list:
 (set.length?`<div class="summary-line"><span>加权绩点 <b>${s.gpa===null?'—':s.gpa.toFixed(2)}</b></span><span>获得学分 <b>${s.earned}</b></span><span>计入绩点的学分 <b>${s.weight}</b></span></div>
 <div class="grade-table">${set.map(g=>`<button type="button" class="grade-row" ${did('newGrade',g.id)}><span class="rowtext"><strong>${esc(g.title)}</strong><span class="meta">${esc([g.term,g.category,g.omit?'未计入':''].filter(Boolean).join(' / '))}</span>${breakdown(g)?`<span class="meta grade-breakdown">${esc(breakdown(g))}</span>`:''}</span><span>${g.credits} 学分</span><span>${esc(gradeText(g.letter))}</span><b>${g.omit||g.points===null?'—':g.points.toFixed(1)}</b>${icon('ChevronRight',16)}</button>`).join('')}</div>`:blank('先录入一门成绩','可以从教务导出表读取等级、学分和课程绩点，或逐门填写。',btn('录入成绩','newGrade','','Plus','btn'),'ChartColumn'))},update)
 if(update)return
 return `<div class="double"><div class="stack">${panel(section('成绩记录',btn('导入成绩','import','成绩','FileUp','link')+btn('导出表格','exportGrades','','Download','link')),
 `<div class="controls">${select('gradeTerm',['全部学期',...terms],term,'aria-label="按学期筛选" class="compact-select"')}${reference('portal','external','打开学校服务平台')}</div>`+
 blocks.list+
 hint('仅计算本机记录。教务系统出分、补考、重修与官方学分认定请在学校系统确认。')+reference('book31','external','核对学生手册的 4.3 制换算表'))}
 ${panel(section('学分进度',btn('设置目标','creditGoal','','Pencil','link')),goal>0?`<div class="spread"><strong>${all.earned} / ${goal} 学分</strong><span>还差 ${Math.max(0,goal-all.earned).toFixed(2)} 学分</span></div><progress max="${goal}" value="${Math.min(all.earned,goal)}"></progress>`:note('按你的年级和培养方案设置毕业目标。完成总学分不等于满足各类别毕业条件。')+more('查看培养方案','study/planner'))}</div>
 <aside class="stack">${panel(section('绩点试算'),note('以全部已录入成绩为基准。')+form('whatIf',field('目标绩点',input('target','3.5','number','required min="0" max="4.3" step="0.01"'))+field('剩余计绩学分',input('remaining',20,'number','required step="0.1" min="0.1" max="999"')),'计算所需绩点')+'<div id="estimate" aria-live="polite"></div>')}
 ${panel(section('等级对照'),`<div class="point-list">${Object.entries(gradePoints).filter(([,v])=>v!==null).map(([k,v])=>`<div><span>${k}</span><b>${v.toFixed(1)}</b></div>`).join('')}</div>`+note('按学分加权平均。二级制 P/F 不参与平均。','fine'))}</aside></div>`
}
export function studyExtra(){return ({grades:gradePage,rooms:roomPage,planner:planning,tools:toolsPage})[rt.tab]()}
register({
 cancelAcademicPreview:()=>close(),
 async academicPreview(kind){
   const record=rt.school?.records?.find(r=>r.mode===kind)
   if(!record)return toast('请重新读取教务表格。')
   const {rows,warnings=[],dates:calendarDates,term:roomTerm,files}=rt.school?.phone?schoolRecord(kind,record.at):await api('education',{mode:'preview',kind,at:record.at})
   const mode=({courses:'课程',exams:'考试',grades:'成绩',rooms:'教室'})[kind]
   const opts={source:'education',phone:!!rt.school?.phone,at:record.at,via:record.via,kind,expires:rt.school.expires,weekOne:db.profile.weekOne,lastDate:db.profile.lastDate,excludedDates:db.profile.exclusions,periods:db.profile.periods}
   let result
   if(mode==='教室'){
     const source=roomTerm?'教务显示的学期为 '+roomTerm+'。':'未能识别教务学期。'
     const calendar=calendarDates?'将采用同学期的教务日期对照，跳过没有对应日期的课次。':'缺少对应的教务日期，将按本机校历换算。'+termAdvice(opts)
     if(!await ask('确认教务周次',source+calendar+'只统计已加载的 '+(files||1)+' 个开课页。','继续核对'))return
     const parsed=globalThis.CampusAcademicExport.parse(rows,{...opts,calendarDates})
     parsed.summary.files=files||1
     result={roomData:parsed.data,summary:parsed.summary,data:[],errors:[]}
     if(parsed.summary.missingDates)result.errors.push(parsed.summary.missingDates+' 个课次缺少唯一的教务日期对照，已跳过。')
     if(parsed.summary.excludedSlots)result.errors.push('按本机停课设置跳过 '+parsed.summary.excludedSlots+' 个时段。')
     if(parsed.summary.segmentsWithoutRoom||parsed.summary.unparsedSegments)result.errors.push('含未能定位的排课，请查看导入后的覆盖提示。')
   }else{
     result=tableRows(rows,mode,opts.periods)
     if(mode!=='成绩')for(const e of result.data){e.source='教务直连';if(mode==='考试'&&e.term&&!warnings.length&&!result.errors.length)e.termExam=true;if(mode==='课程'&&opts.via==='所选学期课表'&&!warnings.length&&!result.errors.length)e.termCourse=true}
   }
   result.errors=[...warnings,...result.errors]
   previewWindow(result,mode,opts)
   $('[data-connector=edu]')?.closest('dialog')?.close()
 },
 import:importWindow,backImport:mode=>{close();importWindow(mode)},
 template:mode=>download(mode+'导入模板.csv',csv([mode==='成绩'?['课程名称','学分','等级','课程绩点','学期','类别','过程成绩','期中成绩','期末成绩','总评成绩']:['名称','日期','开始时间','结束时间','地点','类型','教师','教学班','座位号','学期','备注']]),'text/csv;charset=utf-8'),
 async commitImport(_,b){
   const d=b.closest('dialog'),plan=d.plan
   if(b.disabled||!plan)return
   b.disabled=true
   try{
    const {fresh,updates,remove,absent,chosen,mode,roomData,term,conflicts}=plan
    if((chosen.length||remove.length||conflicts.length||roomData&&db.rooms)&&!await ask('确认本次导入？',[chosen.length?'按本次教务结果更新 '+chosen.length+' 项已勾选的变更。':'',absent.length?'移除 '+absent.length+' 项在本次课表中未找到的旧课次。':'',conflicts.length?conflicts.length+' 项存在时间冲突。':'',roomData&&db.rooms?'已有教室排课快照将被替换。':''].join(''),'继续导入',!!remove.length))return
    if(term?.source==='education'){
     if(term.phone)schoolRecord(term.kind,term.at)
     else await api('education',{mode:'check',kind:term.kind,at:term.at})
     if(!d.open||d.plan!==plan)return
     if(plan.before!==JSON.stringify(mode==='成绩'?db.grades:mode==='教室'?db.roomsInfo:db.events))throw new Error('本机记录已变化，请重新核对后导入。')
    }
    const changes={},message=[]
    if(chosen.length&&mode!=='成绩'){
     if(chosen.some(({before})=>!fresh.some(e=>e.id===before.id)))throw Error('存在重复的日程，已保留原记录。请重新核对。')
     message.push('更新 '+chosen.length+' 项安排')
    }
    if(remove.length){
     const ids=new Set(remove.map(e=>e.id))
     changes.events=db.events.filter(e=>!ids.has(e.id))
     if(absent.length)message.push('移除 '+absent.length+' 项旧课次')
    }
    if(roomData&&roomData.slots.length){
     changes.rooms=roomData
     const dates=roomData.slots.map(r=>r.date).sort()
     changes.roomsInfo={imported:today(),files:plan.summary.files||1,first:dates[0],last:dates.at(-1),source:term?.source==='education'?'education':'file',exactCalendar:!!plan.summary.exactCalendar,missingDates:plan.summary.missingDates||0,missing:(plan.summary.segmentsWithoutRoom||0)+(plan.summary.unparsedSegments||0)}
     message.push(roomData.rooms.length+' 间教室')
    }
    if(updates.length){
     const changed=new Map(updates.map(g=>[g.id,g]))
     const confirmed=new Set(chosen.map(pair=>pair.before.id))
     if(db.grades.filter(g=>changed.has(g.id)&&(g.letter==='待出分'||confirmed.has(g.id))).length!==updates.length)throw new Error('原成绩已变动，请重新选择文件。')
     changes.grades=db.grades.map(g=>changed.get(g.id)||g);message.push('更新 '+updates.length+' 门成绩')
    }
    if(fresh.length){
     if(mode==='成绩'){changes.grades=[...changes.grades||db.grades,...fresh];message.push(fresh.length+' 门成绩')}
     else{changes.events=[...changes.events||db.events,...fresh].sort(eventSort);if(fresh.length>chosen.length)message.push((fresh.length-chosen.length)+' 项日程')}
    }
    if(['教务','教室'].includes(mode)&&term?.source!=='education')changes.profile={...db.profile,weekOne:term.weekOne,lastDate:term.lastDate}
    if(!Object.keys(changes).length)throw new Error('请至少选择一项。')
    changes.history=[{at:Date.now(),title:message.join('、'),mode},...db.history].slice(0,80)
    await commit(changes,plan.guard)
    if(changes.rooms)Object.assign(rt,{roomHistory:null,roomPrevious:null,room:null,roomLimit:0})
    if(changes.events&&fresh.length)rt.date=fresh.map(e=>e.date).sort().find(d=>d>=today())||fresh[0].date
    if(mode==='成绩')rt.gradeTerm='全部学期'
    if(mode==='考试')rt.examTerm='全部学期'
    d.close()
    go('study/'+(mode==='成绩'?'grades':!fresh.length&&roomData?'rooms':mode==='考试'?'exams':mode==='日程'?'agenda':'week'))
    toast('已导入 '+message.join('、'))
   }finally{b.disabled=false}
 },
 newGrade:gradeEditor,deleteGrade:key=>removeRecord('grades',key,'删除成绩记录？','本机的学分与绩点将随之重算。'),
 exportGrades:()=>{if(!db.grades.length)return toast('当前没有成绩记录');download('个人成绩.csv',csv([['课程名称','学期','学分','等级','课程绩点','类别','是否排除','过程成绩','期中成绩','期末成绩','总评成绩'],...db.grades.map(g=>[g.title,g.term,g.credits,g.letter,g.points,g.category,g.omit?'是':'否',g.coursework,g.midterm,g.finalExam,g.overall])]),'text/csv;charset=utf-8')},
 creditGoal:()=>dialog('毕业学分目标',form('creditGoal',field('计划总学分',input('goal',db.profile.goal||'','number','min="0" max="500" step="0.01" required autofocus'),'full','填 0 可以取消目标。')),'compact'),
},{
 async readExport(v,f){
  if(!v.file?.name)throw new Error('请先选择文件。')
  if(['教务','教室'].includes(v.mode)){
   if(!v.termVerified)throw new Error('请按教务校历核对本学期周次与节次。')
   if(!validDate(v.first)||weekStart(v.first)!==v.first||!validDate(v.last)||v.last<v.first)throw new Error('请核对第一周周一和排课截止日。')
  }
  const opts={weekOne:v.first,lastDate:v.last,excludedDates:db.profile.exclusions,periods:db.profile.periods}
  try{
    const files=f.elements.file.files
    if(v.mode!=='教室'&&files.length>1)throw Error('请只选择一份文件。')
    const result=v.mode==='教室'?await readRoomFiles(files,opts):await readFile(v.file,v.mode,opts)
    if(!f.isConnected||!f.closest('dialog')?.open)return
    if(result.roomData&&!['教务','教室'].includes(v.mode))throw new Error('检测到全校开课文件，请切换到“全校开课选班”核对学期。')
    previewWindow(result,v.mode,opts)
    f.closest('dialog').close()
  }catch(error){
    if(error?.name!=='Error')throw error
    showError(error,f)
  }
 },
 async grade(v,f){
   const g=grade({...v,id:f.itemKey,omit:!!v.omit})
   const duplicate=db.grades.find(a=>gradeKey(a)===gradeKey(g)&&a.id!==g.id)
   if(duplicate&&!await ask('有同名课程','同一学期已记录此课程，请确认是否要保留两次修读。','仍然保存'))return
   await commit({grades:[g,...db.grades.filter(a=>a.id!==g.id)]})
   rt.gradeTerm='全部学期';close();render();toast('成绩已保存')
 },
 async creditGoal(v){await updateProfile({goal:Number(v.goal)});close();render()},
 whatIf(v){
  const required=targetGrade(db.grades,Number(v.target),Number(v.remaining))
  $('#estimate').innerHTML=hint(required>4.3?'所需平均绩点为 '+required.toFixed(3)+'，超过 4.3。请核对目标或剩余学分。':required<=0?'按这些学分计算，现有积分已足以达到目标。':'后续课程需平均达到 '+(Math.ceil((required-1e-9)*1000)/1000).toFixed(3)+'。','Calculator',required>4.3?'warn':'')
 },
},{},{
 gradeTerm:term=>{rt.gradeTerm=term;gradePage(true)}
})
