import {removeRecord} from './removal.mjs'
import QRCode from 'qrcode'
import {imageCode} from './qr-read.mjs'
import {db,rt,commit} from './state.mjs'
import {postTypes,cleanPost,asCode,fromCode,newPost,postStatus,asText} from './post.mjs'
import {today,plus,validDate,id,offset,when,shortDate,fullDate,relative} from './domain.mjs'
import {matches,guessSpot} from './data.mjs'
import {resultBlocks,$,$$,esc,icon,btn,ib,href,more,did,blank,dialog,topModal,close,ask,toast,copy,section,panel,note,hint,row,external,register,render,go,status,picks,form,field,input,area,select,check,search,download,submit,safeURL,mapButton,emit} from './ui.mjs'
import {openEvent} from './agenda.mjs'
const icons=['BookOpen','Volleyball','Car','Users','Search','ShoppingBag','HeartHandshake','Flag','MessageCircle']
const getPost=key=>db.board.find(p=>p.id===key)
const details=p=>[p.date,p.time,p.location].filter(Boolean).join('　')
const safety='互助信息只保存在当前浏览器。分享码包含明文内容，分享后对方的副本无法撤回。请勿填写证件号、寝室号或取件码。'
const states=['进行中','我写的','收到的','已结束','已过期','已隐藏']
const active=p=>postStatus(p)==='进行中'
function preview(p,full=true){
 return `<div class="post-title">${status(p.type,'jade')}<h3>${esc(p.title)}</h3></div>
 <p class="preserve">${esc(p.text)}</p>
 <dl class="facts">${details(p)?`<dt>时间地点</dt><dd>${esc(details(p))}</dd>`:''}
 <dt>有效至</dt><dd>${esc(fullDate(p.expires))}</dd>
 ${p.contact?`<dt>联系</dt><dd>${esc(p.contact)}</dd>`:''}${full?`<dt>来源</dt><dd>${p.own?'我创建的':'同学分享，身份未核验'}</dd>`:''}</dl>`
}
export function boardPage(update=false){
 const filter=rt.boardState||states[0],type=rt.boardType||'全部类型'
 const list=db.board.filter(p=>{
   if(!matches(rt.query,p.title,p.text,p.location,p.type))return false
   if(type!=='全部类型'&&type!==p.type)return false
   if(filter==='我写的'||filter==='收到的')return !p.hidden&&p.own===(filter==='我写的')
   return filter===postStatus(p)
 })
 const activeList=db.board.filter(active)
 const blocks=resultBlocks({list:
  (list.length?list.slice(0,rt.page*20).map(p=>row(p.title,[p.type,details(p),p.own?'我写的':'同学分享'].filter(Boolean).join('　'),'post',p.id,icons[postTypes.indexOf(p.type)],status(active(p)?'至 '+shortDate(p.expires):postStatus(p),active(p)?'jade':''))).join('')+
  (list.length>rt.page*20?btn('查看更多','expMore','','ChevronDown','link'):''):blank(db.board.length?'没有匹配的互助信息':'从一条组队邀请开始',db.board.length?'试试切换类型或查看已过期的信息。':'可以约球、组学习小组，也可以导入同学发来的分享码或图片。',db.board.length?btn('重置筛选','postReset'):btn('写一条邀请','postEdit','学习搭子','Pencil'),'HeartHandshake'))},update)
 if(update)return
 return `<div class="double"><div class="stack">${panel(section('我的互助信息',btn('新建','postEdit','','Plus','btn primary')+btn('接收','postReceive','','QrCode')),
  `<div class="controls">${search('boardQuery','搜索标题、内容或地点',rt.query)}${select('boardType',['全部类型',...postTypes],type,'aria-label="互助类型" class="compact-select"')}</div>`+
  picks(states,filter,'postState')+
  blocks.list)}
 </div><aside class="stack">${panel(section('怎样和同学分享'),note('新建后预览内容，选择复制文字、分享码或保存二维码。由你自己发送给对方。')+note('对方在「接收」中粘贴分享码或选择图片，确认后存入本机。')+hint(safety,'Lock'))}
 ${panel(section('接下来'),activeList.filter(p=>p.date&&p.date>=today()).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,5).map(p=>row(p.title,details(p),'post',p.id,'CalendarDays')).join('')||note('有具体日期的邀请将显示在这里。'))}</aside></div>`
}
function editPost(key){
 const p=getPost(key)||{type:postTypes.includes(key)?key:postTypes[0],expires:plus(today(),7)}
 if(p.id&&!p.own)return
 const body=input('postId',p.id||'','hidden')+field('类型',select('type',postTypes,p.type))+field('有效至',input('expires',p.expires,'date',`required min="${today()}" max="${plus(today(),366)}"`))+
 field('标题',input('title',p.title||'','text','autofocus required maxlength="45" placeholder="例如 寻找周末阅读搭子"'),'full')+
 field('内容',area('text',p.text||'','required maxlength="260" placeholder="简要说明安排、需求和人数"'),'full')+
 field('日期（可选）',input('date',p.date||'','date',`min="${today()}" max="${plus(today(),366)}"`))+
 field('时间（可选）',input('time',p.time||'','time'))+
 field('地点（可选）',input('location',p.location||'','text','maxlength="60"'),'full')+
 field('联系方法（可选）',input('contact',p.contact||'','text','maxlength="50" placeholder="例如 请在原群内回复"'),'full')+
 hint(safety,'Lock','full')
 dialog(p.id?'编辑互助信息':'新建互助信息',form('editPost',body,'保存到本机'))
}
function showPost(key){
 const p=getPost(key)
 if(!p)return toast('信息已移除')
 dialog('同学互助',preview(p)+
 (!p.own?hint('内容由分享人填写，请自行核实身份及时间地点。','CircleHelp'):'')+
 `<div class="mini-actions">${active(p)?btn('分享','postShare',key,'Share2','btn primary')+btn('加入日程','postEvent',key,'CalendarPlus')+mapButton(guessSpot(p.location)):status(postStatus(p))}${p.own?btn('编辑','postUpdate',key,'Pencil'):''}</div>
 <div class="mini-actions">${btn(p.done?'恢复':'标为结束','postEnd',key,'CircleCheck','link')}${btn(p.hidden?'取消隐藏':'隐藏','postHide',key,p.hidden?'Eye':'EyeOff','link')}${btn('删除','postRemove',key,'Trash2','text-danger')}</div>`)
}
async function sharePost(key){
 const p=getPost(key)
 if(!p||!active(p))return toast('此条已结束或过期')
 const code=asCode(p)
 const el=dialog('分享互助信息',preview(p,false)+hint('二维码包含上面的所有内容。任何取得图片或分享码的人都可以读取。','Eye')+
 `<div class="post-qr" role="status">正在本机生成二维码…</div><div class="mini-actions">${btn('复制文字','postText',key,'Copy')}${btn('复制分享码','copy',code,'CodeXml','btn primary')}</div>`)
 let uri
 try{uri=await QRCode.toDataURL(code,{errorCorrectionLevel:'M',margin:4,width:850,color:{dark:'#102e28',light:'#ffffff'}})}
 catch{$('.post-qr',el).textContent='此条内容过长，请选择复制文字或分享码。';return}
 if(!el.open)return
 $('.post-qr',el).innerHTML=`<img alt="我的互助分享码" src="${uri}"><a class="link" href="${uri}" download="深理日常-互助分享.png">${icon('Download',16)}保存图片</a>`
}

