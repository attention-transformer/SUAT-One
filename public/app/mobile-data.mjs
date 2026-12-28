import {stats,eventSort,today,plus} from './domain.mjs'
export function mobileData(data,day=today()){
 const cutoff=plus(day,-370),end=plus(day,550)
 const events=data.events.filter(e=>(e.endDate||e.date)>=cutoff&&e.date<=end).sort(eventSort).map(e=>({
   id:e.id,title:e.title,kind:e.kind,date:e.date,endDate:e.endDate||e.date,start:e.start,end:e.end,location:e.location,teacher:e.teacher,
   seat:e.seat,done:e.done,lead:e.lead
 }))
 const grades=data.grades.map(({id,title,letter,credits,term,points,pass,omit})=>({id,title,letter,credits,term,points,pass,omit}))
 return {events,grades,stats:stats(grades),theme:data.profile.theme,termStart:data.profile.weekOne,termEnd:data.profile.lastDate}
}
