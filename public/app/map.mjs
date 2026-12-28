import {db,rt,save} from './state.mjs'
import {landmarks,map,places,services,building,spotById,guessSpot,placeById,evidence} from './data.mjs'
import {today,eventEnd,eventSort} from './domain.mjs'
import {$,$$,esc,icon,asset,btn,ib,href,more,did,blank,dialog,topModal,close,toast,section,panel,note,hint,row,mapButton,worldButton,register,mount,render,go,eventRow,status,picks,star,search,titlebar,emit} from './ui.mjs'
import {findSpots,closestSpot,near,plan} from './routes.mjs'
import {openEvent} from './agenda.mjs'
import {headline} from './home.mjs'
const modes=[['short','短距离'],['rain','优先走廊'],['steps','少走台阶']]
const isSpot=id=>typeof id==='string'&&Object.hasOwn(spotById,id)
const checked=(id,backup='library')=>isSpot(id)?id:backup
const point=id=>spotById[checked(id)]
const landmark=id=>landmarks.find(p=>p.id===id)
const mapState=()=>({
 dest:checked(rt.params.spot,checked(db.lastMap)),
 from:checked(rt.params.from,checked(db.lastFrom,'gate')),
 nav:rt.params.plan==='1',mode:modes.some(([m])=>m===rt.params.mode)?rt.params.mode:'short'
})
function navigate(dest,from,nav=false,mode='short'){
 dest=checked(dest);from=checked(from,checked(db.lastFrom,'gate'))
 const params=new URLSearchParams({spot:dest})
 if(nav){params.set('from',from);params.set('plan','1');params.set('mode',mode)}
 db.lastMap=dest;if(nav)db.lastFrom=from
 save('lastMap','lastFrom')
 go('map?'+params)
}
const feedback=()=>dialog('关于地图与路线',note('光明校区底图、视点及步道来自校园漫览 96.2 版。点击地图将选择邻近的模型视点，拖动或双指缩放可查看更多细节。')+
 note('估算沿模型内的步道连线计算。入口、楼层、通行限制和施工情况需要现场确认。步行时长按每分钟 75 米估算，起终点与步道的偏移未计入。')+
 note('优先走廊与少走台阶只根据模型中的路段名称选择，无法保证全程避雨或无障碍。断开的路段不会强行连接。')+
 note('地图中的设施标记仅供定位。是否开放、是否能预约请以校方公告和相应预约系统为准。'))
