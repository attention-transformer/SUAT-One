import {reveal} from './motion.mjs'
import {refreshStatus} from './source-status.mjs'
import {hasUnread} from './mail-index.mjs'
import {anyDraft} from './drafts.mjs'
import {db,rt,load,initSync,save,refresh} from './state.mjs'
import {$,$$,esc,icon,btn,ib,href,did,dialog,toast,closeAll,topModal,go,render,wire,register,mount,handlers,note,blank} from './ui.mjs'
import {today,validDate,eventStart,timeNow,when} from './domain.mjs'
import {browserTip} from './alarm-ui.mjs'
import {launchPhone} from './mobile-shell.mjs'
import {startDevices} from './sync-manager.mjs'
import {home,weatherChip,changeHomeDate} from './home.mjs'
import {study,changeStudyDate} from './agenda.mjs'
import {pages,tabMap} from './pages.mjs'
const menus=[['home','今天','House'],['study','学业','BookOpen'],['campus','校园','Building2'],['map','地图','Map'],['explore','探索','Compass'],['inbox','消息','Mail']]
const labels={...Object.fromEntries(menus.map(([key,text])=>[key,text])),me:'我的'}
const titles={home:'今天',study:'学业',campus:'校园服务',map:'校园地图',explore:'校园探索',inbox:'消息中心',me:'个人设置'}
function header(){
 if(window.SUAT_NATIVE&&rt.view!=='home')return ''
 const name=db.profile.name||'我的'
 const unread=hasUnread()
 return `<div class="wrap topbar"><a href="#home" class="brand" aria-label="深理日常 首页">
 <svg width="36" height="36" viewBox="0 0 40 40" aria-hidden="true"><path d="M2 21 20 3l18 18v8L20 11 2 29Z" fill="currentColor"/><path d="M6 33 20 19l14 14h-9l-5-5-5 5Z" fill="currentColor"/></svg>
 <span>深理日常</span></a>
 <nav aria-label="主导航">${menus.map(([key,text,i])=>`<a href="#${key}" class="navlink" ${rt.view===key?'aria-current="page"':''}>${icon(i,21)}<span>${text}</span>${key==='inbox'&&unread?'<i class="unread" aria-label="有未读邮件"></i>':''}</a>`).join('')}</nav>
 <div class="top-actions"><button class="palette" type="button" ${did('search')} aria-label="搜索日程、地点和校园信息" aria-keyshortcuts="Control+K Meta+K">${icon('Search',18)}<span>搜索校园</span><kbd>${navigator.platform.includes('Mac')?'⌘ K':'Ctrl K'}</kbd></button>
 ${ib('我的收藏','go','me/saved','Bookmark','top-save')}
 <a class="avatar" href="#me" title="${esc(name)}与设置" aria-label="我的与设置" ${rt.view==='me'?'aria-current="page"':''}>${db.profile.name?esc(Array.from(db.profile.name)[0]):icon('UserRound',20)}</a></div></div>`
}
let headerIdentity=''
function updateShell(){
 const host=$('#header')
 const identity=JSON.stringify([db.profile.name,!!window.SUAT_NATIVE&&rt.view!=='home'])
 if(headerIdentity!==identity){
  headerIdentity=identity
  host.innerHTML=header()
  host.hidden=!host.firstElementChild
 }
 if(!$('#footer').firstElementChild)$('#footer').innerHTML=footer()
 if(host.hidden)return
 for(const link of $$('.navlink,.avatar',host)){
  if(link.hash==='#'+rt.view){
   if(!link.hasAttribute('aria-current'))link.setAttribute('aria-current','page')
  }else link.removeAttribute('aria-current')
 }
 const inbox=$('a[href="#inbox"]',host),badge=$('.unread',inbox)
 if(!hasUnread())badge?.remove()
 else if(!badge)inbox.insertAdjacentHTML('beforeend','<i class="unread" aria-label="有未读邮件"></i>')
}
function footer(){
 return `<span>深理日常 <span lang="en">SUAT One</span></span><div>${href('数据与来源','me/sources')}${href('设置与备份','me/settings')}${btn('使用说明','help','','','link')}</div>`
}
let currentHash='#home'
function route(){
 if(anyDraft()){
  const destination=location.hash||'#home'
  history.replaceState(null,'',currentHash)
  if(destination!==currentHash)go(destination)
  return
 }
 const raw=location.hash.slice(1).split('?')
 const arr=raw[0].split('/')
 if(arr[0]==='main')return
 const view=Object.hasOwn(labels,arr[0])?arr[0]:'home',choices=tabMap[view]||[]
 closeAll()
 rt.prev=rt.view;rt.view=view
 rt.tab=choices.includes(arr[1])?arr[1]:choices[0]||''
 rt.params=Object.fromEntries(new URLSearchParams(raw[1]||''))
 if(validDate(rt.params.date))rt.date=rt.params.date
 if(rt.view==='home'&&rt.prev!=='home'&&!rt.params.date)rt.date=today()
 rt.page=1;rt.query='';rt.newsLimit=25
 paint({scroll:true,route:true})
 if(['education','accounts','imap'].includes(rt.params.link)){
  history.replaceState(null,'','#'+raw[0])
  if(rt.params.link==='education')handlers.education?.()
  else if(rt.params.link==='imap')handlers.imapDialog?.(rt.params.method).catch(e=>toast(e.message))
  else handlers.matrix?.()
  delete rt.params.link
 }
 currentHash=location.hash||'#home'
}
function paint(opts={}){
 if(opts.previousDate){
  if(rt.view==='home'&&changeHomeDate())return
  if(rt.view==='study'&&changeStudyDate(opts.previousDate))return
 }
 const old=document.activeElement,oldMain=$('#main')
 const field=old?.name,focus=old?.dataset?.act,key=old?.dataset?.id,fromMain=oldMain.contains(old)
 const selection=field&&typeof old.selectionStart==='number'?[old.selectionStart,old.selectionEnd]:null
 const subScroll=$('.subnav')?.scrollLeft||0
 const main=oldMain
 document.documentElement.dataset.theme=db.profile.theme||'light'
 document.body.dataset.view=rt.view
 document.body.classList.toggle('dense',db.profile.compact)
 document.title=titles[rt.view]+' · 深理日常'
 updateShell()
 const screen=rt.view==='home'?home:rt.view==='study'?()=>study(pages.study):pages[rt.view]
 main.innerHTML=screen()
 refreshStatus()
 mount[rt.view]?.(opts)
 if(opts.route&&rt.ready&&rt.view!=='map')reveal($('.subnav',main)?.nextElementSibling||main.firstElementChild)
 const nav=$('.subnav')
 if(opts.scroll){
  window.scrollTo({top:0,behavior:'instant'})
  if(nav){const c=$('[aria-current]',nav);if(c)nav.scrollLeft=c.offsetLeft-nav.offsetLeft-(nav.clientWidth-c.clientWidth)/2}
 }else if(nav)nav.scrollLeft=subScroll
 if(!topModal()&&!opts.route&&fromMain){
   const el=field?$$('[name]',main).find(e=>e.name===field):focus?$$('[data-act]',main).find(e=>e.dataset.act===focus&&e.dataset.id===key):null
   if(el){el.focus({preventScroll:true});if(selection)try{el.setSelectionRange(...selection)}catch{}}
 }else if(opts.route&&rt.ready)main.focus({preventScroll:true})
}
async function boot(){
 wire()
 await load()
 window.addEventListener('hashchange',route)
 window.addEventListener('suat-render',e=>paint(e.detail))
 // If a message arrives during a search or a dialog, refresh the list once editing ends.
 let mailQueued=false
 const finishEdit=()=>{
   if(!mailQueued)return
   requestAnimationFrame(()=>{
     if(!mailQueued||topModal()||document.activeElement?.matches('input,textarea,select'))return
     mailQueued=false
     if(rt.view==='inbox'&&['mail','todos'].includes(rt.tab))paint()
   })
 }
 document.addEventListener('close',finishEdit,true)
 document.addEventListener('focusout',finishEdit)
 window.addEventListener('suat-data',e=>{
   if(rt.ready&&e.detail!=='progress')refreshStatus()
   if(e.detail==='sources')return
   if(e.detail==='weather'){const box=$('#weather-chip');if(box)box.innerHTML=weatherChip();return}
   if(e.detail==='progress'){const box=$('#progress');if(box)box.textContent=rt.feedInfo.progress+' / '+(rt.feedInfo.progressTotal||rt.feedInfo.count);return}
   if(!rt.ready)return
   if(['mail','connect','sync'].includes(e.detail))updateShell()
   const editing=document.activeElement?.matches('input,textarea,select')||topModal()
   const initial=e.detail==='connect'||e.detail==='offline'
   if(e.detail==='shared'){if(!editing&&!['map'].includes(rt.view))paint();return}
   const changed=e.detail==='sync'||e.detail==='mail'
   if((e.detail==='mail'||initial)&&rt.view==='inbox')mailQueued=!!editing
   const active=initial&&rt.view==='campus'&&rt.tab==='bus'||['home','inbox'].includes(rt.view)||rt.view==='explore'&&['events','labs','papers'].includes(rt.tab)||rt.view==='me'&&['sources','settings'].includes(rt.tab)
   if(!editing&&active&&(initial||changed&&!(rt.view==='explore'&&rt.tab==='papers')))paint()
   else if(handlers.statusChanged)handlers.statusChanged()
 })
 document.addEventListener('keydown',e=>{
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){
    e.preventDefault()
    if(!topModal())handlers.search?.()
  }
  if(e.key==='/'&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!topModal()&&!e.target.closest('input,textarea,select,[contenteditable]')){e.preventDefault();handlers.search?.()}
 })
 route();rt.ready=true;initSync();startDevices();launchPhone()
 if(rt.view==='inbox'&&rt.tab==='mail'&&rt.params?.connect==='1'){
   history.replaceState(null,'','#inbox/mail')
   handlers.connection()
 }
 if(location.hash==='#main'){history.replaceState(null,'','#home');route()}
 setInterval(remind,30000);remind()
 if(window.SUAT_NATIVE){rt.offlineHint='校园资料随应用安装，可离线查看。'}
 else if(window.SUAT_PWA){
   navigator.serviceWorker?.addEventListener('message',event=>{
     if(event.data?.type==='suat-open-agenda'&&!topModal())go('study/agenda')
   })
   const update=(note)=>{rt.offlineHint=note;const box=$('#pwa-ready');if(box)box.textContent=note}
   if(!('serviceWorker' in navigator)||!window.isSecureContext)update('请通过 HTTPS 打开，才能离线使用。')
   else navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>{
     const worker=reg.installing
     if(worker)worker.addEventListener('statechange',()=>{if(worker.state==='redundant'&&!reg.active)update('离线资源未能完整保存，请联网后刷新。')})
     return navigator.serviceWorker.ready
   }).then(()=>update('公开资料已缓存，可离线打开。可从浏览器菜单添加到主屏幕。')).catch(()=>update('离线缓存未启用，请联网使用。'))
 }
}
function remind(){
 const t=today(),now=Date.now()
 if(t!==rt.prevDay){
  if(rt.date===rt.prevDay)rt.date=t
  rt.prevDay=t;if(!topModal()&&rt.view==='home')paint()
 }
 const due=db.events.filter(e=>{
   if(e.done||e.lead<0||!e.start)return false
   const target=eventStart(e)-e.lead*60000
   return target<=now&&now-target<120000&&!db.notified.includes(e.id+'/'+target)
 })
 if(due.length){
  const text=due.length===1?due[0].title+'　'+due[0].start:'有 '+due.length+' 项日程提醒'
  toast(text,'',{act:'event',id:due[0].id,text:'查看'})
  browserTip(text)
  db.notified=[...due.map(e=>e.id+'/'+(eventStart(e)-e.lead*60000)),...db.notified].slice(0,2000);save('notified')
 }
}
boot().catch(error=>{console.error(error);$('#main').innerHTML=blank('未能载入深理日常','请确认已完整解压并使用新版浏览器打开。',btn('重新载入','reload','','RefreshCw'),'TriangleAlert')})
register({reload:()=>location.reload()})
