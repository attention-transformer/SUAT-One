import {rt,db,refresh,loadWeather,onDevice} from './state.mjs'
import {appVersion,appBuild,differentVersion} from './version.mjs'
import {when} from './domain.mjs'
import {$,btn,esc,register} from './ui.mjs'

const labels={status:'本机服务',mail:'校园邮箱',news:'校园栏目',accounts:'公众号',weather:'天气'}
function relevant(){
 if(rt.sources.status?.failed)return ['status']
 if(rt.view==='inbox')return ['mail','todos'].includes(rt.tab)?['mail']:['news','accounts']
 if(rt.view==='home')return db.profile.weather?['news','accounts','weather']:['news','accounts']
 if(rt.view==='me')return Object.keys(labels)
 if(rt.view==='explore'&&rt.tab==='events')return ['news','accounts']
 return []
}
function warning(k){
 const source=rt.sources[k]
 if(!source?.failed)return ''
 const keep=k==='status'?'请检查启动窗口。':source.updated?'上次读取于 '+when(source.updated)+'，内容可能有延迟。':
  k==='mail'?'仍可打开本机导入的副本。':['news','accounts'].includes(k)?'已保留随应用提供的内容。':'稍后可再试。'
 return '<div class="source-alert" data-failure="'+k+'"><span><strong>'+labels[k]+(k==='status'?'未连接':'暂未更新')+'</strong>　'+esc(keep)+'</span>'+
  btn('重试','retrySource',k,'RefreshCw','link')+'</div>'
}
export function refreshStatus(){
 if(!onDevice())return
 const main=$('#main'),host=$('#source-alerts')
 const service=rt.serviceVersion
 const mismatch=rt.backend&&differentVersion(service)
 const guidance=mismatch?'<div class="source-alert" data-version><span><strong>正在运行两个版本</strong>　界面 '+
  esc(appVersion+' · '+appBuild)+'，本机服务 '+esc([service.version,service.build].filter(Boolean).join(' · '))+
  '。先保存正在编辑的内容，再刷新页面。如果仍有提示，请在「我的」停止旧服务后重新启动新版。</span></div>':''
 const html=guidance+relevant().map(warning).join('')
 if(!html)host?.remove()
 else if(!host){
  const el=document.createElement('div')
  el.id='source-alerts';el.role='status';el.innerHTML=html;el.lastHTML=html
  const after=$('.subnav',main)||$('#home',main)
  if(after)after.after(el)
  else main.prepend(el)
 }else if(host.lastHTML!==html){
  host.innerHTML=html;host.lastHTML=html
 }
 const summary=$('#source-readings')
 if(summary)summary.innerHTML=Object.entries(labels).filter(([k])=>rt.sources[k]).map(([k,name])=>{
  const s=rt.sources[k]
  return '<div class="spread"><span>'+name+'</span><span>'+(s.failed?'暂未更新 · ':'')+esc(s.updated?when(s.updated):'还未读到')+'</span></div>'
 }).join('')
}
register({
 async retrySource(key,button){
  if(!Object.hasOwn(labels,key)||!button)return
  button.disabled=true;button.setAttribute('aria-busy','true')
  try{
   if(key==='weather')await loadWeather(true)
   else await refresh(key)
  }finally{
   button.disabled=false;button.removeAttribute('aria-busy')
   refreshStatus()
  }
 }
})