const progressTypes=['待了解','准备中','已提交','面试中','已完成','暂缓']
export const tracking=key=>db.applications.find(t=>t.id===key)
const trackTypes=['导师与课题组','论文阅读','科研与实验室','竞赛与项目','实习就业','奖学金与交流','社团','其他']
const finished=t=>['已完成','暂缓'].includes(t.stage)
export function trackList(limit=4,full=false){
 const all=db.applications.filter(t=>full?matches(rt.query,t.title,t.stage,t.type,t.note)&&(!rt.progress||rt.progress==='全部'||t.stage===rt.progress):!finished(t))
 all.sort((a,b)=>(finished(a)-finished(b))||(a.date||'9999').localeCompare(b.date||'9999'))
 if(!all.length)return full?blank(db.applications.length?'没有匹配的记录':'有感兴趣的机会吗？','从导师、论文或活动详情里加入跟进，也可自己添加。',btn('新建跟进','trackLead','','Plus'),'Flag'):note('从导师、论文或活动详情添加跟进，记录申请进度和截止日期。')
 return all.slice(0,limit).map(t=>row(t.title,[t.type,t.date&&fullDate(t.date)].filter(Boolean).join('　'),'leadDetail',t.id,'Flag',status(!finished(t)&&t.date&&t.date<today()?'已过期':t.stage,finished(t)?'':t.date&&t.date<today()?'red':'jade'))).join('')
}
export function trailPage(update=false){
 const blocks=resultBlocks({list:trackList(5000,true)},update)
 if(update)return
 return `<div class="double">${panel(section('申请与阅读记录',btn('新建跟进','trackLead','','Plus','btn primary')),
 `<div class="controls">${search('leadQuery','搜索名称、类型或笔记',rt.query)}</div>`+picks(['全部',...progressTypes],rt.progress||'全部','filterLeads')+blocks.list)}
 <aside class="stack">${panel(section('个人进度'),`<dl class="facts">${progressTypes.map(s=>`<dt>${s}</dt><dd>${db.applications.filter(t=>t.stage===s).length} 项</dd>`).join('')}</dl>`+hint('进度和笔记仅保存于本机。提交申请、联系老师或报名需通过对应的正式渠道。','Lock'))}</aside></div>`
}
export function editLead(seed={}){
 const t=seed
 const body=input('id',t.id||'','hidden')+
 field('名称',input('title',t.title||'','text','maxlength="280" required autofocus'),'full')+
 field('类型',select('type',trackTypes,t.type||'其他'))+field('进度',select('stage',progressTypes,t.stage||'待了解'))+
 field('截止或跟进日期',input('date',t.date||'','date','min="1900-01-01" max="2199-12-31"'),'full','请核对原文后填写，设置提醒需有开始时间。')+
 field('相关链接',input('url',t.url||'','url','maxlength="1500" placeholder="https://…"'),'full')+
 field('笔记与下一步',area('note',t.note||'','maxlength="4000"'),'full')
 dialog(t.id?'更新跟进':'新增跟进',form('editLead',body,'保存记录'))
}
function leadDetail(key){
 const t=tracking(key);if(!t)return
 dialog('跟进详情',`<div class="post-title">${status(t.stage,'jade')}<h3>${esc(t.title)}</h3></div>`+
 note(t.type+(t.date?'　'+fullDate(t.date):''))+`<p class="preserve">${esc(t.note)}</p><div class="mini-actions">
 ${external('打开相关网页',t.url,'btn')}${btn('更新进度','updateLead',t.id,'Pencil','btn primary')}${btn('设提醒','leadEvent',t.id,'CalendarPlus')}${ib('删除记录','deleteLead',t.id,'Trash2')}</div>`)
}
async function changePost(key,field){
 const p=getPost(key);if(!p)return
 await commit({board:db.board.map(r=>r===p?{...p,[field]:!p[field]}:r)});close();render()
}
register({
 post:showPost,postEdit:editPost,postShare:sharePost,
 postReceive:()=>dialog('接收互助信息',form('readPost',field('粘贴分享码',area('code','','autofocus maxlength="2400" placeholder="SUAT1.…"'),'full')+
 field('或选择二维码图片','<input type="file" name="picture" accept="image/png,image/jpeg,image/webp">','full','仅在当前浏览器识别。不会上传图片或打开二维码中的网页。'),'预览')),
 postState:v=>{rt.boardState=v;rt.page=1;render()},
 postReset:()=>{rt.boardState='进行中';rt.boardType='全部类型';rt.query='';rt.page=1;render()},
 postText:key=>copy(asText(getPost(key))),
 postEvent:key=>{
  const p=getPost(key);if(!p)return
  openEvent({title:p.title,kind:p.type==='拼车'?'出行':'活动',date:p.date||today(),start:p.time||'',location:p.location,note:p.text,source:'同学互助'})
 },
 postUpdate:key=>{close();editPost(key)},
 postEnd:key=>changePost(key,'done'),
 postHide:key=>changePost(key,'hidden'),
 postRemove:key=>removeRecord('board',key,'删除这条信息？','只会删除本机的副本。已分享的图片、文字和日程不受影响。'),
 trackLead:key=>editLead(tracking(key)||{}),leadDetail,updateLead:key=>{close();editLead(tracking(key))},
 filterLeads:v=>{rt.progress=v;render()},
 leadEvent:key=>{
  const t=tracking(key);if(!t)return
  openEvent({title:'跟进 '+t.title.slice(0,204),date:t.date||today(),kind:'待办',note:t.note,url:t.url,source:'我的跟进'})
 },
 deleteLead:key=>removeRecord('applications',key,'删除这条记录？','相关日程会保留。')
},{
 editPost:async(v,f)=>{
  const item=newPost(v),prior=getPost(v.postId)
  if(prior?.own)item.id=prior.id
  await commit({board:prior?.own?db.board.map(p=>p===prior?{...prior,...item}:p):[item,...db.board]});rt.boardState='进行中';rt.query='';rt.boardType='全部类型'
  f.closest('dialog').close();render();showPost(item.id)
 },
 readPost:async(v,f,fd)=>{
  const picture=fd.get('picture')
  if(v.code.trim()&&picture?.size)throw new Error('请选择图片或粘贴分享码，保留其中一项。')
  const p=fromCode(v.code.trim()||picture?.size&&await imageCode(picture)||'')
  const item=newPost(p,false)
  const match=db.board.find(r=>asCode(r)===asCode(p))
  if(match)throw new Error('本机已有相同内容，可在互助信息里查找。')
  const el=dialog('确认接收',preview(item)+hint('本机无法核实这条信息的身份与来源，请自行核实。','Info')+`<div class="formend">${btn('取消','close')}<button type="button" class="btn primary" data-accept>保存到本机</button></div>`)
  $('[data-accept]',el).onclick=async e=>{
   const button=e.currentTarget
   button.disabled=true
   try{await commit({board:[item,...db.board]})}
   catch(error){button.disabled=false;return toast(error.message,'error-toast')}
   el.close();f.closest('dialog').close()
   rt.boardState='收到的';rt.boardType='全部类型';rt.query='';render();toast('已保存在本机')
  }
 },
 editLead:async(v,f)=>{
  if(!v.title.trim())throw new Error('请填写记录名称。')
  if(v.url&&!safeURL(v.url))throw new Error('请填写有效的 HTTP 或 HTTPS 地址。')
  if(v.date&&!validDate(v.date))throw new Error('请检查日期。')
  if(!trackTypes.includes(v.type)||!progressTypes.includes(v.stage))throw new Error('请检查跟进类型或进度。')
  const t={title:v.title.trim(),type:v.type,stage:v.stage,date:v.date,note:v.note.trim(),url:safeURL(v.url),at:Date.now()}
  const prior=tracking(v.id)
  await commit({applications:prior?db.applications.map(p=>p===prior?{...p,...t}:p):[{...t,id:id()},...db.applications]});f.closest('dialog').close();render();toast('已存入我的跟进','',{text:'查看',act:'go',id:'explore/trail'})
 }
},{
 boardQuery:v=>{rt.query=v;rt.page=1;boardPage(true)},
 leadQuery:v=>{rt.query=v;trailPage(true)}
},{boardType:v=>{rt.boardType=v;rt.page=1;render()},date:(v,el)=>{
 if(el.form?.dataset.form==='editPost'&&validDate(v)){
   const ex=el.form.elements.namedItem('expires')
   if(!ex.value||ex.value>v)ex.value=v
 }
}})

