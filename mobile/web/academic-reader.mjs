// This is compiled into a separate, local-only asset. It is executed only on
// demand inside a visible, validated JW page. There is no app message channel.
import {mergeTables,visibleTables,keepHeader,roomBundle} from '../../server/academic-tables.cjs'
import {readCoursePage,courseGrid} from '../../server/term-grid.cjs'
function screen(){
 if(location.origin!=='https://jw.suat-sz.edu.cn'||document.querySelector('input[type=password]'))return ''
 const label=/^\/student\/for-std\/(course-table|exam-arrange|grade\/sheet|lesson-search|course-search|lesson-table)(?:\/|$)/.exec(location.pathname)?.[1]
 return !label?'':label==='course-table'?'courses':label==='exam-arrange'?'exams':label==='grade/sheet'?'grades':'rooms'
}
export async function read(){
 const mode=screen()
 if(!mode)return {issue:'login'}
 const url=location.href
 const valid=()=>screen()===mode&&location.href===url
 if(mode==='courses'){
  const result=await readCoursePage().catch(()=>({issue:'unavailable'}))
  if(!valid())return {issue:'change'}
  if(['change','empty','size','login'].includes(result?.issue))return {issue:result.issue}
  if(result?.semester){
   const grid=courseGrid(result,result.semester)
   if(grid?.rows?.length>1)return {mode,via:'所选学期课表',rows:grid.rows,warnings:grid.warnings||[]}
   if(grid?.warnings?.length)return {issue:'calendar'}
  }
 }
 const visible=visibleTables(keepHeader.source)
 const table=mergeTables(visible.tables,mode)
 if(!valid())return {issue:'change'}
 if(!table)return {issue:mode==='courses'?'semester':'table'}
 if(mode==='rooms'){
  const terms=visible.roomTerms||[]
  const record=roomBundle([{rows:table.rows,term:terms[0]||visible.term,mixed:terms.length>1}])
  if(record.issue)return {issue:'rooms'}
  return {mode,via:'当前可见表格',rows:record.rows,term:record.term,files:1}
 }
 return {mode,via:'当前可见表格',rows:table.rows}
}

