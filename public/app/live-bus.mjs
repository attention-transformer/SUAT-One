import {reveal} from './motion.mjs'
import {nearArrival,ageLimit} from './official-board.mjs'
import {phoneBoard,phoneArrival} from './phone-board.mjs'
import {hubBoards,hubArrival} from './sync-manager.mjs'
import {busLines} from './data.mjs'
import {db,rt,api,save,onDevice} from './state.mjs'
import {cst} from './domain.mjs'
import {$,esc,icon,btn,note,select,hint,status,panel,section,reference,external,register,toast,render,topModal} from './ui.mjs'

const allowed=new Set(busLines[0].stops)
export const preferredStop=()=>allowed.has(rt.boardAt)?rt.boardAt:allowed.has(db.profile.busStop)?db.profile.busStop:'瑶光区'
export const preferredLine=()=>rt.busTab||db.profile.busLine||'A'
const current=()=>{
 const line=busLines.find(l=>l.id===preferredLine())||busLines[0],station=preferredStop(),index=line.stops.indexOf(station)
 const stop=line.id+'-'+index
 const source=rt.boardChoice?.stop===stop?rt.boardChoice.source:line.preferred?.[index]||'jtzs'
 return {line,station,index,stop,source,key:source+stop,href:line.board.split('#')[0]+line.links[index]}
}
let active='',busy='',last=null,next=0,error='',timer=0,paused=false,rev=0
const messages={terminal:'原站选中了同名终点。请切换站牌，查询起点发车状态。',empty:'暂时没有可核实的到站信息。',changed:'原站的线路或站序有变化，请先查原站。',browser:'本机未找到 Chrome 或 Edge，可直接查看原站。',offline:'当前版本未开启站牌读取。',limited:'原站暂时限制访问，已暂停刷新。',busy:'正在切换站点…',connection:'刚才未能连上站牌。'}
const recent=(p,b)=>b&&p.line.id===b.line&&p.index===b.index&&b.station===p.station&&b.source===p.source&&Number.isFinite(b.at)&&b.at<=Date.now()+2000&&Number.isFinite(b.expires)&&b.expires<=b.at+ageLimit&&b.expires>Date.now()
let watch=null
const alertOptions=[['','关闭'],['1','约 1 分钟'],['3','约 3 分钟'],['5','约 5 分钟'],['stop','还剩 1 站']]
function reminder(p){
 const same=watch?.key===p.key
 if(same&&watch.fired)return hint('本次已提醒。上车前请核对线路和方向。','Bell')+btn('知道了','dismissBoardNotice','','Check','link')
 return `<label class="board-alert"><span>${icon('Bell',17)} 到站提醒</span>${select('busNotice',alertOptions,same?watch.pref:'')}</label>`+
 (same?note('只在此页可见时提醒一次。需站牌给出对应信息，切站或暂停刷新将取消。','fine'):'')
}
function alertIfDue(p){
 if(!watch||watch.key!==p.key||watch.fired||!visible()||paused||topModal()||error||!recent(p,last)||!nearArrival(last,watch.pref))return
 watch.fired=true
 toast(p.line.id+' 线即将到达'+p.station+'，请留意站牌。')
 if(phoneBoard())window.DailyChannel.postMessage(JSON.stringify({type:'arrivalHaptic'}))
 else if(navigator.userActivation?.hasBeenActive)navigator.vibrate?.([160,80,160])
}
function statusBlock(p){
 const ready=rt.backend&&rt.boardAvailable||hubBoards()||phoneBoard()
 if(!ready)return note(onDevice()&&!rt.apiChecked?'正在连接本机服务…':'点击下方原站查看实时到站。可在「我的」连接移动服务开启内嵌刷新。')
 const entry=recent(p,last)?last:null
 const source=entry?(entry.source==='jtzs'?'交通在手':'车来了')+' · ' +cst(entry.at).slice(11):''
 if(paused)return note('已暂停刷新。可随时恢复或打开原站。')
 if(!entry)return note(messages[error]||(busy?'正在核对所选站牌…':last?'上一条已过期，正在重新查询…':'正在查询…'))
 const lead=entry.message||(entry.minutes!=null?'约 '+entry.minutes+' 分钟':entry.stops!=null?'还有 '+entry.stops+' 站':entry.distance||(entry.clock?'预计 '+entry.clock:'等待数据'))
 const details=[entry.message&&entry.minutes!=null?'约 '+entry.minutes+' 分钟':'',entry.stops!=null&&(entry.minutes!=null||entry.message)?'还有 '+entry.stops+' 站':'',entry.clock&&entry.minutes!=null?(entry.estimated?'约 ':'预计 ')+entry.clock+' 到站':'',entry.distance&&entry.distance!==lead?entry.distance:'',entry.previous].filter(Boolean)
 return `<div class="arrival-time"><strong>${esc(lead)}</strong>${details.length?`<span>${esc(details.join('　'))}</span>`:''}</div>`+note(source+(error?'　刷新失败，保留上次结果':'')+(busy?'　正在刷新':''),'fine')
}
export function liveBusPanel(){
 const p=current()
 const saved=db.profile.busStop===p.station&&db.profile.busLine===p.line.id
 const enabled=onDevice()&&rt.backend&&rt.boardAvailable||hubBoards()||phoneBoard()
 const city=enabled&&p.source==='jtzs'
 const official=city?external('交通在手',p.line.city,'btn small'):external('车来了',p.href,'btn small')
 const controls=enabled?btn(city?'换车来了':'换交通在手','boardSource','','','link')+btn(paused?'恢复刷新':'暂停刷新','toggleBoard','','','link'):''
 return `<section id="live-bus" data-place="${p.key}" aria-label="实时站牌">
  <div class="spread board-line"><span>${icon('BusFront',18)} 实时站牌 · ${p.line.id} 线 · 第 ${p.index+1} 站</span>${btn('全线站序','showBusStops','','ChevronRight','link')}</div>
  <div class="arrival-heading"><strong>${esc(p.station)}</strong><span>下一站　${esc(p.line.stops[p.index+1])}</span></div>
  <div data-arrival>${statusBlock(p)}</div>
  <span class="visually-hidden" role="status" aria-atomic="true" data-arrival-note></span>
  <div class="mini-actions board-links${enabled?' online':''}">${official}${enabled?'':external('交通在手',p.line.city,'external')}${btn(saved?'取消常用':'设为常用','pinBoard','','Bookmark','link')}${controls}</div>
  ${enabled&&!paused?`<div data-bus-alert data-state="${watch?.fired?'done':watch?.pref||''}">${reminder(p)}</div>`:''}
  ${note(enabled?(phoneBoard()&&!hubBoards()?'手机直接查看正式站牌，每 20 秒更新。仅在此页打开时查询。':'停留在本页时每 20 秒更新。未提供预计时间时，仅显示站牌状态。'):'可切换上车站，或打开全线站序选站。','fine')}
 </section>`
}
function update(){
 const p=current(),target=$('#live-bus')
 if(target?.dataset.place!==p.key)return
 const box=$('[data-arrival]',target),html=statusBlock(p)
 if(box.innerHTML!==html){
  const before=$('.arrival-time',box)?.textContent
  box.innerHTML=html
  const value=$('.arrival-time',box)
  if(value&&value.textContent!==before)reveal(value)
  const message=value?.textContent||box.textContent,notice=$('[data-arrival-note]',target)
  if(notice.textContent!==message)notice.textContent=message
 }
 const alertBox=$('[data-bus-alert]',target)
 if(alertBox&&alertBox.dataset.state!==(watch?.fired?'done':watch?.pref||'')){
  alertBox.dataset.state=watch?.fired?'done':watch?.pref||''
  alertBox.innerHTML=reminder(p)
 }
}
function plan(ms){
 clearTimeout(timer)
 const remaining=last?.expires-Date.now()
 timer=setTimeout(poll,Math.min(ms,remaining>0?remaining:30000,30000))
 }
