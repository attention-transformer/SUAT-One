import {cst,validDate,validTime,dayIndex} from './domain.mjs'
const cents=value=>{
 const s=String(value??'').trim()||'0'
 if(!/^\d{1,7}(?:\.\d{1,2})?$/.test(s))throw Error('请填写非负账单金额，最多保留两位小数。')
 const [yuan,fraction='']=s.split('.')
 return Number(yuan)*100+Number(fraction.padEnd(2,'0'))
}
export function splitUtilities({water,electricity,other,count,position}){
 const people=Number(count),index=Number(position)
 if(!Number.isInteger(people)||people<1||people>16||!Number.isInteger(index)||index<1||index>people)throw Error('请核对分摊人数和自己的序号。')
 const amount=cents(water)+cents(electricity)+cents(other)
 if(!amount||amount>1000000000)throw Error('请至少填写一项有效费用，合计不超过一千万元。')
 const each=Math.floor(amount/people),extra=amount%people
 const shares=Array.from({length:people},(_,i)=>each+(i<extra?1:0))
 return {shares,amount,extra,index,mine:shares[index-1]}
}
export function laundry({minutes,appliance,location},now=Date.now()){
 const length=Number(minutes)
 if(!Number.isInteger(length)||length<1||length>360)throw Error('请填写 1 至 360 分钟的剩余时间。')
 if(!['洗衣','烘干','洗鞋'].includes(appliance))throw Error('请选择设备用途。')
 const due=cst(Math.ceil((now+length*60000)/60000)*60000)
 return {kind:'生活',title:appliance+'结束 · 取衣物',date:due.slice(0,10),start:due.slice(11,16),lead:0,location:String(location||'').trim().slice(0,90),
  source:'校园生活',note:'按设置提醒时填写的剩余时间计算，实际完成时间以设备为准。'}
}
// Reference periods transcribed from cited public guides; never infer open,
// vacant, bookable or access rights from these times.
const lunch=[['11:00','13:00','午餐'],['17:00','19:00','晚餐']]
const allMeals=[['07:00','09:00','早餐'],...lunch]
const rules=[
 ['mainlib','l85','图书馆常规时段',[['08:30','22:30','阅览']],7],
 ['xili','l85','节假日闭馆，请核对当日公告',[['09:00','21:00','阅览']],7],
 ['yg-水贝书屋','yuanGuide','书院门禁与假期安排另核',[['00:00','24:00','自习']],7],
 ['eat-dining','ygFood','早餐结束时间与学生手册不同',allMeals,7],
 ['eat-court17','ygFood','早餐结束时间与学生手册不同',allMeals,7],
 ['eat-court18','ygFood','仅核对到午餐和晚餐',lunch,7],
 ['dawn-书院餐厅','ygFood','仅核对到午餐和晚餐',lunch,7],
 ['eat-merak','ygFood','周一至周六',[['09:00','18:00','咖啡']],6],
 ['shop','ygFood','假期以现场为准',[['07:30','22:30','便利店']],7],
 ['parcel-菜鸟驿站','book22','具体网点按取件通知核对',[['09:30','18:00','取件']],7]
]
export function regularHours(date,time,places){
 if(!validDate(date)||!validTime(time))throw Error('请选择有效的日期和时间。')
 return rules.flatMap(([id,source,caveat,windows,days])=>{
  const p=places[id]
  if(!p||p.availability||p.evidence==='model')return []
  const today=dayIndex(date)<days?windows:[]
  const hit=today.find(([start,end])=>start<=time&&end>time)
  const next=today.find(([start])=>start>time)
  const label=hit?hit[2]+'　'+hit[0]+'–'+hit[1]:next?'下一时段 '+next[0]+'–'+next[1]:'该日其余时段未列明'
  return [{p,source,caveat,hit:!!hit,label}]
 })
}