function spotList(q,group){
 const list=findSpots(q,group)
 return `<div class="list-count" role="status">${list.length} 个视点</div>`+
 (list.length?list.map(s=>row(building(s.id),s.label===building(s.id)?map.categories[s.group]:s.label,'pickSpot',s.id,'MapPin')).join(''):blank('没有这个视点','可尝试建筑名称，如「天璇楼」。','','SearchX'))
}
function chooseSpot(target='dest'){
 const el=dialog(target==='from'?'选择出发地':target==='to'?'选择目的地':'查找地点',search('spotSearch','楼名、教室、书院或路口','','autofocus maxlength="80"')+
 `<div id="spot-groups">${picks(map.categories.map((k,i)=>[String(i),k]),'0','spotGroup')}</div>
 <div id="spot-list" data-target="${esc(target)}" class="picker-list" data-group="0">${spotList('',0)}</div>`,'spot-dialog')
 $('input',el).addEventListener('keydown',e=>{
  if(e.isComposing)return
  if(e.key==='Enter'||e.key==='ArrowDown'){
   e.preventDefault();const b=$('#spot-list button',el)
   if(e.key==='Enter')b?.click();else b?.focus()
  }
 })
}
function refreshList(group){
 const list=$('#spot-list')
 list.dataset.group=group;list.innerHTML=spotList($('[name=spotSearch]').value,Number(group));list.scrollTop=0
 for(const i of $$('[data-act=spotGroup]'))i.setAttribute('aria-pressed',String(group===i.dataset.id))
}
function journeyBody(state,result){
 const {dest,from,mode}=state
 const selectPlace=(label,key,id)=>`<button class="place-endpoint" type="button" ${did('chooseSpot',key)}><span>${label}</span><strong>${esc(building(id))}</strong>${icon('ChevronDown',16)}</button>`
 return section('步行参考',btn('结束规划','locate',dest,'X','link'))+
 `<div class="endpoints"><div>${selectPlace('从','from',from)}${selectPlace('到','to',dest)}</div>${ib('交换起点与终点','swapRoute','','ArrowLeftRight','swap')}</div>`+
 picks(modes,mode,'chooseMode')+
 (result.error?hint(result.error,'Signpost','warn')+`<div class="mini-actions">${worldButton(from,'看起点')}${worldButton(dest,'看终点')}</div>`:
 `<div class="route-summary"><strong>${result.length} <small>米</small></strong><span>约 ${Math.max(1,Math.ceil(result.length/75))} 分钟</span>${ib('查看估算方法','aboutMap','','CircleHelp')}</div>
 <ol class="journey">${result.steps.map(s=>`<li><div><strong>${esc(s.title)}</strong><span>${Math.round(s.metres)} 米${s.covered?' · 廊道':s.stairs?' · 台阶':''}</span></div>${s.stop?ib('查看这段路的三维视点','world',s.stop,'Box'):''}</li>`).join('')}<li><strong>${esc(building(dest))}</strong></li></ol>
 <div class="mini-actions">${worldButton(dest,'看终点','btn primary')}${btn('记出行','journeyEvent',dest,'CalendarPlus')}</div>`)+
 note('沿模型步道估算。未核实全程避雨、无障碍或实时通行条件。','fine')
}
function related(id){
 const p=point(id),land=landmark(id)||landmark(guessSpot(p.label))
 const base=land?.id||id,belongs=spot=>spot===base||spot===id
 const nearby=near(p,150).slice(0,5)
 const facilities=places.filter(a=>a.spot&&belongs(a.spot)&&a.evidence!=='model')
 const tasks=db.events.filter(e=>!e.done&&eventEnd(e)>=Date.now()&&belongs(e.place)).sort(eventSort).slice(0,6)
 const tools=services.filter(s=>s.place&&belongs(placeById[s.place]?.spot))
 const feed=rt.feed.filter(n=>belongs(guessSpot(n.location||n.title))).slice(0,4)
 const rooms=facilities.map((a,i)=>row(a.name,a.area,'facility',a.id,'MapPin',status(evidence[a.evidence],a.evidence==='school'?'jade':'')))
 const others=nearby.map(a=>row(a.name,'平面直线约 '+a.dist+' 米','locate',a.id,'Signpost')).join('')
 const facilityBlock=rooms.length?panel(section('相关设施',more('设施目录','campus/places')),rooms.slice(0,4).join('')+(rooms.length>4?`<details><summary>展开其余 ${rooms.length-4} 项</summary>${rooms.slice(4).join('')}</details>`:'')):''
 const common=tools.length?panel(section('在这里办事'),tools.map(s=>row(s.name,s.category,'service',s.id,s.icon)).join('')):''
 const photo=land?.image||'panorama'
 const info=`<div class="place-preview"><img src="${asset(photo)}" alt="校园模型示意"><span>模型示意</span></div>`+
 section(building(id),star('spot',id))+note(p.label===building(id)?map.categories[p.group]+' · 光明校区':p.label)+
 `<div class="mini-actions">${btn('到这里','routeTo',id,'Route','btn primary')}${worldButton(id)}${ib('在这里添加日程','spotEvent',id,'CalendarPlus')}</div>`+
 (tasks.length?section('接下来的日程')+tasks.map(e=>eventRow(e,true)).join(''):'')+
 (!facilities.length?note('这是模型视点，未附独立的设施信息。','fine'):'')
 return {info,blocks:facilityBlock+common+(feed.length?panel(section('相关消息',more('消息中心','inbox/news')),feed.map(n=>headline(n)).join('')):'')+(others?panel(section('附近地标'),others):'')}
}
let disposeMap=()=>{}
export function mapPage(){
 const state=mapState(),{dest,from,mode,nav}=state
 const r=nav?plan(from,dest,mode):null
 const {info,blocks}=related(dest)
 const label=nav?'路线终点':'当前视点'
 const mapPart=`<div class="map-content"><div class="map-stage" role="region" tabindex="0" aria-label="光明校区模型地图，可使用方向键移动，加减键缩放">
 <div class="map-art"><img width="6760" height="3350" alt="" src="${asset('atlas')}" draggable="false">
 <svg viewBox="0 0 6760 3350" aria-hidden="true">${r?.points?`<polyline class="route-halo" points="${r.points.map(p=>p.join(',')).join(' ')}"/><polyline class="route-trace" points="${r.points.map(p=>p.join(',')).join(' ')}"/>`:''}</svg></div>
 <div class="map-labels"></div>
 <div class="map-controls">${ib('放大地图','zoom','1','Plus')}${ib('缩小地图','zoom','-1','Minus')}${ib('回到当前视点或整条路线','zoom','0','LocateFixed')}</div>
 <span class="scale" aria-hidden="true"></span></div>
 <div class="atlas-caption"><span>${icon('MapPin',16)}${label} · ${esc(building(dest))}</span>${btn('地图说明','aboutMap','','CircleHelp','link')}</div></div>`
 return titlebar('校园地图',btn('查找地点','chooseSpot','dest','Search','btn')+btn('路线','routeTo',dest,'Route','btn')+worldButton(dest,'三维漫游','btn primary'))+
 `<div class="atlas-grid"><div class="stack atlas-left">${mapPart}<div class="land-picks">${['library','gate','merak','dining','court17','court18','dawn','north-arch'].map(id=>btn(building(id),'mapPick',id,'','pick',`aria-pressed="${dest===id}"`)).join('')}</div>
 ${nav?panel(section('终点信息'),info,'poi-card'):''}</div>
 <div class="stack atlas-right">${panel('',nav?journeyBody(state,r):info,nav?'route-card':'poi-card')}${blocks}</div></div>`
}
const clip=(n,a,b)=>Math.max(a,Math.min(b,n))
function atlas(stage,state){
 const {dest,from,nav,mode}=state,[iw,ih]=map.frame,t=point(dest),s=point(from)
 const art=$('.map-art',stage),layer=$('.map-labels',stage),scale=$('.scale',stage)
 let zoom=1,minScale=1,maxScale=2,cx,cy,w,h,drag=null,pinch=null,paint=0
 const route=nav?plan(from,dest,mode):null
 const ids=[...new Set([dest,...(nav?[from]:[]),'library','gate','dubhe-front','dining','north-arch','court18','football','merak','quay','court17','alioth-porch','dawn','basket','centre','willow','stone','pool','pickleball','terrace-edge','net-mouth',...map.spots.filter(p=>p.main).map(p=>p.id)])]
 layer.innerHTML=ids.map(id=>`<button class="pin ${id===dest?'selected':id===from&&nav?'start':''}" type="button" ${did('mapPick',id)} aria-label="定位${esc(building(id))}" title="${esc(building(id))}"><i></i><span>${id===from&&nav&&id!==dest?'起 · ':''}${esc(landmark(id)?.name||point(id).short)}</span></button>`).join('')
 const pins=$$('button',layer).map(el=>({el,xy:point(el.dataset.id).xy,width:Math.min(168,$('span',el).offsetWidth||75)}))
 function draw(){
   paint=0
   if(!stage.isConnected)return
   const pad=zoom===minScale?0:Math.min(w,h)*.16
   const bound=(x,size,dim)=>size*zoom<=dim?size/2:clip(x,(dim/2-pad)/zoom,size-(dim/2-pad)/zoom)
   cx=bound(cx,iw,w);cy=bound(cy,ih,h)
   const dx=w/2-cx*zoom,dy=h/2-cy*zoom
   art.style.transform=`translate3d(${dx}px,${dy}px,0) scale(${zoom})`
   const areas=[[w-63,h-161,w,h],[0,h-38,114,h]]
   for(const {el,xy,width} of pins){
    const x=xy[0]*zoom+dx,y=xy[1]*zoom+dy,edge=width/2+3
    const dx2=clip(x,edge,w-edge)-x
    const hit=(a,b,c,d)=>areas.some(([i,j,k,l])=>a<k&&c>i&&b<l&&d>j)
    const left=x+dx2-edge,right=x+dx2+edge
    const high=y>47&&!hit(left,y-46,right,y+3),low=y<h-47&&!hit(left,y-2,right,y+48)
    if(x<2||x>w-2||y<3||y>h-3||(!high&&!low)){el.hidden=true;continue}
    const up=high
    areas.push([left,y-(up?48:5),right,y+(up?5:48)])
    el.hidden=false
    el.classList.toggle('lower',!up)
    el.style.transform=`translate3d(${x}px,${y}px,0)`
    el.style.setProperty('--offset',dx2+'px')
   }
   const m=[1,2,5,10,20,50,100,200,500].filter(m=>m*zoom/map.scale<91).at(-1)||1
   scale.style.width=m*zoom/map.scale+'px'
   scale.textContent=m+' 米'
   $('[data-id="1"]',stage).disabled=zoom>=maxScale-.0001
   $('[data-id="-1"]',stage).disabled=zoom<=minScale+.0001
 }
 const redraw=()=>{if(!paint)paint=requestAnimationFrame(draw)}
 function fit(){
   w=stage.clientWidth;h=stage.clientHeight
   if(!w||!h)return
   minScale=Math.min(w/iw,h/ih);maxScale=minScale*10
   if(nav){
    const pts=[t.xy,s.xy,...(route?.points||[])]
    const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1])
    const x1=Math.min(...xs),x2=Math.max(...xs),y1=Math.min(...ys),y2=Math.max(...ys)
    cx=(x1+x2)/2;cy=(y1+y2)/2
    zoom=clip(Math.min((w-122)/Math.max(1,x2-x1),(h-140)/Math.max(1,y2-y1)),minScale,maxScale*.57)
   }else{
    cx=t.xy[0];cy=t.xy[1]
    zoom=dest==='panorama'?minScale:clip(Math.max(w/iw,h/ih)*1.09,minScale,maxScale)
   }
   draw()
 }
 function adjust(factor,x=w/2,y=h/2){
   const prev=zoom
   zoom=clip(zoom*factor,minScale,maxScale)
   cx+=(x-w/2)*(1/prev-1/zoom);cy+=(y-h/2)*(1/prev-1/zoom)
   redraw()
 }
 const pointers=new Map()
 const local=e=>{const b=stage.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top]}
 const center=()=>{const [a,b]=[...pointers.values()];return [(a[0]+b[0])/2,(a[1]+b[1])/2,Math.hypot(a[0]-b[0],a[1]-b[1])]}
 stage.onpointerdown=e=>{
   if(e.button||e.target.closest('button')||pointers.size>=2)return
   const a=local(e);pointers.set(e.pointerId,a);stage.setPointerCapture(e.pointerId)
   if(pointers.size===2){pinch=center();drag=null}
   else drag={a,cx,cy,moved:false}
   stage.classList.add('dragging')
 }
 stage.onpointermove=e=>{
   if(!pointers.has(e.pointerId))return
   const a=local(e);pointers.set(e.pointerId,a)
   if(pinch&&pointers.size===2){
    const m=center()
    cx-=(m[0]-pinch[0])/zoom;cy-=(m[1]-pinch[1])/zoom
    if(pinch[2]>2)adjust(m[2]/pinch[2],m[0],m[1])
    pinch=m
   }else if(drag){
    const dx=a[0]-drag.a[0],dy=a[1]-drag.a[1]
    if(Math.hypot(dx,dy)>5)drag.moved=true
    if(drag.moved){cx=drag.cx-dx/zoom;cy=drag.cy-dy/zoom;redraw()}
   }
 }
 stage.onpointerup=stage.onpointercancel=e=>{
   if(!pointers.has(e.pointerId))return
   if(drag&&!drag.moved&&e.type==='pointerup'){
    const [x,y]=local(e),p=closestSpot([cx+(x-w/2)/zoom,cy+(y-h/2)/zoom],Math.max(20,35*map.scale/zoom))
    if(p)emit('mapPick',p.id);else toast('附近没有模型视点，请选择标注或查找地点。')
   }
   pointers.delete(e.pointerId);drag=null;pinch=null
   if(!pointers.size)stage.classList.remove('dragging')
 }
 stage.addEventListener('wheel',e=>{
  if(e.ctrlKey||e.metaKey)return
  e.preventDefault();adjust(Math.exp(-clip(e.deltaY,-130,130)*.0019),...local(e))
 },{passive:false})
 stage.onkeydown=e=>{
   if(e.target!==stage)return
   if(e.key==='+'||e.key==='=')adjust(1.4)
   else if(e.key==='-')adjust(1/1.4)
   else if(e.key==='0')fit()
   else if(e.key==='ArrowLeft')cx-=46/zoom
   else if(e.key==='ArrowRight')cx+=46/zoom
   else if(e.key==='ArrowUp')cy-=46/zoom
   else if(e.key==='ArrowDown')cy+=46/zoom
   else return
   e.preventDefault();redraw()
 }
 rt.zoomMap=dir=>dir?adjust(dir>0?1.43:1/1.43):fit()
 fit()
 const ro=new ResizeObserver(()=>{if(w!==stage.clientWidth||h!==stage.clientHeight)fit()});ro.observe(stage)
 return ()=>{ro.disconnect();cancelAnimationFrame(paint);rt.zoomMap=null}
}
mount.map=()=>{disposeMap();disposeMap=atlas($('.map-stage'),mapState())}
window.addEventListener('hashchange',()=>{if(!location.hash.startsWith('#map')){disposeMap();disposeMap=()=>{}}})
function displayWorld(id){
 id=checked(id,'panorama')
 let start=false
 const validOrigin=location.origin
 const target=validOrigin==='null'?'*':validOrigin
 const el=dialog('三维校园',`<iframe title="深理工校园漫览" allow="fullscreen" allowfullscreen></iframe><div class="world-tools"></div>`,'world',{done:()=>{
  window.removeEventListener('message',onMessage);clearTimeout(timer)
  frame.remove()
 }})
 const frame=$('iframe',el),tools=$('.world-tools',el)
 function bar(label){
   tools.innerHTML=`<div class="scene-where">${icon('MapPin',17)}<span>${esc(label||building(id))}</span></div><div class="acts">${btn('换地点','chooseSpot','world','Search','link')}${btn('查看周边','locate',id,'Map','btn')}${ib('在这个视点添加日程','spotEvent',id,'CalendarPlus')}</div>`
 }
 const timer=setTimeout(()=>{if(!start)bar('三维加载较慢，可先用平面地图')},30000)
 function send(next){
  id=checked(next,'panorama');bar('正在定位…')
  frame.contentWindow.postMessage({channel:'suat-atlas',type:'jump',id},target)
 }
 rt.jumpWorld=send
 function onMessage(e){
  if(e.origin!==validOrigin||e.source!==frame.contentWindow||e.data?.channel!=='suat-world')return
  const d=e.data
  if(d.type==='ready'&&!start){start=true;clearTimeout(timer);send(id)}
  else if(d.type==='spot'&&isSpot(d.id)){id=d.id;bar()}
  else if(d.type==='view'){
   const place=map.spots.find(p=>p.view===d.id&&p.dist===0)||map.spots.find(p=>p.view===d.id)
   if(place){id=place.id;bar()}
  }else if(d.type==='miss'||d.type==='fail')bar('此处暂时无法进入，请查看平面地图')
 }
 bar('正在加载校园模型…');window.addEventListener('message',onMessage)
 if(window.SUAT_WORLD)frame.srcdoc=window.SUAT_WORLD
 else frame.src='./world/index.html'
}
register({
 aboutMap:feedback,
 locate:id=>navigate(id),
 world:displayWorld,chooseSpot,
 zoom:dir=>rt.zoomMap?.(Number(dir)),
 mapPick:id=>{const m=mapState();navigate(id,m.from,m.nav,m.mode)},
 spotGroup:id=>{const input=$('[name=spotSearch]');input.value='';refreshList(id);input.focus()},
 pickSpot:id=>{
   const target=$('#spot-list').dataset.target,m=mapState();close()
   if(target==='world'){rt.jumpWorld?.(id);return}
   if(target==='from')navigate(m.dest,id,true,m.mode)
   else navigate(id,m.from,target==='to'||m.nav,m.mode)
 },
 routeTo:id=>{
  const m=mapState()
  const start=rt.view==='map'&&id!==m.dest?m.dest:m.from
  navigate(id,start===id?(id==='gate'?'library':'gate'):start,true,m.mode)
 },
 swapRoute:()=>{const m=mapState();navigate(m.from,m.dest,true,m.mode)},
 chooseMode:mode=>{const m=mapState();navigate(m.dest,m.from,true,mode)},
 spotEvent:id=>openEvent({date:today(),kind:'活动',place:id,location:building(id)}),
 journeyEvent:id=>{
  const m=mapState(),r=plan(m.from,id,m.mode)
  openEvent({date:today(),kind:'出行',title:'从'+building(m.from)+'去'+building(id),place:id,location:building(id),note:r.error||('模型步道参考约 '+r.length+' 米，出门前确认实际路线。')})
 }
},{},{spotSearch:()=>refreshList('0')})