function visible(){return rt.view==='campus'&&rt.tab==='bus'&&!document.hidden&&(!phoneBoard()||window.suatBoardShown!==false)&&!!$('#live-bus')}
async function poll(){
 clearTimeout(timer)
 if(!visible()||paused||!((onDevice()&&rt.backend&&rt.boardAvailable)||hubBoards()||phoneBoard()))return
 const p=current()
 if(p.key!==active){if(watch?.key!==p.key)watch=null;active=p.key;last=null;error='';next=0;rev++}
 if(topModal()){if(last&&!recent(p,last))update();plan(3000);return}
 if(busy||next>Date.now()){
  if(last&&!recent(p,last))update()
  plan(busy?750:Math.min(3000,next-Date.now()+20))
  return
 }
 const token=rev
 busy=p.key;next=Date.now()+20000;update()
 // Expiration is independent of network completion. Never hold a stale ETA
 // while a stalled station request is still in flight.
 if(recent(p,last))timer=setTimeout(()=>{if(visible()&&token===rev)update()},Math.max(1,last.expires-Date.now()))
 try{
  const input={line:p.line.id,index:p.index,source:p.source}
  const result=await (onDevice()&&rt.backend&&rt.boardAvailable?api('bus/arrival',input):hubBoards()?hubArrival(input):phoneArrival(input))
  if(token!==rev||p.key!==current().key)return
  if(recent(p,result.board)){last=result.board;error='';alertIfDue(p)}
  else{
    error=result.error||'empty'
    if(['changed','terminal','limited'].includes(error))last=null
    if(result.retry)next=Math.max(Date.now()+900,result.retry)
    if(['browser','offline','terminal'].includes(error))next=Date.now()+300000
  }
 }catch{if(token===rev)error='connection'}
 finally{
  busy='';if(visible()&&!paused){update();plan(token===rev?900:0)}
 }
}
export function mountBus(){
 const p=current(),el=$('#live-bus')
 if(!el||!visible())return
 if(el.dataset.place!==p.key)render()
 else poll()
}
register({
 boardSource:()=>{const {stop,source}=current();rt.boardChoice={stop,source:source==='chelaile'?'jtzs':'chelaile'};paused=false;render()},
 dismissBoardNotice:()=>{watch=null;update()},
 toggleBoard:()=>{watch=null;paused=!paused;clearTimeout(timer);last=null;rev++;error='';next=0;render()},
 async pinBoard(){
  const {line,station}=current()
  const was=db.profile.busStop===station&&db.profile.busLine===line.id
  db.profile.busStop=was?'':station;db.profile.busLine=was?'':line.id
  if(await save('profile'))toast(was?'已取消常用站':'已记住 '+line.id+' 线 '+station)
  render()
 }
},{},{},{
 busNotice:(value)=>{
  if(!alertOptions.some(([id])=>id===value))return
  const p=current()
  watch=value?{key:p.key,pref:value,fired:false}:null
  alertIfDue(p);update()
  if(!watch?.fired)toast(value?'到站提醒已开启，请保持站牌可见。':'已关闭到站提醒。')
  $('#live-bus select[name="busNotice"]')?.focus({preventScroll:true})
 }
})
window.addEventListener('suat-board-focus',()=>{
 if(!visible()){clearTimeout(timer);rev++;last=null;error='';next=0;return}
 update();poll()
})
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTimeout(timer);else if(visible()){update();poll()}})
window.addEventListener('hashchange',()=>{if(!visible()){watch=null;clearTimeout(timer);rev++;last=null;error='';next=0}})

