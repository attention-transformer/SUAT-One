import {today,validDate,dayIndex,weekStart,offset} from './domain.mjs'

// A timetable ends on its final class date. That says nothing about exams,
// vacations or the start of the following semester.
export function termRange({weekOne,lastDate},date=today()){
 const valid=validDate(weekOne)&&!dayIndex(weekOne)&&validDate(lastDate)&&offset(lastDate,weekOne)>=0&&offset(lastDate,weekOne)<=366
 if(!valid)return {phase:'unknown',week:0,detail:'请核对第一周周一和排课截止日。'}
 const phase=date<weekOne?'before':date>lastDate?'after':'active'
 const source=globalThis.CampusSchedule?.classroomClockSource
 const original=source?.weekOne===weekOne&&source?.lastDate===lastDate
 const detail=(original?source.term+' · '+source.campus+'教务记录':'本机排课范围')+'，'+weekOne+' 至 '+lastDate+'。'
 return {phase,week:phase==='active'?1+Math.floor(offset(weekStart(date),weekOne)/7):0,detail}
}
export function termAdvice(profile){
 const {phase,detail}=termRange(profile)
 return detail+(phase==='after'?'该排课范围已结束。导入新学期前请核对校历。':phase==='before'?'该排课范围尚未开始。':'')
}
