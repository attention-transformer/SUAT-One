import {cst,validDate,validTime,plus,fullDate} from './domain.mjs'

// In notices a local "09:30-11:00" is a range. In an ISO timestamp
// "T09:30-05:00" the suffix is a UTC offset, so leave that form alone.
function localRanges(text){
 return String(text||'').normalize('NFKC')
  .replace(/(?<![\dTt])([01]?\d|2[0-3]):([0-5]\d)\s*[-–—至到~]\s*([01]?\d|2[0-3]):([0-5]\d)(?!\d)/g,(_,h,m,h2,m2)=>h+':'+m+'–'+h2+':'+m2)
}
export function analyzeNotice(row={}){
 const normalized={date:row.date,subject:localRanges(row.subject),body:localRanges(row.body)}
 return globalThis.CampusNotices.analyze(normalized)
}
export function wallTime(m){
 if(!m?.iso||!Number.isFinite(Date.parse(m.iso)))return null
 const text=m.dateOnly?m.iso:cst(Date.parse(m.iso))
 const date=text.slice(0,10),start=m.dateOnly?'':text.slice(11,16)
 let end=''
 if(start&&m.iso.endsWith('+08:00')){
   const ranges=[...String(m.evidence||'').matchAll(/(?<!\d)([01]?\d|2[0-3]):([0-5]\d)–([01]?\d|2[0-3]):([0-5]\d)/g)]
   if(ranges.length===1){
    const [,a,b,c,d]=ranges[0],until=c.padStart(2,'0')+':'+d
    if(start===a.padStart(2,'0')+':'+b&&validTime(until)&&until>start)end=until
   }
 }
 return validDate(date)?{date,start,end}:null
}
export const noticeFields={event:'活动时间',registrationStart:'开始报名',deadline:'截止时间'}
export function parseText(text,sent,subject=''){
 if(!validDate(sent)||!text?.trim())throw new Error('请核对通知内容和发布日期。')
 const body=text.trim().slice(0,24000).normalize('NFKC')
   .replace(/(^|[\n。;])\s*(?:时间|日期)\s*:/gu,'$1活动时间:')
   .replace(/(?:今天|明天|后天)(?=\s*(?:[上午下晚]|凌晨|中午|\d{1,2}[:点时]))/gu,t=>plus(sent,{今天:0,明天:1,后天:2}[t])+' ')
 const analysis=analyzeNotice({date:sent+'T12:00:00+08:00',body,subject})
 const drafts=[]
 if(analysis.status!=='cancelled'){
  for(const key of Object.keys(noticeFields)){
   if(key!=='event'&&['closed','full'].includes(analysis.status))continue
   const moment=wallTime(analysis[key]);if(!moment)continue
   const isEvent=key==='event'
   drafts.push({key,label:noticeFields[key],day:fullDate(moment.date),date:moment.date,start:moment.start,end:isEvent?moment.end:'',
     kind:isEvent?(/考试/.test(subject)?'考试':/讲座/.test(subject+body)?'讲座':'活动'):'待办',location:isEvent?analysis.location:''})
  }
 }
 return {status:analysis.status,location:analysis.location,drafts}
}
