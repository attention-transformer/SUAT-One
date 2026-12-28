import {cleanEvent,validDate,validTime,plus,offset,today,eventStart,overlapping} from './domain.mjs'

// 放号时间由用户在预约系统核实后填写。不预置未经证实的校内规则。
export function releasePlan(v,name='运动场馆',events=[],now=Date.now()){
 const days=Number(v.days),lead=Number(v.lead),count=Number(v.count)
 if(!validDate(v.useDay)||!validTime(v.openAt)||!String(v.days??'').trim()||!Number.isInteger(days)||days<0||days>30)throw Error('请核对使用日期、提前天数和放号时间。')
 if(![0,5,10,15,30,60].includes(lead)||!Number.isInteger(count)||count<1||count>16)throw Error('请核对提醒和重复次数。')
 if(!!v.useFrom!==!!v.useUntil||v.useFrom&&(!validTime(v.useFrom)||!validTime(v.useUntil)||v.useFrom>=v.useUntil))throw Error('如需检查冲突，请填写同一天的开始和结束时间。')
 if(!days&&v.useFrom&&v.openAt>=v.useFrom)throw Error('放号时间需要早于计划使用时间。')
 const title='去体适能预约'+name
 const plan=[]
 for(let i=0;i<count;i++){
  const date=plus(v.useDay,i*7)
  const target=v.useFrom?cleanEvent({title:'计划使用 '+name,date,kind:'预约',start:v.useFrom,end:v.useUntil}):null
  const note='计划使用 '+date+(v.useFrom?' '+v.useFrom+'–'+v.useUntil:'')+'。\n按自行核对的规则，提前 '+days+' 天 '+v.openAt+' 到体适能查看。请在 App 内完成预约。'
  const reminder=cleanEvent({title,date:plus(date,-days),kind:'待办',start:v.openAt,lead,source:'体适能预约提醒',note})
  const trigger=eventStart(reminder)-lead*60000
  if(trigger<=now)throw Error('最早的提醒时间已经过去，请选择未来的场次或减少提前时间。')
  plan.push({reminder,date,trigger,conflicts:target?overlapping(target,events):[]})
 }
 return plan
}
export function bookingLimit(id,slot,day=today()){
 if(!['rooms','xilirooms'].includes(id))return ''
 const start=Number(slot.start.slice(0,2))*60+Number(slot.start.slice(3))
 const end=Number(slot.end.slice(0,2))*60+Number(slot.end.slice(3))
 const warnings=[]
 if(id==='rooms'&&end-start>120)warnings.push('主图单次预约通常不超过 2 小时')
 if(id==='xilirooms'&&end-start!==60)warnings.push('西丽通常按 1 小时一个时段预约')
 if(offset(slot.date,day)>(id==='rooms'?1:2))warnings.push(id==='rooms'?'主图通常提前 1 天开放预约':'西丽通常提前 2 天开放预约')
 return warnings.join('。')
}
