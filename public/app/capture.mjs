import {parseText} from './notice.mjs'
import {today} from './domain.mjs'
import {btn,form,field,dialog,register,area,input,note,row,section,hint,safeURL} from './ui.mjs'
import {openEvent} from './agenda.mjs'
const statusLabels={cancelled:'通知提到取消，已隐藏自动识别的时间。',closed:'通知显示报名已结束。',full:'通知显示名额已满。',rescheduled:'通知提到调整，请核对最新安排。'}
export const captureButton=()=>btn('粘贴通知','captureNotice','','ClipboardList','btn')
function capture(){
 const body=field('群公告、公众号或通知文字',area('message','','autofocus maxlength="24000" required placeholder="粘贴活动名称、日期时间、地点或报名截止等内容"'),'full')+
 field('日程标题',input('subject','','text','maxlength="160" placeholder="可留空，默认用第一行"'))+
 field('通知发布日期',input('sent',today(),'date','min="1900-01-01" max="2199-12-30" required'),'','用于理解“明天”和省略的年份。')+
 field('原文链接（选填）',input('url','','url','maxlength="1000" placeholder="https://…"'),'full')+
 note('只在本机识别。通知全文不存档，加入日程前可修改时间和标题。','full fine')
 dialog('从通知提取日程',form('parseNotice',body,'识别时间和地点'),'editor')
}
register({
 captureNotice:capture,
 useNotice:(key,b)=>{
  const d=b.closest('dialog'),draft=d.choices.find(v=>v.key===key)
  if(!draft)return
  const {kind,date,start,end,location}=draft
  const title=(key==='event'||key==='manual'?'':draft.label+' · ')+d.subject
  openEvent({title,kind,date,start,end,location,source:'手动粘贴的通知',url:d.sourceURL})
 }
},{
 parseNotice(v){
   const {status,location,drafts}=parseText(v.message,v.sent,v.subject)
   const subject=v.subject.trim()||v.message.trim().split(/\r?\n/)[0].slice(0,60)
   const sourceURL=safeURL(v.url)
   if(v.url&&!sourceURL)throw new Error('请使用不含账号或密码的 HTTP 或 HTTPS 原文地址。')
   const info=statusLabels[status]
   const result=section(subject)+(info?hint(info,'TriangleAlert','warn'):'')+
   (drafts.length?note('选择要记录的时间，再核对日程。不含时刻的日期按全天处理。')+drafts.map(r=>
     row(r.label+'　'+r.day,[r.start?r.start+(r.end?' – '+r.end:''):'全天',r.location].filter(Boolean).join('　'),'useNotice',r.key,'CalendarPlus')).join(''):
     note('没有识别到唯一、可用的时间。请参考原文手动填写。'))+
   (location&&!drafts.some(r=>r.location)?note('可能的地点　'+location):'')+
   `<div class="mini-actions">${btn('手动填写','useNotice','manual','Pencil')}${btn('返回修改','close','','','link')}</div>`
   const d=dialog('核对通知',result)
   d.subject=subject;d.sourceURL=sourceURL
   d.choices=[...drafts,{key:'manual',date:today(),start:'',end:'',kind:'待办',location}]
 }
})

