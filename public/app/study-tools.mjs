import {db,rt,save} from './state.mjs'
import {refs,campus,flat} from './data.mjs'
import {today,validDate,fullDate,when,offset,regression,stats,id} from './domain.mjs'
import {$,$$,esc,icon,btn,ib,href,more,did,blank,dialog,close,toast,ask,section,panel,note,hint,row,reference,external,refsList,register,render,go,status,picks,star,form,field,input,area,select,check,search,download,submit,showError,emit} from './ui.mjs'
import {csv} from './imports.mjs'
import {openEvent} from './agenda.mjs'
const tracks=[
 ['生物医学工程','bmet',['bmed','bmed25','w1418'],'2026-08-13 发布。受理时段为秋季或春季学期开学前一周，须核对当期通知。',['正在读大二或大三','全部必修课程均无不及格记录','生物医学工程导论已合格','大学物理 II、大学化学、线性代数均合格','已准备申请表、成绩单、转出学院审核、导师意向确认函与个人陈述']],
 ['神经科学','lht',['lhd','lhd26'],'2026-08-12 发布。材料提交应在大二春季开学前最后一个工作日的截止要求内完成，详见原文。',['入学已满一学年且未过截止日','从无不及格记录，包括补考、重修后通过的情形','已与拟转入专业导师沟通并确认意向','已从学院通知核对材料与面试安排']],
 ['计算机科学与技术','cst',['w1315','w132'],'原页明确针对 2025 级，其他年级请先查适用文件。'],
 ['人工智能','cs24',['w1315','w132'],'先核对文件适用年级、先修课与申请窗口。'],
 ['材料科学与工程','matT',['w1513','matD'],'参考 2025 级培养方案制定，校验适用学年后使用。'],
 ['药学','phat',['phad','w1624'],'结合官方课程设置和当年材料要求查看。'],
 ['合成生物学','synT',['synd','w1210'],'院系发布页可能另附文件，办理前请打开核对。'],
 ['集成电路方向','cmet',['cmed','w175'],'按本届培养方案确认转入要求和实验课程。']
]
const learning=[['基础课与实验','微积分、线性代数、大学物理、程序设计',['w198','w199','book30','book32']],['选课与学分','校历、课程体系与跨校课程',['w39','w38','w36','book31']],['本科科研轮转','先看项目安排，再从方向找导师和论文',['book29','w336','lab1']],['竞赛与证书','数学建模、大学英语四六级、学科竞赛',['mathmodel','cet','book28','w1916','w1913']],['继续深造','研究生培养、招生、夏令营',['w37','w332','w333','camp']]]
export function planning(){
 const i=+rt.track||0,[name,source,links,summary,claims]=tracks[i]
 const self=stats(db.grades).gpa
 return `<div class="double"><div class="stack">${panel(section('培养方案与转入指南'),hint('请选择专业，再按入学年级核对文件版本。缺少本届资料时，不套用上一届结论。')+
 field('想了解的专业',select('track',tracks.map((t,i)=>[i,t[0]]),i))+
 section(name,reference(source,'external','查看学院原文'))+note(summary)+refsList(links)+
 (claims?`<div class="rule-review">${section('核对转入要求')+note('以下清单基于已发布的要求。资料和个人成绩需要自行确认，勾选结果不代表获批。')}
 ${form('selfCheck',field('教务系统累计 GPA',input('gpa',self===null?'':self.toFixed(3),'number','min="0" max="4.3" step="any" required'),'full',self===null?'按教务记录填写。':'预填为本机试算值，请核对。')+claims.map((t,i)=>`<div class="full">${check('met',t,false,i)}</div>`).join(''),'检查遗漏',btn('记申请提醒','applyReminder',i,'CalendarPlus','link'))}<div id="transfer-feedback" aria-live="polite"></div></div>`:hint('这里保留对应学院的正式文件与通知，不凭未核实的成绩线自动判定资格。')+btn('记申请提醒','applyReminder',i,'CalendarPlus')))}
 ${panel(section('学习路线',btn('新增学习目标','newTrack','','Plus','link')),db.tracks.length?db.tracks.map(t=>`<div class="item-flex">${ib(t.done?'恢复':'完成','trackDone',t.id,t.done?'CircleCheck':'Circle',t.done?'marked':'')}${row(t.title,t.note||t.date||'未设日期','trackShow',t.id)}</div>`).join(''):note('把先修课、竞赛、轮转和提交材料拆成自己的学习目标。'))}</div>
 <aside class="stack">${panel(section('各学段资源'),learning.map(([title,detail,ids],i)=>row(title,detail,'learning',i)).join(''))}
 ${panel(section('学业信息'),row('毕业学分','设置总学分目标','go','study/grades','GraduationCap')+row('选课与考试','前往学校办事入口','service','courses','School')+row('校历与节次','查看校历文件，校对第一周','term','','Calendar'))}</aside></div>`
}
let focus={until:0,left:25*60,interval:null},lastExperiment=null
function remaining(){return focus.until?Math.max(0,Math.ceil((focus.until-Date.now())/1000)):focus.left}
const fmt=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
function drawFocus(){
 const el=$('#study-timer')
 if(!el)return
 el.innerHTML=`<div class="clock-value">${fmt(remaining())}</div><div class="mini-actions">${btn(focus.until?'暂停':'开始','focusGo','',focus.until?'Pause':'Play','btn primary')}${btn('重置','focusReset','','RotateCcw')}</div>${picks([['15','15 分钟'],['25','25 分钟'],['45','45 分钟']],String(focus.size||25),'focusSize')}`
}
export function toolsPage(){
 queueMicrotask(drawFocus)
 return `<div class="double"><div class="stack">${panel(section('物理实验数据拟合',btn('已存实验','experiments','','History','link')),
 note('每行输入一对 x 和 y，用空格、逗号或制表符隔开。按最小二乘法拟合 y = ax + b。')+form('fit',
 field('实验名称',input('title','','text','placeholder="例如 弹簧伸长量" maxlength="100"'),'full')+
 field('横轴名称与单位',input('x','x','text','required maxlength="35"'))+field('纵轴名称与单位',input('y','y','text','required maxlength="35"'))+
 field('测量值',area('xy','','required rows="7" placeholder="粘贴两列实验数据" maxlength="32000"'),'full'),'拟合直线')+'<div id="fit-result" aria-live="polite"></div>')}</div>
 <aside class="stack">${panel(section('专注计时'),'<div id="study-timer"></div>'+note('切换应用内页面时继续计时，关闭或刷新网页会结束。','fine'))}
 ${panel(section('日常工具'),row('找共同空档','合并空闲时间','findTime','','Clock')+row('课程资料与基础课','查看学生手册和课程体系','learning',0,'BookOpen')+row('考试与证书','四六级、数学建模和学科竞赛','learning',3,'Medal')+row('文献工具','数据库、查重与文献传递','service','resources','Files')+row('仪器与平台','设备检索和原站入口','go','explore/labs','Microscope'))}</aside></div>`
}
const num=n=>n===null?'—':String(+n.toPrecision(7))
function graph(points,fit,xname,yname){
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),xmin=Math.min(...xs),xmax=Math.max(...xs)
 const ends=[xmin,xmax].map(x=>[x,fit.slope*x+fit.intercept])
 let ymin=Math.min(...ys,...ends.map(a=>a[1])),ymax=Math.max(...ys,...ends.map(a=>a[1]))
 if(ymin===ymax){ymin--;ymax++}
 const cx=x=>82+446*(x-xmin)/(xmax-xmin),cy=y=>247-212*(y-ymin)/(ymax-ymin)
 const ticks=Array.from({length:5},(_,i)=>i/4)
 return `<figure class="fit-figure"><svg viewBox="0 0 576 302" role="img" aria-label="${esc(yname)} 与 ${esc(xname)} 的拟合直线"><g font-size="13" fill="currentColor">
 ${ticks.map(t=>`<path d="M82 ${247-212*t}H528" stroke="var(--color-rule)"/><text x="76" y="${251-212*t}" text-anchor="end">${Number((ymin+(ymax-ymin)*t).toPrecision(4))}</text><text x="${82+t*446}" y="268" text-anchor="middle">${Number((xmin+(xmax-xmin)*t).toPrecision(4))}</text>`).join('')}
 <path d="M82 35V247H528" fill="none" stroke="currentColor"/><text x="82" y="20">${esc(yname.slice(0,26))}</text><text x="305" y="295" text-anchor="middle">${esc(xname.slice(0,26))}</text></g>
 <path d="M${ends.map(([x,y])=>cx(x)+' '+cy(y)).join('L')}" stroke="var(--color-accent)" stroke-width="2.5"/>
 ${points.map(([x,y])=>`<circle cx="${cx(x)}" cy="${cy(y)}" r="4.5" stroke="var(--canvas)" stroke-width="1.5" fill="var(--color-ink)"><title>${x}, ${y}</title></circle>`).join('')}</svg></figure>`
}
function showFit(v){
 const data=v.xy.replace(/^\ufeff/,'').trim().split(/\r?\n/).filter(x=>x.trim()).map(x=>x.trim().split(/[\s,，;；]+/).map(Number))
 if(data.length>1000)throw new Error('单次最多拟合 1000 组数据。')
 const s=regression(data)
 if(![s.slope,s.intercept,s.mx,s.my].every(Number.isFinite))throw new Error('数据尺度过大，请先换算单位。')
 lastExperiment={...v,id:id(),title:v.title||'实验 '+today(),data,s}
 $('#fit-result').innerHTML=section('拟合结果')+graph(data,s,v.x,v.y)+`<p class="equation">y = ${num(s.slope)}x ${s.intercept>=0?'+':'−'} ${num(Math.abs(s.intercept))}</p>
 <dl class="facts"><dt>数据点</dt><dd>${s.n}</dd><dt>决定系数 R²</dt><dd>${num(s.r2)}</dd><dt>斜率标准误</dt><dd>${num(s.se)}</dd></dl>`+note('当 y 为常数时，R² 未定义。只有两个数据点时不估计标准误。','fine')+`<div class="mini-actions">${btn('保存实验','saveFit','','Save')}${btn('导出数据和残差','fitExport','','Download','link')}</div>`
}
register({
 learning:i=>{const [name,description,links]=learning[Number(i)];dialog(name,note(description)+refsList(links)+`<div class="mini-actions">${btn('添加学习目标','newTrack',name,'Plus')}${Number(i)===2?href('寻找导师','explore/mentors','Users','btn'):''}</div>`)},
 applyReminder:i=>openEvent({kind:'待办',title:'核对'+tracks[i][0]+'转入申请',url:refs[tracks[i][1]].url,date:today()}),
 newTrack:title=>dialog('添加学习目标',form('addTrack',field('目标',input('title',title||'','text','required maxlength="120" autofocus'),'full')+field('计划完成日',input('date','','date'),'full')+field('下一步与资料',area('note','','maxlength="1500"'),'full'))),
 trackDone:key=>{const r=db.tracks.find(t=>t.id===key);r.done=!r.done;save('tracks');render()},
 trackShow:key=>{const t=db.tracks.find(t=>t.id===key);dialog(t.title,note((t.date||'日期待定')+'　'+(t.done?'已完成':'进行中'))+`<p class="prose">${esc(t.note)}</p><div class="mini-actions">${btn('加入日程','trackEvent',key,'CalendarPlus')}${btn('删除','dropTrack',key,'Trash2','text-danger')}</div>`)},
 trackEvent:key=>{const t=db.tracks.find(t=>t.id===key);openEvent({title:t.title,date:t.date||today(),note:t.note,kind:'待办'})},
 dropTrack:async key=>{if(!await ask('删除目标？','已加入的日程会保留。','删除',true))return;db.tracks=db.tracks.filter(x=>x.id!==key);save('tracks');close();render()},
 focusGo:()=>{
  if(focus.until){focus.left=remaining();focus.until=0;clearInterval(focus.interval)}
  else{
   focus.until=Date.now()+(focus.left||1500)*1000
   focus.interval=setInterval(()=>{
    const remain=remaining(),el=$('.clock-value')
    if(el)el.textContent=fmt(remain)
    if(!remain){
     clearInterval(focus.interval);focus.until=0;focus.left=(focus.size||25)*60;drawFocus();toast('专注结束，休息一下。')
     if(db.profile.notify&&globalThis.Notification?.permission==='granted')try{new Notification('专注结束，休息一下。')}catch{}
    }
   },500)
  }
  drawFocus()
 },
 focusReset:()=>{clearInterval(focus.interval);focus.until=0;focus.left=(focus.size||25)*60;drawFocus()},
 focusSize:n=>{focus.size=Number(n);emit('focusReset')},
 async saveFit(){if(!lastExperiment)return;db.experiments=[lastExperiment,...db.experiments.filter(e=>e.id!==lastExperiment.id)];if(await save('experiments'))toast('已存入实验记录')},
 fitExport:()=>{const e=lastExperiment;if(!e)return;download('拟合与残差.csv',csv([[e.x,e.y,'拟合值','残差'],...e.data.map(([x,y])=>[x,y,e.s.slope*x+e.s.intercept,y-e.s.slope*x-e.s.intercept])]),'text/csv;charset=utf-8')},
 experiments:()=>dialog('已存实验',db.experiments.length?db.experiments.map(e=>`<div class="item-flex">${row(e.title,e.data.length+' 组数据','loadFit',e.id,'ChartLine')}${ib('删除实验','dropFit',e.id,'Trash2')}</div>`).join(''):blank('尚无实验记录','拟合后选择“保存实验”。','','ChartLine')),
 loadFit:key=>{const e=db.experiments.find(t=>t.id===key),f=$('[data-form=fit]');close();for(const k of ['title','x','y','xy'])f.elements[k].value=e[k];showFit(e);lastExperiment.id=e.id},
 dropFit:async key=>{if(await ask('删除实验记录？','原始实验输入和拟合结果将一并移除。','删除',true)){db.experiments=db.experiments.filter(t=>t.id!==key);save('experiments');close();emit('experiments')}}
},{
 selfCheck:(v,f,fd)=>{
  const claims=tracks[rt.track||0][4],checks=fd.getAll('met'),missing=claims.filter((_,i)=>!checks.includes(String(i)))
  if(Number(v.gpa)<3)missing.unshift('累计 GPA 尚未达到 3.0')
  $('#transfer-feedback').innerHTML=hint(missing.length?'需再核对　'+missing.join('。'):'已勾选所列条件。请以本届文件和学院正式审核为准。',missing.length?'TriangleAlert':'CircleCheck',missing.length?'warn':'')
 },
 addTrack:async v=>{if(!v.title.trim())throw new Error('请填写学习目标。');db.tracks.unshift({...v,done:false,id:id()});await save('tracks');close();render();toast('已保存到学习路线')},
 fit:v=>showFit(v)
},{},{track:v=>{rt.track=Number(v);render()}})
