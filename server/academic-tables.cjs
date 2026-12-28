'use strict'
// Safe columns only. Shared by visible academic pages on desktop and phone.
const {calendar}=require('./term-grid.cjs')
const plain=(s,max=140)=>typeof s==='number'?String(s):typeof s==='string'?s.normalize('NFKC').replace(/\s+/g,' ').trim().slice(0,max):''
const heads={
 courses:['课程名称','日期','开始时间','结束时间','节次','地点','教师','教学班','学期'],
 exams:['考试科目','考试日期','开始时间','结束时间','考场','座位号','学期'],
 grades:['课程名称','学分','等级','绩点','总评成绩','平时成绩','期中成绩','期末成绩','学期','课程类别'],
 rooms:['授课校区','日期时间地点人员']
}
const keepHeader=/^(?:课程名称|课程名|课程|课名|名称|考试科目|科目|课程代码|课程编号|课程号|学分|最终成绩|修读性质|考试性质|状态|考试状态|时间地点|考试时间地点|考试时间及地点|考试开始时间|考试结束时间|学年学期|学期|课程类别|课程性质|计分方式|考核方式|等级成绩|等级|成绩等级|成绩|总评成绩|总评|绩点|课程绩点|平时成绩|期中成绩|期末成绩|过程成绩|考试时间|考试日期|考试地点|考场|考场名称|考试教室|座位号|座位|座号|考试座位号|开始时间|结束时间|上课日期|日期|上课时间|节次|教室|地点|任课教师|教师|授课校区|日期时间地点人员|教学班代码|教学班名称)$/
function cleanTable(table,expected){
 if(!Array.isArray(table))return null
 for(let i=0;i<Math.min(table.length,6);i++){
   if(!Array.isArray(table[i]))continue
   const h=table[i].map(x=>plain(x,45).replace(/\s+/g,'').replace(/[＊*]/g,'').replace(/^课程名\(.*?\)$/,'课程名称'))
   const has=re=>h.some(x=>re.test(x))
   const mode=has(/^日期时间地点人员$/)?'rooms':has(/^(考试时间|时间地点|考试时间地点|考试时间及地点|考试日期|考试座位号|考场|考场名称)$/)?'exams':has(/^学分$/)&&has(/成绩|绩点|等级/)?'grades':has(/日期/)&&has(/节次|时间/)?'courses':''
   if(!mode||expected&&mode!==expected)continue
   const cols=h.map((t,j)=>keepHeader.test(t)&&(mode!=='rooms'||heads.rooms.includes(t))?j:-1).filter(j=>j>=0)
   if(mode!=='rooms'&&!has(/^(课程名称|课程名|课程|课名|名称|考试科目|科目)$/))continue
   const clean=table.slice(i+1,i+12501).map(row=>cols.map(j=>plain(row[j],mode==='rooms'?6000:220))).filter(r=>r.some(Boolean))
   if(clean.length)return {mode,rows:[cols.map(j=>h[j]),...clean]}
 }
 return null
}
function mergeTables(tables,mode){
 const valid=tables.map(t=>cleanTable(t,mode)).filter(Boolean)
 if(!valid.length)return null
 if(valid.length===1)return valid[0]
 const columns=[...new Set(valid.flatMap(t=>t.rows[0]))]
 const rows=[columns],seen=new Set()
 for(const table of valid){
  const order=columns.map(c=>table.rows[0].indexOf(c))
  for(const r of table.rows.slice(1)){
   const entry=order.map(j=>j<0?'':r[j]||'')
   const k=JSON.stringify(entry)
   if(seen.has(k))continue
   seen.add(k);rows.push(entry)
   if(rows.length>12501)throw Error('too many rows')
  }
 }
 return {mode,rows}
}
// Only combine tabs explicitly displaying the same semester. If selectors are
// missing, leave a single page for manual verification. Never infer a semester
// from a different window or copy the selected student's identity.
const termKey=x=>plain(x,70).replace(/\s+/g,'').replace(/[～~—–]/g,'-')
function roomBundle(pages,semesters=[]){
 if(!pages.length)return null
 if(pages.length>12)return {issue:'打开的全校开课页过多，请保留不超过 12 页后重试。'}
 const terms=new Set(pages.map(item=>termKey(item.term)))
 const term=termKey(pages[0]?.term)
 if(terms.size>1||!term&&pages.length>1||pages.some(p=>p.mixed))return {issue:'全校开课页的学期不一致或无法确认。请只保留同一学期，再读取。'}
 const names=heads.rooms,rows=[names],seen=new Set()
 let size=0
 for(const page of pages){
  const cols=names.map(name=>page.rows[0].indexOf(name))
  if(cols[1]<0)return {issue:'全校开课表缺少日期时间地点人员列。'}
  for(const raw of page.rows.slice(1)){
   const row=cols.map((i,j)=>i<0?'':plain(raw[i],j===0?45:6000))
   if(!row[1])continue
   const key=JSON.stringify(row)
   if(seen.has(key))continue
   seen.add(key);rows.push(row);size+=key.length
   if(rows.length>12501||size>8*1024*1024)return {issue:'开课行数或内容过多，请按校区筛选或改用本机文件。'}
  }
 }
 if(rows.length<2)return {issue:'当前页面未找到带排课的行。'}
 const matching=semesters.filter(s=>term&&termKey(s?.nameZh)===term)
 let dates=null
 if(matching.length===1&&matching[0].dateWeekComparisons?.length){
  const get=calendar(matching[0])
  const exact={}
  for(let i=0;i<53*7;i++){
   const detail=get(Math.floor(i/7)+1,i%7+1)
   if(detail.exact)exact[i]=detail.date
  }
  if(Object.keys(exact).length)dates=exact
  else return {issue:'学期日期对照存在冲突，未将周次换算为日期。'}
 }
 return {rows,term,dates,files:pages.length}
}
const visibleTables=pattern=>{
  const keep=new RegExp(pattern)
  const clean=x=>(x||'').normalize('NFKC').replace(/\s+/g,' ').trim()
  const visible=o=>!!o.getClientRects().length&&getComputedStyle(o).visibility!=='hidden'&&!o.closest('[hidden],[aria-hidden=true]')
  const termName=text=>{
    const sample=clean(text)
    const numeric=sample.match(/20\d{2}\s*[-~—]\s*20\d{2}\s*[-~—]\s*[123](?!\d)/)
    if(numeric)return numeric[0].replace(/\s+/g,'')
    return sample.match(/20\d\d(?:\s*[-~—]\s*20\d\d)?(?:年|学年|年度)?\s*(?:第?[一二三123]学期|[春秋冬夏](?:季)?(?:学期)?)/)?.[0]||''
  }
  const term=Array.from(document.querySelectorAll('#allSemesters option:checked,select option:checked,.select2-selection__rendered,.semester-name')).map(el=>termName(el.innerText||el.textContent)).find(Boolean)||''
  const headings=Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,legend,.semester-title')).filter(visible)
  const tables=[],roomTerms=new Set()
  const target=Array.from(document.querySelectorAll('table')).filter(visible).slice(0,36)
  for(const t of target){
    const rows=Array.from(t.rows).filter(visible).slice(0,12506)
    const head=c=>clean(c.textContent).replace(/[\s、,/*＊]/g,'')
    const which=rows.slice(0,6).findIndex(r=>Array.from(r.cells).some(c=>/^(课程名称|课程名|课名|考试科目|日期时间地点人员|科目|课程)$/.test(head(c))))
    if(which<0)continue
    const headers=Array.from(rows[which].cells)
    const cols=headers.map((c,i)=>visible(c)&&keep.test(head(c))?i:-1).filter(i=>i>=0)
    if(!cols.length)continue
    const caption=termName(t.caption?.innerText)||headings.filter(h=>!!(h.compareDocumentPosition(t)&Node.DOCUMENT_POSITION_FOLLOWING)).map(h=>termName(h.innerText)).filter(Boolean).at(-1)||term
    const names=cols.map(i=>head(headers[i])==='学年学期'?'学期':head(headers[i]))
    const combined=names.indexOf('学期')<0&&caption&&!names.includes('日期时间地点人员')
    const semAt=names.indexOf('学期')
    const collected=[combined?[...names,'学期']:names]
    for(const r of rows.slice(which+1)){
      if(r.cells.length!==headers.length||Array.from(r.cells).every(c=>c.tagName==='TH'))continue
      const entry=cols.map(i=>visible(r.cells[i])?clean(r.cells[i].innerText.replace(/\r?\n/g,';')).slice(0,6000):'')
      if(entry.every(v=>!v)||entry.every((v,i)=>!v||v===names[i]))continue
      if(combined)entry.push(caption)
      if(semAt>=0&&!entry[semAt]&&caption)entry[semAt]=caption
      collected.push(entry)
    }
    if(collected.length>1){
      tables.push(collected)
      if(names.includes('日期时间地点人员')){
        const terms=semAt>=0?[...new Set(collected.slice(1).map(row=>termName(row[semAt])))].filter(Boolean):[]
        if(terms.length)for(const v of terms)roomTerms.add(v)
        else roomTerms.add(caption||term||'')
      }
    }
  }
  return {term:term.slice(0,60),roomTerms:[...roomTerms],tables}
}
module.exports={heads,plain,visibleTables,keepHeader,cleanTable,mergeTables,roomBundle}
