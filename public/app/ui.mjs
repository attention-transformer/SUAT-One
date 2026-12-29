import {releaseSheet,busyAfter} from './motion.mjs'
import {anyDraft,hasDraft,watchDrafts} from './drafts.mjs'
import icons from '../assets/icons.json' with {type:'json'}
import {db,rt,checkpoint,commit,toggle,fav,retryStorage} from './state.mjs'
import {refs,colors,spotById,building} from './data.mjs'
import {today,weekday,dayIndex,weekStart,shortDate,plus,eventTime,eventEnd,eventStart,relative,scheduleOn,validDate} from './domain.mjs'
export const $=(sel,root=document)=>root.querySelector(sel)
export const $$=(sel,root=document)=>Array.from(root.querySelectorAll(sel))
export const esc=x=>String(x??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))
export const attr=esc
export const icon=(name,size=18,cls='')=>name?`<svg class="icon ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]||icons.Circle}</svg>`:''
export const asset=name=>window.SUAT_ASSETS?.[name]||'./assets/'+encodeURIComponent(name)+'.webp'
export const did=(act,id='')=>`data-act="${esc(act)}" data-id="${esc(id)}"`
export const btn=(text,act,id='',ico='',cls='btn',attrs='')=>`<button type="button" class="${cls}" ${did(act,id)} ${attrs}>${icon(ico)}${esc(text)}</button>`
export const ib=(label,act,id,ico,cls='',attrs='')=>`<button type="button" class="ib ${cls}" ${did(act,id)} aria-label="${esc(label)}" title="${esc(label)}" ${attrs}>${icon(ico,19)}</button>`
export const href=(name,path,ico='',cls='link',extra='')=>`<a href="#${esc(path)}" class="${cls}" ${extra}>${icon(ico)}${esc(name)}</a>`
export const more=(text,path)=>`<a class="more" href="#${esc(path)}">${esc(text)}${icon('ChevronRight',16)}</a>`
export const safeURL=value=>{
 try{const url=new URL(value);if(['https:','http:'].includes(url.protocol)&&!url.username&&!url.password)return url.href}catch{}
 return ''
}
export const external=(label,url,cls='external',ico='ArrowUpRight')=>safeURL(url)?`<a class="${cls}" href="${esc(safeURL(url))}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${esc(label)}${icon(ico,16)}<span class="visually-hidden">在新标签页打开</span></a>`:''
export const reference=(id,cls='external',label)=>refs[id]?external(label||refs[id].title,refs[id].url,cls):''
export const refsList=ids=>`<div class="references">${ids.map(id=>reference(id)).join('')}</div>`
export const status=(s,t='')=>`<span class="tag ${t}">${esc(s)}</span>`
export const hint=(text,ico='Info',cls='')=>`<div class="hint ${cls}">${icon(ico,17)}<span>${esc(text)}</span></div>`
export const note=(text,cls='')=>`<p class="muted ${cls}">${esc(text)}</p>`
export const field=(label,control,cls='',helper='')=>`<label class="field ${cls}"><span>${esc(label)}</span>${control}${helper?`<small>${esc(helper)}</small>`:''}</label>`
export const input=(name,value='',type='text',more='')=>`<input type="${type}" name="${esc(name)}" value="${esc(value)}" ${more}>`
export const area=(name,value='',more='')=>`<textarea name="${esc(name)}" rows="3" ${more}>${esc(value)}</textarea>`
export const options=(list,chosen)=>list.map(row=>{const [k,v]=Array.isArray(row)?row:[row,row];return `<option value="${esc(k)}" ${String(chosen)===String(k)?'selected':''}>${esc(v)}</option>`}).join('')
export const select=(name,list,chosen,attrs='')=>`<select name="${esc(name)}" ${attrs}>${options(list,chosen)}</select>`
export const check=(name,title,checked=false,val='yes',more='')=>`<label class="check"><input type="checkbox" name="${esc(name)}" value="${esc(val)}" ${checked?'checked':''} ${more}><span>${esc(title)}</span></label>`
export const search=(name,label,value='',attrs='')=>`<label class="searchfield">${icon('Search',18)}<input type="search" placeholder="${esc(label)}" aria-label="${esc(label)}" name="${esc(name)}" value="${esc(value)}" autocapitalize="off" autocomplete="off" ${attrs}></label>`
export function picks(list,value,action,cls='picks'){
 return `<div class="${cls}">${list.map(d=>{
  const [id,name]=Array.isArray(d)?d:[d,d]
  return btn(name,action,id,'','pick',`aria-pressed="${id===value}"`)
 }).join('')}</div>`
}
const shortTitles={campus:'办事 设施 校巴 手册 新生 生活',study:'日程 课表 考试 成绩 教室 培养 工具',explore:'活动 导师 论文 科研 社团 互助 跟进',inbox:'消息 简报 邮箱 待办 关注'}
export const subnav=(view,arr)=>`<nav class="subnav" aria-label="本页功能">${arr.map(([key,text,i],index)=>{
 const short=shortTitles[view]?.split(' ')[index]||text
 return `<a href="#${esc(view+'/'+key)}" class="tab" ${rt.tab===key?'aria-current="page"':''} aria-label="${esc(text)}">${icon(i)}<span class="tab-wide">${esc(text)}</span><span class="tab-mobile">${esc(short)}</span></a>`
}).join('')}</nav>`
export const titlebar=(name,actions='',sub='')=>`<div class="page-heading titlebar"><div><h1>${esc(name)}</h1>${sub?note(sub):''}</div><div class="acts">${actions}</div></div>`
export const section=(name,actions='',level='h2')=>`<div class="section"><${level}>${esc(name)}</${level}><div class="acts">${actions}</div></div>`
export const blank=(heading,text='',action='',ico='CalendarDays')=>`<div class="blank">${icon(ico,30)}<h3>${esc(heading)}</h3>${text?note(text):''}${action?`<div class="acts">${action}</div>`:''}</div>`
// Filtering should leave the live input, selection, and surrounding content alone.
// Names identify the parts owned by the current page, never user-supplied selectors.
export function resultBlocks(parts,update){
 const html={}
 for(const [name,value] of Object.entries(parts)){
  if(!update)html[name]='<div data-results="'+name+'">'+value+'</div>'
  else{
   const host=$('#main [data-results="'+name+'"]')
   if(host)host.innerHTML=value
  }
 }
 return html
}
export const panel=(head,body,cls='')=>`<section class="panel ${cls}">${head}${body}</section>`
export const row=(title,detail,action,id,ico='',suffix='',cls='')=>`<button type="button" class="row ${cls}" ${did(action,id)}>${icon(ico,21)}<span class="rowtext"><strong>${esc(title)}</strong>${detail?`<span class="meta">${esc(detail)}</span>`:''}</span>${suffix||icon('ChevronRight',17)}</button>`
export const submit=(label='保存',ico='Check')=>`<button type="submit" class="btn primary">${icon(ico)}${esc(label)}</button>`
export const form=(id,html,send='保存',extras='',attrs='')=>`<form data-form="${id}" ${attrs}><div class="fields">${html}</div><div class="error" role="alert" hidden></div><div class="formend">${extras}${send?submit(send):''}</div></form>`
export const star=(type,id)=>{
 const yes=fav(type,id)
 return ib(yes?'取消收藏':'收藏','star',type+':'+id,'Bookmark',yes?'marked':'',`aria-pressed="${yes}"`)
}
export const mapButton=(id,label='地图定位',cls='btn')=>spotById[id]?btn(label,'locate',id,'MapPin',cls):''
export const worldButton=(id,label='三维漫游',cls='btn')=>spotById[id]?btn(label,'world',id,'Box',cls):''
export function week(d,act='day'){
 const mon=weekStart(d),now=today()
 let buttons='',ink=''
 for(let i=0;i<7;i++){
  const date=plus(mon,i),isToday=now===date,active=d===date,count=scheduleOn(db.events,date).length
  const label=weekday(date)
  const glyph=`<span>${isToday?'今天':label.slice(1)}</span><b>${Number(date.slice(8))}</b><i class="${count?'dot':''}"></i>`
  buttons+=`<button type="button" class="day date-type ${isToday?'today':''} ${active?'selected':''}" ${did(act,date)} aria-pressed="${active}" aria-label="${date} ${label}，${count} 项日程">${glyph}</button>`
  ink+='<span class="date-type">'+glyph+'</span>'
 }
 // The clipped copy changes glyph contrast exactly under the moving selection.
 return `<div class="week" style="--day-index:${dayIndex(d)}">${buttons}<div class="week-ink" inert aria-hidden="true">${ink}</div></div>`
}
export function chooseDay(root,date){
 const strip=$('.week',root)
 if(!strip)return
 const days=$$('.day',strip),picked=days.find(el=>el.dataset.id===date)
 if(!picked)strip.outerHTML=week(date)
 else{
  strip.style.setProperty('--day-index',dayIndex(date))
  for(const el of days){
   const active=el===picked
   if(el.classList.contains('selected')===active)continue
   el.classList.toggle('selected',active)
   el.setAttribute('aria-pressed',String(active))
  }
 }
 const now=$('.pager [data-act=day]',root)
 if(now)now.disabled=date===today()
}
export const dayPager=(d,showDate=false)=>`<div class="pager">${ib('上一周','week','-7','ChevronLeft')}${showDate?`<label class="date-pick">${esc(shortDate(d))}${icon('ChevronDown',13)}<input type="date" value="${d}" name="datepick" aria-label="选择日期"></label>`:''}${btn('今天','day',today(),'','link',d===today()?'disabled':'')}${ib('下一周','week','7','ChevronRight')}</div>`
export function eventRow(e,showDay=false,extras=''){
 const done=e.done,live=!done&&eventStart(e)<=Date.now()&&eventEnd(e)>Date.now()&&e.start,past=!done&&eventEnd(e)<=Date.now(),todo=['待办','作业','还书'].includes(e.kind)
 const label=e.location||e.teacher||e.note?.split('\n')[0]
 const tone=colors[e.kind]||'slate'
 return `<div class="eventrow ${done?'isdone':''} ${live?'live':''} ${past&&!todo?'past':''}">
 <button type="button" class="event-main" ${did('event',e.id)}><span class="time"><b>${showDay?esc(relative(e.date)):esc(e.start||'全天')}</b><small>${showDay?esc(eventTime(e)):esc(e.end||'')}</small></span>
 <i class="bullet ${tone}"></i><span class="rowtext"><strong>${esc(e.title)}</strong><span class="meta">${esc(e.kind)}${e.seat?'　座位 '+esc(e.seat):''}${label?'　'+esc(label):''}</span></span></button>
 ${live?status('进行中','jade'):past&&todo?status('已逾期','red'):''}
 ${extras}${todo?ib(done?'标记未完成':'完成','finish',e.id,done?'CircleCheck':'Circle',done?'marked':''):spotById[e.place]?ib('查看'+building(e.place),'locate',e.place,'MapPin'):ib('查看详情','event',e.id,'ChevronRight')}</div>`
}
let toastTimer
export function toast(text,kind='',action){
 const el=$('#announcer');clearTimeout(toastTimer)
 if(rt.mode==='临时会话'&&rt.storageError&&/^已|已保存|已更新/.test(text))text+='（仅当前页面）'
 const container=topModal()||document.body;if(el.parentElement!==container)container.append(el)
 el.className='active '+kind
 el.innerHTML=`<span>${esc(text)}</span>${action?btn(action.text,action.act,action.id,'','link'):''}`
 toastTimer=setTimeout(()=>{
  el.className=''
  toastTimer=setTimeout(()=>{el.textContent=''},120)
 },action?8000:3600)
}
export function undoNotice(message,restore){
 toast(message,'',{text:'撤销',act:'undoLocal'})
 $('#announcer [data-act=undoLocal]').restore=restore
}
export function showError(error,form){
 const message=error?.message||String(error)
 if(form&&$('.error',form)){const el=$('.error',form);el.hidden=false;el.textContent=message;el.scrollIntoView({block:'nearest'})}
 else toast(message,'error-toast')
}
let serial=0
export const topModal=()=>$$('dialog[open]').at(-1)
export const close=()=>topModal()?.close()
export function closeAll(){for(const d of $$('dialog[open]').reverse())d.close()}
export async function dismissDialogs(all=false){
 const sheet=topModal()
 if(!sheet)return true
 if(sheet.hasAttribute('data-discard')){if(!all)sheet.close();return false}
 if(all?anyDraft():hasDraft(sheet)){
  const choice=ask('放弃未保存的修改？','取消可继续编辑，已保存的记录不会受影响。','放弃修改',true)
  topModal().setAttribute('data-discard','')
  const ok=await choice
  if(!ok||topModal()!==sheet)return false
 }
 if(all)closeAll()
 else close()
 return true
}
export function dialog(title,body,cls='',hooks={}){
 const el=document.createElement('dialog'),uid='dialog-title-'+(++serial),trigger=document.activeElement
 el.setAttribute('aria-labelledby',uid)
 el.className=cls
 el.innerHTML=`<div class="dialog-head"><h2 id="${uid}">${esc(title)}</h2>${ib('关闭','close','','X')}</div><div class="dialog-body">${body}</div>`
 $('#dialogs').append(el)
 let backdrop=false
 el.addEventListener('pointerdown',e=>backdrop=e.target===el)
 el.addEventListener('click',e=>{if(e.target===el&&backdrop&&el===topModal())dismissDialogs()})
 el.addEventListener('cancel',e=>{e.preventDefault();if(el===topModal())dismissDialogs()})
 el.addEventListener('close',()=>{
  const notice=$('#announcer',el);if(notice)(topModal()||document.body).append(notice)
  releaseSheet(el);hooks.done?.()
  if(!topModal())document.body.classList.remove('locked')
  if(trigger?.isConnected&&(!topModal()||topModal().contains(trigger)))trigger.focus({preventScroll:true})
 })
 document.body.classList.add('locked');el.showModal();watchDrafts(el)
 const focus=$('[autofocus]',el)||$('.dialog-head button',el)
 focus?.focus({preventScroll:true})
 return el
}
export function ask(title,message,label='继续',danger=false){
 return new Promise(resolve=>{
  let yes=false
  const el=dialog(title,`<p>${esc(message)}</p><div class="formend">${btn('取消','close')}<button type="button" class="btn ${danger?'danger':'primary'}" data-yes>${esc(label)}</button></div>`,'compact',{done:()=>resolve(yes)})
  $('[data-yes]',el).onclick=()=>{yes=true;el.close()}
 })
}
export function download(name,body,type='text/plain;charset=utf-8'){
 const blob=body instanceof Blob?body:new Blob([body],{type})
 if(window.SUAT_NATIVE&&window.DailyChannel)return import('./mobile-shell.mjs').then(m=>m.sendDocument(name,blob))
 const url=URL.createObjectURL(blob),a=document.createElement('a')
 a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000)
}
export async function copy(text){
 try{await navigator.clipboard.writeText(text);toast('已复制到剪贴板')}
 catch{const el=dialog('复制内容',area('copy',text,'readonly'));$('textarea',el).select()}
}
export async function go(path){
 if(anyDraft()&&!await dismissDialogs(true))return false
 closeAll()
 const hash='#'+path.replace(/^#/,'')
 if(location.hash===hash)window.dispatchEvent(new HashChangeEvent('hashchange'))
 else location.hash=hash
 return true
}
export const render=(opts={})=>window.dispatchEvent(new CustomEvent('suat-render',{detail:opts}))
export const emit=(type,id='',data)=>window.dispatchEvent(new CustomEvent('suat-action',{detail:{type,id,data}}))
export const handlers=Object.create(null),forms=Object.create(null),inputs=Object.create(null),changes=Object.create(null),mount=Object.create(null)
export const register=(h={},f={},i={},c={})=>{
 for(const [dest,obj] of [[handlers,h],[forms,f],[inputs,i],[changes,c]])for(const [key,val] of Object.entries(obj)){if(dest[key])throw Error('Action already registered '+key);dest[key]=val}
}
function warnBeforeLeave(e){
 if(!rt.storageError)return
 e.preventDefault();e.returnValue=true
}
function storageAlert(){
 const el=$('#storage-alert'),temporary=rt.mode==='临时会话'
 el.hidden=!temporary&&!rt.storageError
 window.removeEventListener('beforeunload',warnBeforeLeave)
 if(rt.storageError)window.addEventListener('beforeunload',warnBeforeLeave)
 if(el.hidden){el.replaceChildren();return}
 el.innerHTML=`<div class="hint warn"><span>${temporary?'当前浏览器未开放存储，关闭或刷新前请先导出备份。':rt.storageConflict?'另一标签页已保存同类记录。请先备份当前页面，再选择保留哪一份。':'有更改未保存。请先导出备份，腾出空间后再试。'}</span><div>${btn('导出备份','backup','','Download','btn small')}${temporary?'':btn(rt.storageConflict?'处理冲突':'重试保存','retryStorage','','RefreshCw','btn small')}</div></div>`
}
export function wire(){
 const invoke=async(fn,args,el)=>{try{await fn?.(...args)}catch(e){if(e?.name!=='Error')console.error(e?.name||'Action failed');showError(e,el)}}
 window.addEventListener('suat-action',e=>invoke(handlers[e.detail.type],[e.detail.id,null,e.detail.data]))
 document.addEventListener('click',e=>{
   const b=e.target.closest('[data-act]')
   if(b&&!b.disabled){
    const name=b.dataset.act
    if(handlers[name]){e.preventDefault();invoke(handlers[name],[b.dataset.id||'',b,undefined,e])}
   }
   const a=e.target.closest('a[href^="#"]')
   if(a){if(a.hash==='#main'){e.preventDefault();$('#main').focus()}else if(anyDraft()){e.preventDefault();go(a.hash)}else closeAll()}
 })
 document.addEventListener('submit',async e=>{
  const f=e.target
  if(!f.matches('form[data-form]'))return
  e.preventDefault()
  const fn=forms[f.dataset.form]
  if(!fn||f.dataset.busy)return
  f.dataset.busy='yes'
  const error=$('.error',f);if(error)error.hidden=true
  const data=new FormData(f),v=Object.fromEntries(data.entries())
  const s=e.submitter;if(s)s.disabled=true
  const ready=busyAfter(s)
  try{await invoke(fn,[v,f,data],f)}
  finally{ready();delete f.dataset.busy;if(s)s.disabled=false}
 })
 const composing=new WeakSet(),completed=new WeakMap()
 document.addEventListener('compositionstart',e=>composing.add(e.target))
 const update=(el,fn,e)=>{if(typeof fn==='function')invoke(fn,[el.value,el,e],el.form)}
 document.addEventListener('compositionend',e=>{
  const el=e.target
  composing.delete(el)
  completed.set(el,el.value)
  update(el,inputs[el.name],e)
  setTimeout(()=>completed.delete(el),0)
 })
 for(const [name,set] of [['change',changes],['input',inputs]])document.addEventListener(name,e=>{
  const el=e.target
  if(name==='input'&&(e.isComposing||composing.has(el)||completed.has(el)&&completed.get(el)===el.value))return
  completed.delete(el)
  update(el,set[el.name],e)
 })
 window.addEventListener('suat-storage',e=>{
  if(e.detail.error||e.detail.recovered)storageAlert()
  if(e.detail.error){
   const alert=$('#storage-alert')
   if(alert.hidden||alert.getBoundingClientRect().top<$('#header').getBoundingClientRect().bottom-1)
    toast(e.detail.error,'error-toast')
  }
  else if(e.detail.changed&&!topModal()&&!document.activeElement?.matches('input,textarea,select'))render()
 })
}
register({
 close:()=>dismissDialogs(),go,
 retryStorage:async()=>{
  const overwrite=!!rt.storageConflict
  if(overwrite&&!await ask('要保存当前页面的版本吗？','保存会替换其他标签页写入的同类记录。若希望保留另一版本，请取消，先导出本页备份，再刷新。','替换并保存',true))return
  if(await retryStorage(overwrite))toast('已保存到本机')
 },
 day:d=>{if(!validDate(d)||rt.date===d)return;const previousDate=rt.date;rt.date=d;render({previousDate})},
 week:n=>handlers.day(plus(rt.date,Number(n))),
 undoLocal:async(_,b)=>{
   if(!b?.restore)return
   b.disabled=true
   try{await b.restore();toast('已撤销')}
   finally{b.disabled=false}
 },
 star:async(key,b)=>{
   const i=key.indexOf(':'),{yes,written,prior}=toggle(key.slice(0,i),key.slice(i+1))
   const selected=rt.view==='me'&&rt.tab==='saved'
   const rowIndex=selected?$$('#main [data-act=star],#main [data-act=removeSaved]').indexOf(b):-1
   for(const el of $$('[data-act="star"]').filter(e=>e.dataset.id===key)){
    const label=yes?'取消收藏':'收藏'
    el.classList.toggle('marked',yes);el.title=label;el.setAttribute('aria-label',label);el.setAttribute('aria-pressed',String(yes))
   }
   window.dispatchEvent(new CustomEvent('suat-fav',{detail:{type:key.slice(0,i),id:key.slice(i+1),yes}}))
   if(!await written||db.favs.includes(key)!==yes)return
   if(yes)toast('已存入收藏')
   else{
    const guard=checkpoint()
    undoNotice('已取消收藏',async()=>{
     await commit(prior,guard)
     render()
     if(rt.view==='me'&&rt.tab==='saved')$$('#main [data-act=star]').find(n=>n.dataset.id===key)?.focus({preventScroll:true})
    })
   }
   if(selected&&rt.view==='me'&&rt.tab==='saved'){
    render()
    if(!topModal()&&rowIndex>=0){
     const rows=$$('#main [data-act=star],#main [data-act=removeSaved]')
     ;(rows[Math.min(rowIndex,rows.length-1)]||$('[name=savedQuery]'))?.focus({preventScroll:true})
    }
   }
 },
 copy:text=>copy(text)
},{},{},{datepick:d=>handlers.day(d)})
