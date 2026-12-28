import {rt} from './state.mjs'
import {cleanTable} from '../../server/academic-tables.cjs'
import {emit,toast} from './ui.mjs'

// A phone preview never enters IndexedDB, exports, widgets or sync. The saved
// rows only enter the usual academic import workflow after explicit review.
let data=null,timer=0,serial=0
const expired='教务预览已失效，请返回原站重新读取。'
const changed=()=>window.dispatchEvent(new Event('suat-links'))
export function clearSchool(){
 clearTimeout(timer)
 data=null
 if(rt.school?.phone){rt.school=null;changed()}
}
export function schoolRecord(mode,at){
 if(!window.SUAT_NATIVE||!data||data.at!==at||data.mode!==mode||Date.now()>=data.expires)throw Error(expired)
 return data
}
export function schoolResult(result){
 if(!window.SUAT_NATIVE)return
 clearSchool()
 try{
  const mode=result?.mode
  if(!['courses','exams','rooms','grades'].includes(mode))throw Error()
  if(!Array.isArray(result.rows)||result.rows.length>12501||!result.rows.every(row=>Array.isArray(row)&&row.length<=75&&row.every(x=>typeof x==='string'&&x.length<=6000)))throw Error()
  const generated=mode==='courses'&&result.via==='所选学期课表'&&result.rows[0]?.join('|')==='课程名称|日期|开始时间|结束时间|节次|地点|教师|教学班|学期|备注'
  const table=generated&&result.rows.every(row=>row.length===10)?{rows:result.rows}:cleanTable(result.rows,mode)
  if(!table?.rows||table.rows.length<2)throw Error()
  const at=Math.max(Date.now(),serial+1),expires=at+15*60*1000
  serial=at
  const via=mode==='courses'&&result.via==='所选学期课表'?'所选学期课表':'当前可见表格'
  const warnings=Array.isArray(result.warnings)?result.warnings.filter(x=>typeof x==='string').slice(0,60).map(x=>x.slice(0,220)):[]
  const term=typeof result.term==='string'?result.term.slice(0,70):''
  data={mode,at,expires,via,term,rows:table.rows,warnings,files:1}
  rt.school={phone:true,stage:'ready',expires,records:[{at,mode,via,count:table.rows.length-1,issues:warnings.length}]}
  timer=setTimeout(clearSchool,expires-Date.now()+100)
  changed()
  emit('academicPreview',mode)
 }catch{clearSchool();toast('没有读到可核对的教务表格。本机记录未更改。')}
}

