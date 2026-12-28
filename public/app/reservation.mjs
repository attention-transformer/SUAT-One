import {validDate,validTime,pad,today,offset} from './domain.mjs'
// Windows 中文 OCR 在汉字间加空格，常把时间范围和年月日间的短线读成“一”。
// 只修复数字之间的分隔符，未能明确识别的日期、冲突场次和已取消订单仍会拒绝。
export function fromScreenshot(text,anchor=today()){
 const compact=String(text||'').normalize('NFKC')
  .replace(/[ \t]+/g,' ')
  .replace(/(?<=[\p{Script=Han}]) +(?=[\p{Script=Han}])/gu,'')
  .replace(/(?<=\d) *[一ー–—‐−~] *(?=\d)/g,'-')
  .replace(/(?<=\d) *([:./-]) *(?=\d)/g,'$1')
  .replace(/(?<=\d) *[﹕∶] *(?=\d)/g,':')
  .replace(/(?<=\d) +(?=\d)/g,'')
  .replace(/^ *(场馆|场地|地点|房间|讨论间|场地名称|场馆名称|房间名称) *[\r\n]+ *(?!订单|预约人|学号|入场码|核销|密码|姓名)/gm,'$1: ')
 const slot=reservationSlot(compact,anchor)
 if(slot.location&&(!/场|号|室|馆|楼|球|研讨|机房|校区|自习|舱/.test(slot.location)||/(?:\d[\s\-]*){5}/.test(slot.location)||sensitive.test(slot.location.replace(/\s+/g,''))))slot.location=''
 return slot
}

// Only extract an unambiguous slot. Never retain the confirmation text or arbitrary fields.
const sensitive=/(?:签到码|核销|入场码|口令|取件码|校验码|入馆码|门禁|开门码|动态码|安全码|学工号|联系|持有人|取票码|验证码|密码|预约码|二维码|券码|凭证号|订单[号编]|预约[号编]|预订[号编]|流水号|交易号|账号|卡号|学号|证件|手机|姓名|电话|预约人|用户|联系方式|联系人|身份证|https?:\/\/|@)/i
const administrative=/下单|订单创建|创建日期|日期截止|申请日期|登记日期|生成时间|提交|支付|付款|创建|操作时间|申请时间|取消时间|截止|有效期|签到时间|签到时段|入场时间|离场时间|核销|退款|打印/
const unusable=/(?:未预约成功|已取消|取消成功|取消中|取消了预约|预约已?失败|预约未成功|预约未通过|已失效|已过期|已撤销|已退订|已退款|退款中|未支付|待支付|待付款|待确认|待审核|审核中|审核未通过|预约已?关闭|已驳回|候补中|排队中|预约中|已结束|预约状态\s*:?\s*取消|状态\s*:?\s*失败)/
const placeLine=/^(场馆名称|场地名称|场地编号|场馆|场地|运动场地|预约地点|地点|房间名称|研讨间|讨论间|房间号|会议室|房间|区域|场地号)\s*[: ]\s*(.+)$/u
const dateRegex=/(?:^|[^\d])((?:19|20|21)\d{2})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})(?:日|号)?(?!\d)/gu
const timeRegex=/(?:^|[^\d])(\d{1,2})\s*:\s*(\d\d)(?::00)?\s*[-~～–—−至到]\s*(\d{1,2})\s*:\s*(\d\d)(?::00)?(?![\d:])/gu
function venueValue(line){
 const m=placeLine.exec(line)
 if(!m)return ''
 const value=m[2].trim().replace(/\s+/g,' ')
 if(sensitive.test(value)||/\d{5}|时间|日期|校验|凭证|号码|金额|成功|已预约|时段|状态/.test(value))return ''
 if(!/^[\p{Script=Han}0-9A-Za-z #\-/()室·]{1,45}$/u.test(value))return ''
 if(/^\d+$/.test(value)){
   if(/场地/.test(m[1]))return value+' 号场'
   if(/房间|讨论间|会议室|研讨间/.test(m[1]))return value+' 室'
   return ''
 }
 return /场|室|楼|馆|号|校区|球|开阳|泳|研讨|讨论|运动|静音舱|自习|教学|座位|^[A-Z]?\d{1,4}[-A-Z]?$/u.test(value)?value:''
}
export function reservationSlot(raw,anchor=today()){
 const text=String(raw||'').normalize('NFKC').trim()
 if(!text||text.length>4000)throw Error('请只粘贴一条预约的日期、时段和场地，限 4000 字。')
 if(unusable.test(text.replace(/\s/g,'')))throw Error('这条记录可能已失效或还未确认，请先在原预约系统核对状态。')
 const parts=text.replace(/(使用日期|使用时间|使用时段|预约日期|预约时段|场次日期|场次时间|运动日期|运动时间|预约时间|下单日期|创建日期|提交日期|申请日期|支付日期|登记日期|截止日期|日期|预约场馆|场馆名称|场地名称|场地编号|场馆|场地|地点|房间号|房间名称|讨论间|会议室|下单时间|订单号|预约编号|支付时间|创建时间|姓名|预约人|手机号|入场码|核销码|取消截止时间)\s*:/gu,'\n$1:')
   .replace(/预约场馆:/g,'场馆:').split(/[\r\n;。]+/).map(s=>s.trim()).filter(Boolean)
 const dates=new Set(),slots=new Set(),areas=[]
 let inferred=false
 for(const line of parts){
  if(sensitive.test(line)||administrative.test(line))continue
  const area=venueValue(line)
  if(area){if(!areas.includes(area))areas.push(area);continue}
  const full=[...line.matchAll(dateRegex)]
  for(const [,y,m,d] of full)dates.add(y+'-'+pad(m)+'-'+pad(d))
  if(!full.length){
    for(const [,m,d] of line.matchAll(/(?:^|[^\d年])(\d{1,2})月(\d{1,2})日/gu)){
     const choices=[-1,0,1].map(i=>(Number(anchor.slice(0,4))+i)+'-'+pad(m)+'-'+pad(d))
       .filter(a=>validDate(a)&&Math.abs(offset(a,anchor))<=45)
     if(choices.length!==1)throw Error('这条日期缺少年份，请补为完整年月日后再试。')
     inferred=true;dates.add(choices[0])
    }
  }
  for(const [,a,b,c,d] of line.matchAll(timeRegex)){
   const start=pad(a)+':'+b,end=pad(c)+':'+d
   if(!validTime(start)||!validTime(end)||start>=end||/上午|下午|晚上|凌晨/.test(line))throw Error('请核对使用时段，填写当天的 24 小时制起止时间。')
   slots.add(start+'-'+end)
  }
 }
 if(dates.size>1||slots.size>1)throw Error('识别到多个日期或时段，请一次只粘贴一个场次。')
 if(!dates.size||!validDate([...dates][0])||!slots.size)throw Error('请保留使用日期与起止时段，例如 2026-12-28 19:00–20:00。也可返回手填。')
 const [start,end]=[...slots][0].split('-')
 return {date:[...dates][0],start,end,location:areas.length<=2?areas.join(' '):'',inferred}
}
