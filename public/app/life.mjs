import './dorm-ui.mjs'
import {rt,db,save} from './state.mjs'
import {places,placeById,services,refs,matches} from './data.mjs'
import {id,today,timeNow,plus,fullDate,shortDate,eventSort,eventEnd,relative,validDate,offset} from './domain.mjs'
import {$,$$,esc,icon,btn,ib,href,more,did,blank,dialog,topModal,close,ask,toast,copy,section,panel,note,hint,row,reference,external,refsList,register,render,go,status,picks,form,field,input,area,select,check,search,download,submit,eventRow,emit} from './ui.mjs'
import {openEvent} from './agenda.mjs'
import {csv} from './imports.mjs'
const kinds=['三餐','零食与饮品','水电','出行','学习','日用','运动','医疗','娱乐','补贴','其他']
const money=v=>'¥'+v.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})
const stats=rows=>rows.reduce((n,r)=>n+Math.round(r.amount*100),0)/100
const monthNow=()=>rt.ledgerMonth||today().slice(0,7)
const monthlyBills=()=>db.bills.filter(r=>r.date.startsWith(monthNow())).sort((a,b)=>b.date.localeCompare(a.date))
const billById=key=>db.bills.find(r=>r.id===key)
const ratingById=key=>db.ratings.find(r=>r.id===key)
const activeDay=()=>monthNow()===today().slice(0,7)?today():monthNow()+'-01'
const taskActions={repair:['跟进报修','报修进度','待办','按学校系统或宿管提供的工单号核对进度。'],pickup:['记取件','取快递','待办','以快递通知为准，无需在这里保存取件码。'],returnBook:['记还书','归还图书','还书','核对借阅系统中实际到期日。'],meal:['记用餐','用餐','生活',''],charge:['缴费提醒','核对本月水电费','待办','请在学校服务平台核对房间和账单。']}
export const timelineActions=Object.fromEntries(Object.entries(taskActions).map(([key,[label,title,kind,note]])=>[key,location=>{
 const dest=placeById[location]
 openEvent({title:dest?title+' · '+dest.name:title,kind,note,location:dest?.area||'',place:dest?.spot||'',source:'校园生活',date:today()})
}]))
function billEditor(key,share=0){
 const entry=billById(key)
 const b=entry||{date:share?today():activeDay(),type:kinds.includes(key)?key:kinds[0],amount:share?share/100:undefined,note:share?'宿舍账单分摊':''}
 const content=input('id',b.id||'','hidden')+
 field('收支',select('flow',['支出','收入'],b.income?'收入':'支出'))+
 field('金额（元）',input('amount',b.amount||'','number','min="0.01" max="10000000" inputmode="decimal" step="0.01" required autofocus placeholder="0.00"'))+
 field('类别',select('type',kinds,b.type))+
 field('日期',input('date',b.date,'date','min="1900-01-01" max="2199-12-31" required'))+
 field('备注',input('note',b.note||'','text','maxlength="220" placeholder="例如 八分饱堂午餐"'),'full')+
 note('仅记录个人收支，不会发起付款。','fine full')
 dialog(entry?'编辑账目':'记一笔',form('bill',content,'保存',entry?btn('删除','deleteBill',entry.id,'Trash2','text-danger'):''))
}
function ledgerPanel(){
 const list=monthlyBills(),spend=list.filter(r=>!r.income),cost=stats(spend),income=stats(list.filter(r=>r.income))
 const budget=db.profile.budget||0
 const chart=kinds.map(k=>[k,stats(spend.filter(b=>b.type===k))]).filter(([,sum])=>sum).sort((a,b)=>b[1]-a[1])
 const bal=budget-cost
 const totals=`<div class="ledger-summary"><div><span>本月支出</span><strong>${esc(money(cost))}</strong></div><div><span>本月收入</span><strong>${esc(money(income))}</strong></div></div>
 ${budget?`<div class="budget-meter"><div class="spread">${note(bal>=0?'可用预算 '+money(bal):'已超预算 '+money(-bal))}${btn('调整预算','budget','','Pencil','link')}</div>
 <progress max="${budget}" value="${Math.min(cost,budget)}" class="${bal<0?'over':''}" aria-label="本月已用预算"></progress></div>`:btn('设置每月预算','budget','','Plus','link')}`
 const grid=chart.length?`<details class="spend-breakdown"><summary>按类别查看支出</summary>${chart.map(([label,value])=>`<div class="expense-line"><span>${esc(label)}</span><progress aria-label="${esc(label+'支出占比')}" value="${value}" max="${cost}"></progress><strong>${esc(money(value))}</strong></div>`).join('')}</details>`:''
 const rows=list.length?list.slice(0,rt.page*20).map(b=>row(b.note||b.type,shortDate(b.date)+'　'+b.type,'ledger',b.id,b.income?'ArrowDown':'ArrowUpRight',`<span class="money ${b.income?'credit':''}">${b.income?'+':'−'}${money(b.amount)}</span>`)).join('')+
  (list.length>rt.page*20?btn('更多记录','expMore','','ChevronDown','link'):''):blank('本月暂无账目','可以记录餐费、交通和宿舍水电等个人开支。',btn('添加第一笔','ledger','','Plus'),'Wallet')
 return panel(section('生活账本',btn('记一笔','ledger','','Plus','btn primary')),`<div class="controls ledger-tools">${input('ledgerMonth',monthNow(),'month','aria-label="查看月份" min="1900-01" max="2199-12"')}${btn('本月','thisMonth','','','link')}${list.length?btn('导出本月','exportBills','','FileDown','link'):''}</div>`+totals+grid+rows)
}
export function myRatings(place,limit=6){
 const list=db.ratings.filter(r=>!place||place===r.place)
 return list.slice(0,limit).map(r=>row((place?'':(placeById[r.place]?.name||'原地点')+'　')+r.score+' / 5',r.date+(r.note?'　'+r.note:''),'reviewPlace',r.id,'Star')).join('')
}
function lifeAside(){
 const tasks=db.events.filter(e=>!e.done&&(['预约','还书','出行','生活'].includes(e.kind)||e.source==='校园生活')&&(eventEnd(e)>=Date.now()||e.kind==='待办'||e.kind==='还书')).sort(eventSort)
 return panel(section('生活提醒',more('全部日程','study/agenda')),
  (tasks.length?tasks.slice(0,6).map(e=>eventRow(e,true)).join(''):note('取件、还书、出行与场馆预约会汇集到这里。'))+
  `<div class="mini-actions">${Object.entries(taskActions).filter(([k])=>!['meal','repair'].includes(k)).map(([k,[label]])=>btn(label,k,'','Plus','keyword')).join('')}</div>`)+
 panel(section('宿舍生活'),row('水电费分摊','按账单金额均分，记入个人账本','utilities','','Zap')+
 row('洗衣与烘干','按设备剩余时间设取衣提醒','laundryTime','','Clock')+
 row('报修跟进','记录进度和下一次跟进','repairTicket','','Wrench'))+
 panel(section('我的到访记录',db.ratings.length>6?btn('查看全部','allRatings','','','link'):''),(myRatings()||note('到设施详情记下体验，只对本机可见。'))+`<div class="mini-actions">${href('找设施','campus/places','MapPin','link')}${btn('选餐厅','eat','','Utensils','link')}</div>`)
}
export function lifePage(){return `<div class="double">${ledgerPanel()}<aside class="stack">${lifeAside()}</aside></div>`}
function reviewEditor(key){
 const entry=ratingById(key)
 const place=placeById[entry?.place||key];if(!place||place.evidence==='model')return
 dialog('到访记录',section(place.name)+note('个人评分和备注只存本机，不代表公共评价。')+form('review',input('id',entry?.id||'','hidden')+input('place',place.id,'hidden')+
 field('个人评分',select('score',[5,4,3,2,1].map(n=>[n,n+' 分']),entry?.score||5))+
 field('到访日期',input('date',entry?.date||today(),'date',`min="1900-01-01" max="${today()}" required`))+
 field('我的体验',area('note',entry?.note||'','maxlength="400" placeholder="记录体验或下次需要注意的事"'),'full'),'保存',entry?btn('删除','deleteRating',entry.id,'Trash2','text-danger'):''))
}
register({
 ...timelineActions,ledger:key=>billEditor(key),
 utilityShare:value=>{
  const n=Number(value)
  if(!Number.isInteger(n)||n<1||n>1e9)throw Error('请重新计算分摊金额。')
  close();billEditor('水电',n)
 },reviewPlace:reviewEditor,
 thisMonth:()=>{rt.ledgerMonth='';rt.page=1;render()},
 budget:()=>dialog('设置每月预算',form('budget',field('每月预算（元）',input('budget',db.profile.budget||'','number','min="0" max="10000000" step="0.01" inputmode="decimal" required autofocus'),'full','同一预算用于每个月，填 0 可关闭显示。')),'compact'),
 deleteBill:async key=>{
  if(!await ask('删除这笔账目？','当月统计将重新计算。','删除',true))return
  db.bills=db.bills.filter(b=>b.id!==key);await save('bills');close();render();toast('已删除账目')
 },
 deleteRating:async key=>{
  if(!await ask('删除到访记录？','本次评分和备注将从浏览器移除。','删除',true))return
  const e=ratingById(key)
  db.ratings=db.ratings.filter(b=>b.id!==key);await save('ratings');close();render();refreshRatings(e?.place)
 },
 allRatings:()=>dialog('到访记录','<div class="all-ratings">'+myRatings('',db.ratings.length)+'</div>'),
 exportBills:()=>download('生活账本_'+monthNow()+'.csv',csv([['日期','收支','类别','金额','备注'],...monthlyBills().map(b=>[b.date,b.income?'收入':'支出',b.type,b.amount.toFixed(2),b.note])]),'text/csv;charset=utf-8')
},{
 bill:async v=>{
  const amount=Number(v.amount)
  if(!validDate(v.date)||!kinds.includes(v.type)||!Number.isFinite(amount)||amount<.01||amount>1e7)throw new Error('请检查类别、金额和日期。')
  const record={id:v.id||id(),type:v.type,income:v.flow==='收入',date:v.date,note:v.note.trim(),amount:Math.round(amount*100)/100}
  db.bills=[record,...db.bills.filter(b=>b.id!==record.id)];rt.ledgerMonth=v.date.slice(0,7)
  await save('bills');close();render();toast('已记录 '+money(record.amount),'',{text:'看账本',act:'go',id:'campus/life'})
 },
 budget:async v=>{
  db.profile.budget=Math.round(Number(v.budget)*100)/100
  await save('profile');close();render();toast('预算已更新')
 },
 review:async v=>{
  if(!Object.hasOwn(placeById,v.place)||!validDate(v.date)||v.date>today()||![1,2,3,4,5].includes(+v.score))throw new Error('请核对地点、到访日期与评分。')
  const item={id:v.id||id(),place:v.place,date:v.date,note:v.note.trim(),score:+v.score}
  db.ratings=[item,...db.ratings.filter(b=>b.id!==item.id)];await save('ratings');close();render();refreshRatings(v.place);toast('到访记录已保存')
 }
},{},{ledgerMonth:v=>{if(validDate(v+'-01')){rt.ledgerMonth=v;rt.page=1;render()}}})
function refreshRatings(place){
 for(const el of $$('[data-ratings]'))if(el.dataset.ratings===place)el.innerHTML=myRatings(place)
 if(topModal()?.querySelector('.all-ratings'))$('.all-ratings',topModal()).innerHTML=myRatings('',db.ratings.length)
}

