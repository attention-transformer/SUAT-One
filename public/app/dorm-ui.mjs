import {rt} from './state.mjs'
import {placeById} from './data.mjs'
import {today,timeNow,plus,validTime,validDate} from './domain.mjs'
import {openEvent} from './agenda.mjs'
import {$,btn,form,field,hint,input,note,row,section,select,status,register,dialog,reference} from './ui.mjs'
import {facilityNotices} from './place-find.mjs'
import {splitUtilities,laundry,regularHours} from './dorm-tools.mjs'
const price=x=>(x/100).toFixed(2)
const numbers=Array.from({length:16},(_,i)=>String(i+1))
function chooseHours(scope=''){
 const filters=[['','所有类别'],['自习','阅读与自习'],['餐饮','食堂与咖啡'],['生活','生活服务']]
 const body=field('日期',input('date',today(),'date','required'))+field('时间',input('at',timeNow(),'time','required'))+
 field('想找什么',select('category',filters,scope),'full')
 const d=dialog('按时间查设施',form('chooseHours',body,'查看参考时段')+
  note('按北京时间与资料中的常规时段比较。饭堂档口、假期、临时闭馆和门禁请再核对。场馆余量仍需到预约系统查看。')+
  '<div data-hours aria-live="polite"></div>','wide')
 const f=$('form',d)
 f.addEventListener('change',()=>{if(f.checkValidity())showHours(Object.fromEntries(new FormData(f)),f)})
 showHours(Object.fromEntries(new FormData(f)),f)
}
function showHours(v,f){
 const result=regularHours(v.date,v.at,placeById).filter(r=>!v.category||r.p.category===v.category)
 const matches=result.filter(x=>x.hit),other=result.filter(x=>!x.hit)
 const draw=({p,label,caveat})=>{
  const notices=facilityNotices(p,rt.feed)
  return row(p.name,label+' · '+p.area+'。'+caveat,'facility',p.id,'',notices.length?status('有调整通知','gold'):'')
 }
 $('[data-hours]',f.parentElement).innerHTML=section('常规时段包含 '+v.at,status(matches.length+' 处'))+
  (matches.length?matches.map(draw).join(''):note('没有时段匹配。请从设施目录查看其他服务的使用条件。'))+
  (other.length?`<details><summary>其余有时段资料的设施（${other.length}）</summary>${other.map(draw).join('')}</details>`:'')+
  note('时间表只作出行参考，不代表当天已开放。点开设施可查来源和近期通知。','fine')
}
function laundryTime(place){
 const p=placeById[place]
 const body=field('设备用途',select('appliance',['洗衣','烘干','洗鞋']))+
 field('剩余分钟',input('minutes','','number','required min="1" max="360" step="1" inputmode="numeric" autofocus placeholder="如 35"'))+
 field('洗衣房或机器编号',input('location',p?p.name:'','text','maxlength="90" placeholder="如 3 号机"'),'full')
 dialog('设置取衣提醒',form('laundry',body,'核对取衣时间')+note('按现在的时间加上剩余分钟，向上取整到下一分钟。保存日程后才会提醒。')+
  (p?.id==='yg-laundry'?reference('ygLaundry','link','查看袁庚洗衣房规定'):''),'editor')
}
function utilities(){
 const amount=(name,label)=>field(label,input(name,'','number','step="0.01" min="0" max="9999999.99" inputmode="decimal" placeholder="0.00"'))
 const body=amount('water','水费（元）')+amount('electricity','电费（元）')+amount('other','其他费用（元）')+
 field('分摊人数',select('count',numbers,'4'))+field('我的序号',select('position',numbers.slice(0,4),'1'),'full','按同一顺序编号，不能均分的几分钱从 1 号开始依次多分 1 分。')
 const el=dialog('宿舍账单分摊',note('按学校账单填写整间宿舍的合计费用。仅在本机计算，不代缴。')+form('splitUtilities',body,'计算分摊')+
  '<div data-split-result aria-live="polite"></div>'+`<div class="mini-actions">${btn('复制小程序名称','copy','深圳理工大学服务平台','Copy','link')}${reference('dormRules','link','宿舍规定')}</div>`)
 const frm=$('form',el)
 frm.addEventListener('input',()=>{$('[data-split-result]',el).replaceChildren()})
 frm.elements.count.onchange=()=>{
  const select=frm.elements.position,prev=select.value
  select.replaceChildren(...numbers.slice(0,Number(frm.elements.count.value)).map(s=>new Option(s,s)))
  select.value=String(Math.min(+prev,select.options.length))
 }
}
function showSplit(v,f){
 const {amount,mine,shares,index}=splitUtilities(v)
 const breakdown=shares.map((n,i)=>(i+1)+' 号 '+price(n)+' 元').join('，')
 const text=`宿舍合计 ${price(amount)} 元，按 ${shares.length} 人分摊。${breakdown}。`
 const el=$('[data-split-result]',f.parentElement)
 el.innerHTML=section('我分到 ¥'+price(mine),status('第 '+index+' 位'))+note(text)+
  `<div class="mini-actions">${mine?btn('记入我的账本','utilityShare',String(mine),'Wallet','btn primary'):''}${btn('复制分摊明细','copy',text,'Copy')}${btn('缴费提醒','charge','','Clock','link')}</div>`
 el.scrollIntoView({block:'nearest'})
}
const repairKinds=['宿舍设施','水电','网络','门禁','洗衣设备','其他']
function repairTicket(){
 const body=field('问题类型',select('category',repairKinds,repairKinds[0]))+field('进度',select('stage',['待报修','已提交','等待上门'],'待报修'))+
  field('地点或设备',input('location','','text','maxlength="80" placeholder="如 楼层公共洗衣房"'),'full')+
  field('问题简述',input('summary','','text','required maxlength="100" placeholder="如 烘干机无法启动"'),'full','请勿填写密码、门禁码或他人的联系方式。')+
  field('工单尾号（选填）',input('repairCode','','text','maxlength="6" pattern="[A-Za-z0-9]{1,6}"'),'full')+
  field('跟进日期',input('date',plus(today()),'date','required min="'+today()+'"'))+field('提醒时间',input('time','10:00','time','required'))
 dialog('报修跟进',hint('设备损坏请先按校方指引及时报修。这里仅记录进度，不会向学校提交工单。','Wrench')+form('dormRepair',body,'核对跟进日程')+
  `<div class="mini-actions">${btn('报修指引','service','fix','Info','link')}${reference('dormRules','link','宿舍规定')}</div>`+
  note('可在日程中修改进度或标记完成。已开启设备同步时，这条日程和备注也会同步。','fine'),'editor')
}
register({laundryTime,utilities,chooseHours,repairTicket},{
 chooseHours:showHours,
 splitUtilities:showSplit,
 laundry:v=>openEvent(laundry(v)),
 dormRepair:v=>{
  if(!repairKinds.includes(v.category)||!validDate(v.date)||!validTime(v.time)||v.date<today()||v.date===today()&&v.time<=timeNow())throw Error('请选未来的跟进时间。')
  const note=[v.stage,v.summary.trim(),v.repairCode?'工单尾号 '+v.repairCode:''].filter(Boolean).join('\n')
  openEvent({title: '跟进报修 · '+v.category,date:v.date,start:v.time,kind:'待办',lead:0,location:v.location,source:'校园生活',note})
 }
})
