import {reveal} from './motion.mjs'
import {followsItem,newsDate} from './news-focus.mjs'
import {readingSource} from './mp-issues.mjs'
import {db,rt,save,updateProfile,loadWeather,mark} from './state.mjs'
import {refs,places,guessSpot} from './data.mjs'
import {today,shortDate,fullDate,weekday,relative,timeNow,eventEnd,eventSort,scheduleOn} from './domain.mjs'
import {$,$$,esc,icon,asset,btn,ib,href,more,did,blank,dialog,close,toast,section,panel,note,hint,row,reference,external,mapButton,worldButton,register,render,eventRow,week,chooseDay,dayPager,picks,star,form,check} from './ui.mjs'
import {addBtn,importBtn,openEvent} from './agenda.mjs'
export function weatherLabel(code){
 if(code===0)return ['Sun','晴']
 if(code<=2)return ['CloudSun','多云']
 if(code===3)return ['Cloudy','阴']
 if(code<=48)return ['CloudFog','有雾']
 if(code<=57)return ['CloudDrizzle','小雨']
 if(code<=67)return ['CloudRain','有雨']
 if(code<=77)return ['Snowflake','有雪']
 if(code<=86)return ['CloudRain','阵雨']
 return ['CloudLightning','雷雨']
}
export function weatherChip(){
 const w=rt.weather?.current
 if(!w||!db.profile.weather)return btn('光明主校区','weather','','MapPin','weather')
 const [i,n]=weatherLabel(w.weather_code)
 return `<button type="button" class="weather" ${did('weather')}>${icon(i,21)}<span>${n}</span><b>${Math.round(w.temperature_2m)}°</b><span class="vline"></span><span>光明区</span></button>`
}
const launchers={
 import:['导入课表','CalendarPlus','import','课程'],bus:['校园巴士','BusFront','go','campus/bus'],rooms:['找教室','School','go','study/rooms'],sports:['场馆预约','Volleyball','sports',''],library:['图书馆','BookOpen','facility','mainlib'],print:['自助文印','Printer','service','print'],pickup:['取快递','Package','service','parcel'],
 grades:['查成绩','ChartColumn','go','study/grades'],exams:['考试','GraduationCap','go','study/exams'],timetable:['周课表','CalendarDays','go','study/week'],calendar:['校历','Calendar','term',''],map:['三维校园','Box','world','panorama'],power:['宿舍电费','Zap','service','power'],fix:['报修','Wrench','service','fix'],lunch:['找餐厅','Utensils','eat',''],mail:['校园邮箱','Mail','go','inbox/mail'],professors:['找导师','Users','go','explore/mentors'],fresh:['新生清单','Backpack','go','campus/fresh'],room:['讨论间','Presentation','facility','rooms'],ledger:['记一笔','Wallet','ledger',''],club:['找社团','Users','go','explore/clubs'],board:['同学互助','MessageCircle','go','explore/board'],papers:['查论文','Files','go','explore/papers'],free:['找空档','Timer','findTime',''],tools:['学习工具','Calculator','go','study/tools'],collection:['我的收藏','Bookmark','go','me/saved']
}
function shortcutList(){
 return `<div class="shortcuts">${db.profile.shortcuts.map(k=>{
  const link=launchers[k];if(!link)return ''
  const [name,i,act,d]=link
  return `<button type="button" ${did(act,d)} class="shortcut">${icon(i,22)}<span>${name}</span></button>`
 }).join('')}</div>`
}
export function headline(n,showGroup=true){
 const d=n.event||n.date,seen=db.read.includes('news:'+n.id)
 return `<div class="story-row ${seen?'seen':''}">
 <button class="news-main" type="button" ${did('news',n.id)}>
 <span class="rowtext"><strong>${esc(n.title)}</strong><span class="meta">${showGroup?`<span class="kind">${esc(n.group)}</span>`:''}${esc(n.sourceName.replace(' · ',' / '))}${n.location?'　'+esc(n.location):''}<time>${d?esc(d.replaceAll('-','/')):'日期待核'}</time></span></span>
 <time>${d?esc(d.slice(0,4)===today().slice(0,4)?d.slice(5).replace('-','/'):d.replaceAll('-','/')):'待核日期'}</time></button>${star('news',n.id)}</div>`
}
export function showNews(key){
 const n=rt.feed.find(item=>item.id===key)||db.savedNews.find(item=>item.id===key)
 if(!n)return toast('条目已更新，请返回消息列表。')
 mark('news:'+key)
 for(const el of $$('[data-act="news"]'))if(el.dataset.id===key)el.closest('.story-row')?.classList.add('seen')
 const location=guessSpot(n.location),past=n.event&&n.event<today()
 const own=db.events.find(e=>e.source==='公开消息'&&e.url===n.url)
 dialog(n.group==='简报'?(n.weekly?'学生周报':'学生日报'):n.group+'详情',`<div class="summary-heading">${note(n.sourceName.replace(' · ',' / '))}<h3>${esc(n.title)}</h3></div>
 <dl class="facts">${n.date?`<dt>${n.weekly?'周末日期':'来源日期'}</dt><dd>${esc(fullDate(n.date))}</dd>`:''}
 ${n.event?`<dt>活动时间</dt><dd>${esc(fullDate(n.event))} ${esc(n.time)}${n.end?'–'+esc(n.end):''}${past?'　已过期':''}</dd>`:''}
 ${n.location?`<dt>地点</dt><dd>${esc(n.location)}</dd>`:''}</dl>
 ${n.account?note([readingSource(n),n.accountName?('公众号 '+n.accountName):'',n.timing,n.expires?'简报相关日期 '+n.expires:'',!n.date&&n.observed?'首次收录 '+n.observed+'，发布日期待核':''].filter(Boolean).join('　')):''}
 ${n.url.includes('.siat.ac.cn/')?hint('来自深圳先进院。校外活动、项目或招生安排请向主办方核对资格。'):n.group==='简报'?hint('由万事通团队整理，属于学生信息来源。完整内容和公众号原文可跳转查阅。'):!n.event?note('这里列出原文的公开索引。日期不一定是活动时间或截止时间，请核对原文。'):''}
 <div class="mini-actions">${external(n.group==='简报'?'阅读完整简报':'查看原文',n.url,'btn primary')}${star('news',n.id)}${['科研','机会','活动','讲座'].includes(n.group)?btn('跟进','newsLead',n.id,'Flag'):''}${own?btn('已在日程','event',own.id,'CalendarCheck'):past?'':btn(n.event?'加入日程':'设提醒','newsEvent',key,'CalendarPlus')}${mapButton(location)}${worldButton(location)}</div>
 ${n.originals?.length?`<details><summary>关联的公众号原文（${n.originals.length}）</summary><div class="references">${n.originals.map((u,i)=>external('原文 '+(i+1),u)).join('')}</div></details>`:''}
 ${refs[n.source]?`<div class="references">${reference(n.source,'external','查看来源栏目')}</div>`:''}`)
}
export function interested(n){return followsItem(n,db.profile)}
const emptyDayLabel=d=>d===today()?'今天还没有安排':'这天还没有安排'
function dayList(d,empty){
 const set=scheduleOn(db.events,d),hasCourse=db.events.some(e=>e.kind==='课程')
 if(!set.length&&d===today()){
  const future=db.events.filter(e=>!e.done&&e.date>d&&['考试','课程'].includes(e.kind)).sort(eventSort)
  const first=future[0]
  if(first)return `<div class="day-list">${note('今天暂时没有安排。下一'+(first.kind==='考试'?'场考试':'节课')+'在'+relative(first.date)+'。','fine')}${eventRow(first,true)}${hasCourse?'':importBtn('导入课表','课程','btn')}</div>`
 }
 if(!set.length&&empty?.dataset.course===String(hasCourse)){
  const heading=$('h3',empty),label=emptyDayLabel(d)
  if(heading.textContent!==label){heading.textContent=label;reveal(heading)}
  return null
 }
 if(!set.length)return `<div class="day-empty" data-course="${hasCourse}">
 <div class="day-graphic">${icon('CalendarCheck',30)}</div><div><h3>${emptyDayLabel(d)}</h3>${note(hasCourse?'给自己留点时间，也可以添一条待办。':'导入课程后就能在这里查看。')}</div>${hasCourse?addBtn('添加待办','待办','btn'):importBtn('导入课表','课程','btn')}</div>`
 const active=set.filter(e=>!e.done&&eventEnd(e)>Date.now())
 const next=active.length?active[0]:set[0],i=Math.max(0,set.indexOf(next))
 const rows=set.slice(i,i+3)
 const rest=set.length-rows.length
 return `<div class="day-list">${rows.map(e=>eventRow(e)).join('')}${rest?href('查看当天全部 '+set.length+' 项','study/agenda','List','more'):''}</div>`
}
const scenes=['panorama','library','willow','football','dining','lib-roof','gate','megrez-sky']
const sceneNames={'panorama':'光明主校区','library':'图书馆前坪','willow':'湖心曲桥','football':'足球场入口','dining':'八分饱堂','lib-roof':'图书馆上空','gate':'主校门','megrez-sky':'天权楼'}
function sceneCard(){
 const id=scenes.includes(db.profile.appearance)?db.profile.appearance:scenes[0]
 return `<section class="scenic">
 <img alt="深圳理工大学校园模型，${sceneNames[id]}" src="${asset(id)}" width="1420" height="800" fetchpriority="high">
 <div class="scenic-nav">${ib('上一处校园景观','changeScene','-1','ChevronLeft','photo-control')}${ib('下一处校园景观','changeScene','1','ChevronRight','photo-control')}</div>
 <div class="scenic-caption"><button type="button" class="bare scene-name" ${did('locate',id)}><span>${icon('MapPin',15)}深圳理工大学</span><strong>${sceneNames[id]}</strong></button>${worldButton(id,'三维漫游','btn photo-action')}</div></section>`
}
function todaySide(){
 const n=rt.feed.filter(x=>x.group==='讲座'&&(x.event>today()||x.event===today()&&(!x.end||x.end>timeNow()))&&!db.events.some(e=>e.url===x.url)).sort((a,b)=>(a.event+(a.time||'23:59')).localeCompare(b.event+(b.time||'23:59')))[0]
 const lib=places.find(p=>p.id==='mainlib'),clock=timeNow()
 const bus=db.bus.filter(b=>b.date===today()&&b.times.some(t=>t>=clock)).sort((a,b)=>a.times.find(t=>t>=clock).localeCompare(b.times.find(t=>t>=clock)))[0]
 const pending=db.events.filter(e=>!e.done&&eventEnd(e)>=Date.now()&&['考试','作业','待办','还书','预约'].includes(e.kind)).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start)).slice(0,3)
 const life=panel(section('校园速查',more('全部服务','campus/services')),
 row('主校区图书馆',`常规开放　${lib.hours}`,'facility','mainlib','LibraryBig')+
 row(bus?'校巴 '+bus.line+' 线':'校内环线巴士',bus?'自录发车时间　'+bus.times.find(t=>t>=clock):'瑶光区始发　A 线 / B 线','go','campus/bus','BusFront')+
 row('运动场馆','在体适能查看可约时段','sports','','Volleyball'),'utility-panel')
 const future=pending.length?panel(section('即将到期',more('日程','study/agenda')),pending.map(e=>eventRow(e,true)).join('')):''
 const talk=n?panel(section('近期讲座',more('查看活动','explore/events')),`<button type="button" class="talk" ${did('news',n.id)}><time>${esc(shortDate(n.event))}　${weekday(n.event)}　${esc(n.time)}${n.end?'–'+esc(n.end):''}</time><strong>${esc(n.title)}</strong><span class="meta">${icon('MapPin',15)}${esc(n.location||n.sourceName)}</span></button>`):''
 return future+life+talk
}
function homeFeed(){
 const g=rt.homeGroup
 const arr=rt.feed.filter(n=>g==='关注'?interested(n):g==='校园'?['校园','科研','通知'].includes(n.group)&&!n.url.includes('.siat.ac.cn/'):n.group===g).slice(0,5)
 return panel(section('校园动态',more('消息中心','inbox/news')),
 picks(['校园','通知','简报','关注'],g,'homeGroup','feed-switch')+
 (arr.length?arr.map(n=>headline(n,false)).join(''):g==='关注'?blank('还没有匹配的消息','选择学院、活动类型或关键词来关注。',btn('管理关注','interests','','SlidersHorizontal'),'Bookmark'):blank('暂无'+(g==='校园'?'校园动态':g),'下一次更新后再来查看。',more('查看全部消息','inbox/news'),'Newspaper')),'feed')
}
const dateLabel=d=>weekday(d).replace('周','星期')+'<span class="date-spacer"></span>'+(d===today()?'':d.slice(0,4)+'年')
export function changeHomeDate(){
 const card=$('.agenda-card'),date=rt.date
 if(!card)return false
 $('.today-heading h1').textContent=shortDate(date)
 $('.today-heading>span').innerHTML=dateLabel(date)
 chooseDay(card,date)
 const body=$('.day-content',card)
 const html=dayList(date,$('.day-empty',body))
 if(html!==null){body.innerHTML=html;reveal(body)}
 return true
}
export function home(){
 const d=rt.date
 return `<div class="overview" id="home"><div class="today-heading"><h1>${shortDate(d)}</h1><span>${dateLabel(d)}</span></div><div id="weather-chip">${weatherChip()}</div></div>
 <div class="home-top">
  <section class="agenda-card">
   <div class="agenda-top"><div class="agenda-title">${href('我的日程','study/agenda','','bare') }${dayPager(d)}</div>${addBtn('新建','待办','btn primary small')}</div>
   ${week(d)}<div class="day-content" aria-live="polite">${dayList(d)}</div>
  </section>
  <div id="scenic">${sceneCard()}</div>
 </div>
 <nav class="quickbar" aria-label="常用功能">${shortcutList()}${ib('编辑常用功能','shortcuts','','SlidersHorizontal')}</nav>
 <div class="home-flow"><div>${homeFeed()}</div><aside class="stack">${todaySide()}</aside></div>`
}
function weather(){
 const w=rt.weather
 let content=''
 if(w){
   const cur=w.current,days=w.daily
   content=section(weatherLabel(cur.weather_code)[1]+'　'+Math.round(cur.temperature_2m)+'°C')+note('湿度 '+cur.relative_humidity_2m+'%　风速 '+cur.wind_speed_10m+' km/h')+
   `<div class="forecast">${days.time.map((d,i)=>{const [ico,name]=weatherLabel(days.weather_code[i]);return `<div><span>${relative(d)}</span><span>${icon(ico,20)} ${name}</span><span>${Math.round(days.temperature_2m_min[i])}° – ${Math.round(days.temperature_2m_max[i])}°</span><small>降雨 ${days.precipitation_probability_max[i]??'—'}%</small></div>`}).join('')}</div>`+note('模型时间 '+String(cur.time).replace('T',' ')+'，预报基于深理工站附近网格，未使用设备定位。','fine')
 }else content=hint(rt.backend?'当前没有气象数据，可尝试刷新。':'离线模式可打开深圳气象局查预报。')
 dialog('光明区天气',content+`<div class="mini-actions">${rt.backend?btn('刷新预报','weatherReload','','RefreshCw'):''}${reference('meteo')}${reference('weather')}</div>`)
}
register({
 news:showNews,
 newsEvent:key=>{const n=rt.feed.find(x=>x.id===key)||db.savedNews.find(x=>x.id===key);if(n)openEvent({title:n.title,kind:n.group==='讲座'?'讲座':n.event?'活动':'待办',date:newsDate(n)?.day||today(),start:n.time||'',end:n.end||'',location:n.location,source:'公开消息',url:n.url,note:n.sourceName+(n.event?'':n.expires?'，简报相关日期，提交前请核对原文时间':'，请按原文核对截止时间')})},
 homeGroup:key=>{rt.homeGroup=key;render()},
 changeScene:step=>{
  db.profile.appearance=scenes[(scenes.indexOf(db.profile.appearance)+Number(step)+scenes.length)%scenes.length];save('profile')
  const el=$('#scenic');el.innerHTML=sceneCard()
  $('[data-id="'+step+'"]',el)?.focus({preventScroll:true})
 },
 weather,weatherReload:async()=>{await loadWeather(true);close();weather()},
 shortcuts:()=>dialog('编辑常用功能',note('选择 4 至 8 个常用入口，排列按选择顺序。')+form('shortcuts',Object.entries(launchers).sort(([a],[b])=>(db.profile.shortcuts.includes(a)?db.profile.shortcuts.indexOf(a):99)-(db.profile.shortcuts.includes(b)?db.profile.shortcuts.indexOf(b):99)).map(([key,[name,i]])=>check('quick',name,db.profile.shortcuts.includes(key),key)).join(''),'保存常用入口'))
},{
 shortcuts:async(v,f,data)=>{
  const keys=data.getAll('quick')
  if(keys.length<4||keys.length>8)throw new Error('请选择 4 至 8 个入口。')
  await updateProfile({shortcuts:keys});close();render()
 }
})
