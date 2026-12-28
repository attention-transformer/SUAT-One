import {transit} from './data.mjs'
import {today} from './domain.mjs'
import {$,$$,esc,icon,btn,dialog,section,panel,note,hint,row,reference,register,status,picks,form,field,input,select,options} from './ui.mjs'
import {openEvent} from './agenda.mjs'
function cityService(id){
 const [code,n='0']=id.split(':'),index=Number(n)
 if(!Object.hasOwn(transit.routes,code)||![0,1].includes(index))return
 const route=transit.routes[code]
 return {route,index,trip:route.trips[index]}
}
export function cityPanel(){
 return panel(section('校区周边公交',status('2026 年 11 月公示')),
  row('B929　西门与明珠校区','往返两个方向的停靠站不同','cityBus','B929:0','BusFront')+
  row('M176　西丽校区','往前海方向列有深理工西丽校区站','cityBus','M176:0','BusFront')+
  note('以上是市内公交。校内环线和校区班车请按各自通知乘坐。','fine'))
}
function choices(stops){
 return stops.map((s,i)=>[String(i),String(i+1).padStart(2,'0')+'　'+s])
}
function cityDetail(id){
 const {route,trip,index}=cityService(id)
 const caution=route.code==='M176'&&index===1?'这一方向的公示站表中没有「深理工西丽校区」站。请先查原站和当日站牌，核对下车地点。':route.code==='B929'?'两个方向的停靠站不同。公示与查询平台的部分站名有出入，请以当日站牌为准。':'深理工西丽校区是这个方向的第 2 站。反方向未列该站，返程请另行核对。'
 const stops=trip.stops,focus=stops.findIndex(v=>v.includes('深理工'))
 const start=focus>=0&&focus<stops.length-1?focus:0
 const rail=stops.findIndex(t=>t.includes('西丽湖地铁站'))
 const finish=route.code==='M176'&&index===0&&rail>start?rail:stops.length-1
 const entries=choices(stops)
 return `<div class="bus-banner"><div><strong>${esc(route.code)}</strong><span>${esc(stops[0])} → ${esc(stops.at(-1))}</span></div>${icon('BusFront',32)}</div>
  ${hint(caution,'Info',route.code==='M176'&&index===1?'warn':'')}
  <dl class="bus-clocks"><div><dt>始发首班</dt><dd>${trip.first}</dd></div><div><dt>始发末班</dt><dd>${trip.last}</dd></div><div><dt>参考票价</dt><dd>${route.fare}</dd></div></dl>
  ${note('首末班和票价参考车来了，途中站到达时间请另查。','fine')}
  ${form('cityPlan',input('direction',id,'hidden')+
   field('上车站',select('boarding',entries.slice(0,-1),String(start)),'full')+
   field('下车站',select('destination',entries.slice(start+1),String(finish)),'full')+
   note('按公示站序筛选下车站。出发时间由你填写。','full fine'),'记出行提醒',btn('复制线路名','copy',route.code,'Copy','link'))}
  <div class="references">${reference('cityList','external','市交通运输局公示')}${reference(route.code,'external','核对首末班')}</div>
  <details><summary>查看公示站序（${stops.length} 站）</summary>
  <ol class="station-list">${stops.map((s,i)=>`<li><i></i><span>${i+1}　${esc(s)}</span>${s.includes('深理工')?status('校园','jade'):s.includes('地铁站')?status('地铁'):''}</li>`).join('')}</ol></details>`
}
function cityBus(id){
 const s=cityService(id)
 if(!s)return
 const {route}=s
 dialog(route.code+' 乘车方向',picks(route.trips.map((d,i)=>[route.code+':'+i,'往'+d.short]),id,'cityDirection')+`<div id="city-detail">${cityDetail(id)}</div>`)
}
register({
 cityBus,
 cityDirection:(id,b)=>{
  const root=b.closest('dialog')
  if(!cityService(id)||!root)return
  for(const q of $$('[data-act="cityDirection"]',root))q.setAttribute('aria-pressed',String(q.dataset.id===id))
  $('#city-detail',root).innerHTML=cityDetail(id)
 }
},{
 cityPlan(v){
   const service=cityService(v.direction)
   if(!service)return
   const {route,trip}=service,lo=Number(v.boarding),hi=Number(v.destination)
   if(!(Number.isInteger(lo)&&Number.isInteger(hi)&&lo>=0&&hi>lo&&hi<trip.stops.length))return
   openEvent({title:route.code+' 到'+trip.stops[hi],kind:'出行',date:today(),location:trip.stops[lo],place:'-',source:'公交计划',note:'往'+trip.stops.at(-1)+'方向，从'+trip.stops[lo]+'到'+trip.stops[hi]+'。站序参考 2026 年 11 月公示，出发前核对当日班次。',lead:10})
 }
},{},{
 boarding:(value,b)=>{
  const f=b.form,service=cityService(f?.elements.direction?.value||'')
  if(!service)return
  const stops=service.trip.stops,hi=Number(f.elements.destination.value)
  f.elements.destination.innerHTML=options(choices(stops).slice(Number(value)+1),String(hi))
 }
})
