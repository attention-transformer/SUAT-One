import {rt,db,save,mark} from './state.mjs'
import {campus,refs,matches} from './data.mjs'
import {today,weekStart,relative,shortDate,fullDate,validDate,plus,when} from './domain.mjs'
import {$,$$,esc,btn,ib,href,icon,section,status,panel,search,field,form,input,check,select,blank,row,reference,external,dialog,topModal,close,closeAll,did,go,emit,ask,toast,star,register,render,picks,note,hint,safeURL,more,copy,download} from './ui.mjs'
import {headline,interested} from './home.mjs'
import {articleDay,issues} from './mp-issues.mjs'
const dayFor=(n,mode)=>mode==='举办日期'?n.event:mode==='公众号收录'?articleDay(n):n.date
export function mpDigests(){
 const latest=[issues(rt.mpItems)[0],issues(rt.mpItems,true)[0]].filter(Boolean)
 if(!latest.length)return ''
 return `<section class="mp-issues" aria-label="本机公众号简报">${latest.map(x=>`<button type="button" ${did('mpDigest',(x.weekly?'w':'d')+x.start)}><span class="rowtext"><strong>${x.weekly?'公众号周报':'公众号日报'}</strong><span class="meta">${esc(shortDate(x.start)+(x.weekly?' – '+shortDate(x.end):''))}　${x.items.length} 篇 · ${x.accounts.size} 个号</span></span>${icon('ChevronRight',18)}</button>`).join('')}</section>`
}
const positions=['通知','讲座','活动','机会','校园','科研','简报']
function schedule(period,d,mode){
 const monday=weekStart(d),lo=period==='按周'?monday:d,hi=period==='按周'?plus(lo,6):d
 const available=rt.feed.filter(n=>!rt.digestInterests||interested(n))
 const selected=available.filter(n=>{
  const when=dayFor(n,mode)
  return when&&when>=lo&&when<=hi
 })
 const groups=positions.map(g=>[g,selected.filter(n=>n.group===g)])
   .filter(([,items])=>items.length)
 const dates=[...new Set(available.map(n=>dayFor(n,mode)).filter(Boolean))].sort((a,b)=>b.localeCompare(a))
 const sources=new Set(selected.map(n=>mode==='公众号收录'?n.account:n.source)).size
 return {groups,dates,selected,lo,hi,sources}
}
function data(){
 const day=rt.digestDay||today(),period=rt.digestPeriod||'按周',mode=rt.digestMode||'来源日期'
 return {day,period,mode,...schedule(period,day,mode)}
}
function content(){
 const {day,period,mode,groups,dates,selected,lo,hi,sources}=data()
 const caption=lo===hi?fullDate(lo):fullDate(lo)+' 至 '+shortDate(hi)
 const isMp=mode==='公众号收录',undated=selected.filter(n=>!n.date).length
 const intro=isMp?'按原文发布日期或学校栏目日期归集。'+(undated?undated+' 篇发布日期待核，按首次收录日列入。':'')+'仅包含成功读取的文章。':mode==='举办日期'?'只列出日期明确的活动与讲座。':'按原栏目日期整理，日期缺失的条目可从「校园消息」查阅。活动时间另按举办日期筛选。'
 return `<div class="spread digest-top">${picks(['按日','按周'],period,'digestPeriod')}${select('digestMode',['来源日期','举办日期','公众号收录'],mode,'class="compact-select" aria-label="汇总日期依据"')}</div>
 <div class="digest-toolbar">${ib('上一'+period.slice(1),'digestShift','-1','ChevronLeft')}${input('digestDay',day,'date','aria-label="汇总日期" min="1901-01-01" max="2198-12-31"')}${ib('下一'+period.slice(1),'digestShift','1','ChevronRight')}${btn('今天','digestDayTo',today(),'','link')}</div>
 <div class="digest-head"><div>${note(caption)}<h3>${selected.length} 条 · ${sources} 个来源</h3></div>${check('digestInterests','只看关注',rt.digestInterests)}</div>
 <div class="digest-copy">${note(intro,'fine')}</div>`+
 (isMp?`<div class="mini-actions">${select('chooseIssue',[[lo,'本期'],...issues(availablePosts(),period==='按周').filter(x=>x.start!==lo).map(x=>[x.start,x.start+(x.weekly?' 起':'')+' · '+x.items.length+' 篇'])],lo,'aria-label="选择往期简报" class="compact-select"')}${btn('查看 11 个号','matrix','','','link')}</div>`:'')+
 (selected.length?groups.map(([name,items])=>section(name,status(items.length+' 条'),'h3')+items.map(n=>headline(n,false)).join('')).join(''):
  blank('这一段时间暂未收录','可以换一个日期，或调整只看关注的选项。',dates.length?btn('最近有记录的一天','digestDayTo',dates[0]):'','CalendarSearch'))+
  (selected.length?`<div class="mini-actions">${btn('导出清单','digestExport','','Download')}${btn('复制标题与链接','digestCopy','','Copy','link')}</div>`:'')
}
function availablePosts(){return rt.mpItems.filter(n=>!rt.digestInterests||interested(n))}
function update(){
 const root=$('#digest-body')
 if(!root)return
 root.innerHTML=content()
 root.closest('.dialog-body').scrollTop=0
}
function text(){
 const {lo,hi,mode,groups}=data()
 return ['深理日常 · '+(lo===hi?lo:lo+' 至 '+hi)+' · '+mode,'当前收录的公开条目，变动以原发布页为准。',...groups.map(([k,items])=>'\n'+k+'\n'+items.map(n=>[n.title,(n.event?[n.event,n.time,n.location].filter(Boolean).join('　')+'　':'')+n.sourceName+(mode==='公众号收录'?'　'+(n.date?(n.channel==='column'?'栏目日期 ':'')+n.date:'首次收录 '+n.observed+'，发布日期待核'):''),n.url].join('\n')).join('\n\n'))].join('\n')
}
export const digestButton=()=>btn('按日 / 周汇总','digest','','CalendarRange','btn')
register({
 digest:()=>{rt.digestMode='来源日期';dialog('校园消息汇总',`<div id="digest-body">${content()}</div>`,'wide digest')},
 mpDigest:key=>{
  if(!validDate(key.slice(1)))return
  rt.digestDay=key.slice(1);rt.digestMode='公众号收录';rt.digestInterests=false;rt.digestPeriod=key[0]==='w'?'按周':'按日'
  dialog('公众号简报',`<div id="digest-body">${content()}</div>`,'wide digest')
 },
 digestPeriod:v=>{rt.digestPeriod=v;update()},
 digestShift:v=>{const d=plus(rt.digestDay||today(),Number(v)*(rt.digestPeriod==='按日'?1:7));if(validDate(d)&&d>='1901-01-01'&&d<='2198-12-31')rt.digestDay=d;update()},
 digestDayTo:v=>{if(validDate(v)){rt.digestDay=v;update()}},
 digestCopy:()=>copy(text()),digestExport:()=>{const {lo,hi}=data();download('深理日常_公开消息_'+lo+(lo===hi?'':'_'+hi)+'.txt',text())},
},{},{},{
 chooseIssue:v=>{if(validDate(v)){rt.digestDay=v;update()}},
 digestMode:v=>{rt.digestMode=v;update()},
 digestDay:v=>{if(validDate(v)){rt.digestDay=v;update()}},
 digestInterests:(v,b)=>{rt.digestInterests=b.checked;update()}
})

