import {rt,db,save} from './state.mjs'
import {busLines,refs,matches} from './data.mjs'
import {id,today,timeNow,min,plus,shortDate,fullDate,relative,validTime,validDate,parseTimetable,bestBus} from './domain.mjs'
import {$,$$,esc,icon,btn,ib,href,more,did,blank,dialog,topModal,close,ask,toast,copy,section,panel,note,hint,row,reference,external,refsList,register,render,go,status,picks,form,field,input,area,select,check,search,download,submit,mount} from './ui.mjs'
import {openEvent} from './agenda.mjs'
import {liveBusPanel,preferredStop,preferredLine,mountBus} from './live-bus.mjs'
import {cityPanel} from './transit.mjs'
export const stations=[...new Set(busLines.flatMap(l=>l.stops).filter(Boolean))]
const busLine=id=>busLines.find(l=>l.id===id)||busLines[0]
const busRecord=id=>db.bus.find(b=>b.id===id)
const symbol=(s,i)=>{
 const end=i===9,selected=!end&&preferredStop()===s
 const reached=s===rt.alightAt&&i>busLine(preferredLine()).stops.indexOf(preferredStop())
 return `<li class="${selected?'boarding':''}"><i></i>${end?'<span>'+esc(s)+'</span>':btn(s,'boardStop',s,'','stop-name',`aria-pressed="${selected}"`)}${selected?status('上车','jade'):reached?status('下车','jade'):end?status('终点'):i===0?status('始发'):''}</li>`
}
function positionList(line){
 return `<div class="bus-banner"><div><strong>${line.id} 线</strong><span>${line.code}　定制巴士 ${line.number} 号</span></div>${icon('BusFront',36)}</div>
 <dl class="bus-clocks"><div><dt>首班</dt><dd>${line.first}</dd></div><div><dt>末班</dt><dd>${line.last}</dd></div><div><dt>始发 / 终点</dt><dd>瑶光区</dd></div></dl>
 <ol class="station-list">${line.stops.map(symbol).join('')}</ol>`+
 note('点站名切换上车站。首末班对应瑶光区始发，校内乘车资格与临时改线请以当期通知为准。','fine')+
 `<div class="mini-actions">${reference('city'+line.id,'btn small','交通在手')+reference(line.ref,'external','线路说明')}${btn('复制线路名','copy','深理工校园巴士'+line.id+'线（'+line.code+'/定制巴士'+line.number+'号）','Copy','link')}</div>`
}
function routeResult(from,to){
 if(!from||!to)return ''
 if(from===to)return hint('请选择不同的上车站和下车站。','Info')
 const all=busLines.map(line=>bestBus(line,from,to)).filter(Boolean).sort((a,b)=>a.steps-b.steps)
 if(!all.length)return hint('已知站序中没有查到这个方向的直达路线。请核对完整站序和回程安排。','Info','warn')
 const caution=all.some(l=>l.id===preferredLine())?'':hint('当前选择的 '+preferredLine()+' 线不能直达下车站。请改乘 '+all[0].id+' 线。','Info','warn')
 const route=all.find(l=>l.id===preferredLine())
 const choices=all.map(l=>btn(l.id+' 线 · '+l.steps+' 站','busTab',l.id,'','pick','aria-pressed="'+(l.id===preferredLine())+'"')).join('')
 return caution+`<div class="trip-summary"><div class="picks">${choices}</div>${route?`<details><summary>途经站点</summary><p>${route.stops.map(s=>esc(s)).join(' → ')}</p></details>`:''}</div>`
}
function nextTimes(){
 const d=rt.busDate||today(),now=timeNow()
 const list=db.bus.filter(b=>b.date===d).sort((a,b)=>a.line.localeCompare(b.line))
 const next=list.flatMap(l=>l.times.map(t=>({b:l,t}))).filter(({t})=>d>today()||d===today()&&t>=now).sort((a,b)=>a.t.localeCompare(b.t))[0]
 if(!list.length)return note('可记录学校公布的始发时刻并设置出行提醒。到站时间请看上方实时站牌。')
 const focus=next?`<div class="next-bus"><div><span>${esc(relative(d))}下一班 · ${esc(next.b.line)} 线 · 瑶光区</span><strong>${esc(next.t)}</strong></div>${btn('设提醒','busEvent',next.b.id+'|'+next.t,'Bell','btn primary')}</div>`:note('这一天自录的时刻已过。')
 return focus+list.map(b=>`<div class="timetable-area">${section(b.line+' 线 · 自录时刻',ib('修改时刻','busEdit',b.id,'Pencil')+ib('删除时刻','deleteBus',b.id,'Trash2'),'h3')}
 <div class="departure-picks">${b.times.map(t=>btn(t,'busEvent',b.id+'|'+t,'',next&&t===next.t&&b.line===next.b.line?'pick current':'pick',d<today()||d===today()&&t<now?'disabled':'' )).join('')}</div>
 ${b.note?note(b.note,'fine'):''}</div>`).join('')+note('每个时刻都可创建个人出行日程。只按自录时间比较，不代表车辆当前位置。','fine')
}
export function busPage(){
 const line=busLine(preferredLine())
 const start=preferredStop(),end=rt.alightAt||''
 const ordered=[...new Set(line.stops)]
 const query=`<form data-form="busFind"><div class="bus-fields">${field('上车站',select('boardAt',ordered,start))}${ib('交换上下车站','reverseBus','','ArrowLeftRight')}${field('下车站',select('alightAt',[['','只查到站'],...ordered],end))}${submit(end?'查路线':'查到站','Route')}</div></form>
 <div id="bus-result" aria-live="polite">${routeResult(start,end)}</div>`
 const records=[...new Set(db.bus.map(b=>b.date))].sort()
 const saved=`<div class="controls">${input('busDate',rt.busDate||today(),'date','aria-label="发车日期" min="1900-01-01" max="2199-12-31"')}${btn('今天','busDateTo',today(),'','link')}${btn('明天','busDateTo',plus(today()),'','link')}</div>
 <div id="departures">${nextTimes()}</div>`+
 (records.length?`<details><summary>已保存的日期（${records.length}）</summary><div class="topic-tags">${records.map(d=>btn(d,'busDateTo',d,'','keyword')).join('')}</div></details>`:'')
 return `<div class="double bus-layout"><div class="stack">
 ${panel(section('校内环线',picks([['A','A 线'],['B','B 线']],line.id,'busTab')),query+liveBusPanel(),'bus-board')}
 ${panel(section('我的发车表',btn('录入','busEdit',line.id,'Plus','btn')),saved)}
 ${cityPanel()}
 ${panel(section('城际与校外出行'),row('地铁与其他校区','深理工站、明珠和西丽交通指南','service','travel','TrainFront')+refsList(['book41','szmetro','helper']))}
 </div><aside class="stack">${panel(section(line.id+' 线站序',status('9 个上车站')),positionList(line),'station-panel')}</aside></div>`
}
function editBus(id){
 const previous=busRecord(id),line=previous?.line||busLine(id).id,d=previous?.date||rt.busDate||today()
 const old=previous||db.bus.find(v=>v.date===d&&v.line===line)
 dialog('录入发车时刻',form('recordBus',input('id',old?.id||'','hidden')+
 field('线路',select('line',busLines.map(l=>[l.id,l.id+' 线 · '+l.code]),line))+
 field('日期',input('date',d,'date','required min="1900-01-01" max="2199-12-31"'))+
 field('瑶光区始发时刻',area('times',old?.times.join('  ')||'','autofocus placeholder="每行或每个空格分隔一个 HH:MM 时刻" maxlength="8500" required'),'full','按当期通知填写，重复项会自动合并。只对所选日期有效。')+
 field('来源或备注',input('note',old?.note||'','text','placeholder="例如 站台公告" maxlength="220"'),'full')+
 hint('请不要把中途站的预计到站时间填作首站发车时间。','Info','full'),'保存时刻'))
}
function routeRead(f){
 const v=new FormData(f)
 rt.boardAt=v.get('boardAt');rt.alightAt=v.get('alightAt')
 const candidate=busLines.map(l=>bestBus(l,rt.boardAt,rt.alightAt)).filter(Boolean).sort((a,b)=>a.steps-b.steps)[0]
 if(candidate)rt.busTab=candidate.id
 render()
}
function jumpDate(d){
 if(!validDate(d))return
 rt.busDate=d;render()
}
register({
 reverseBus:(id,b)=>{
  const f=b.form
  if(!f.elements.alightAt.value){f.elements.alightAt.focus();return toast('请先选择下车站。')}
  const temp=f.elements.boardAt.value
  f.elements.boardAt.value=f.elements.alightAt.value
  f.elements.alightAt.value=temp
  routeRead(f)
 },
 showBusStops:()=>{
  const title=$('.station-panel h2')
  if(title){title.tabIndex=-1;title.focus({preventScroll:true});$('.station-panel').scrollIntoView({block:'start'})}
 },
 boardStop:name=>{if(!stations.includes(name))return;rt.boardAt=name;render();$('#live-bus')?.scrollIntoView({block:'center'})},
 busTab:line=>{
  rt.busTab=line;render()
  if(window.matchMedia('(max-width:840px)').matches) $('#live-bus')?.scrollIntoView({block:'center'})
 },
 busDateTo:jumpDate,busEdit:editBus,
 busEvent:key=>{
   const [id,start]=key.split('|'),b=busRecord(id)
   if(!b||!b.times.includes(start))return
   openEvent({title:'校园巴士 '+b.line+' 线',kind:'出行',location:'瑶光区始发站',date:b.date,start,lead:10,place:'-',note:'自录时刻。'+(b.note||'出发前再核对当日班次。')})
 },
 deleteBus:async key=>{
  const b=busRecord(key);if(!b||!await ask('删除该日时刻？',b.date+' 的 '+b.line+' 线时刻将被移除，已创建的日程会保留。','删除',true))return
  db.bus=db.bus.filter(r=>r.id!==key);await save('bus');render();toast('时刻已删除')
 }
},{
 busFind:(v,f)=>{routeRead(f);$('#live-bus')?.scrollIntoView({block:'nearest'})},
 recordBus:async (v,f)=>{
   if(!validDate(v.date)||!['A','B'].includes(v.line))throw new Error('请检查日期和线路。')
   const times=parseTimetable(v.times)
   const conflict=db.bus.find(b=>b.line===v.line&&b.date===v.date&&b.id!==v.id)
   if(conflict&&!await ask('替换已有时刻？',fullDate(v.date)+' 的 '+v.line+' 线已存有 '+conflict.times.length+' 个时刻。','替换'))return
   const key=v.id||id()
   db.bus=[{id:key,times,line:v.line,date:v.date,note:v.note.trim()},...db.bus.filter(b=>b.id!==v.id&&b!==conflict)]
   await save('bus');close();rt.busTab=v.line;rt.busDate=v.date;render();toast('已保存 '+times.length+' 个发车时间')
 }
},{},{busDate:jumpDate,boardAt:(v,e)=>routeRead(e.form),alightAt:(v,e)=>routeRead(e.form)})
mount.campus=()=>{if(rt.tab==='bus')mountBus()}
let tick=''
setInterval(()=>{
 const box=$('#departures'),mark=today()+timeNow()
 if(box&&tick!==mark&&!topModal()&&!box.contains(document.activeElement)){box.innerHTML=nextTimes();tick=mark}
},15000)

