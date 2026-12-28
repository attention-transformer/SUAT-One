import {rt,db,api,onDevice} from './state.mjs'
import {placeById} from './data.mjs'
import {plus,today,when,eventTime,previewImport} from './domain.mjs'
import {$,btn,esc,row,form,select,field,input,check,note,status,dialog,hint,section,ask,register,closeAll,render,toast,showError} from './ui.mjs'
import {addEvents,saveCalendar} from './agenda.mjs'
import {releasePlan} from './booking-tools.mjs'

export function scanControls(){
 if(!onDevice())return note('也可以用手机相册的文字识别复制预约日期和时段。','full fine')
 return `<div class="full ocr-box">${field('从预约截图读取',input('reservationImage','','file','accept="image/png,image/jpeg,image/webp"'),'','请选择单场记录，建议先裁去姓名、学号和入场码。图片仅交给本机 Windows 识别，不会保存。')}<p role="status" class="muted fine" data-ocr hidden></p></div>`
}
async function asPNG(file){
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>14*1024*1024)throw Error('请选择 14 MB 内的 PNG、JPEG 或 WebP 图片。')
 const bitmap=await createImageBitmap(file).catch(()=>null)
 if(!bitmap)throw Error('未能打开图片，请重新截图。')
 try{
  if(bitmap.width*bitmap.height>45000000)throw Error('图片过大，请先裁切至预约结果区域。')
  let scale=Math.min(1,2600/Math.max(bitmap.width,bitmap.height),Math.sqrt(4600000/(bitmap.width*bitmap.height)))
  const canvas=document.createElement('canvas')
  for(let i=0;i<4;i++){
   canvas.width=Math.floor(bitmap.width*scale);canvas.height=Math.floor(bitmap.height*scale)
   const ctx=canvas.getContext('2d')
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)
   ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
   const data=canvas.toDataURL('image/png').split(',')[1]
   if(data&&data.length<5589000)return data
   scale*=.8
  }
  throw Error('图片太大，请裁切后重试。')
 }finally{bitmap.close()}
}
async function scanReservation(_,el){
 const file=el.files?.[0],f=el.form
 if(!file||!f)return
 const box=$('[data-ocr]',f),field=f.elements.confirmation,submit=$('[type=submit]',f)
 if(field.value&&!await ask('用截图替换刚才的文字？','识别成功后会把日期、时段和地点填到下方，供你核对。','识别')){el.value='';return}
 const old=field.value
 el.disabled=true;submit.disabled=true;field.readOnly=true
 f.elements.confirmed.checked=false
 $('.error',f).hidden=true;box.hidden=false;box.textContent='正在用本机中文组件识别…'
 try{
  const image=await asPNG(file)
  if(!f.isConnected)return
  const {slot}=await api('ocr/reservation',{consent:true,image})
  if(!f.isConnected||field.value!==old)return
  field.value=['使用日期：'+slot.date,'使用时段：'+slot.start+'–'+slot.end,slot.location?'地点：'+slot.location:''].filter(Boolean).join('\n')
  box.textContent=(slot.inferred?'原图未写年份，已按当前日期推算。':'')+'请逐项核对日期、时间和场地。'
  field.focus()
 }catch(e){box.textContent='未更改已有文字。';showError(e,f)}
 finally{el.value='';el.disabled=false;submit.disabled=false;field.readOnly=false}
}
export function reserveReminder(id){
 const venues=Object.values(placeById).filter(p=>p.sports)
 const body=field('想预约的场馆',select('venue',[['','待选场馆'],...venues.map(p=>[p.id,p.name])],id),'full')+
  field('计划使用日期',input('useDay',plus(today(),1),'date','required min="'+today()+'"'),'full')+
  field('提前几天放号',input('days','','number','min="0" max="30" step="1" placeholder="当天填 0" required'))+
  field('放号时刻',input('openAt','','time','required'))+
  field('提前提醒',select('lead',[[0,'准时'],[5,'5 分钟'],[10,'10 分钟'],[15,'15 分钟'],[30,'30 分钟'],[60,'1 小时']],5))+
  field('每周重复',select('count',[[1,'仅本次'],[2,'共 2 次'],[4,'共 4 次'],[8,'共 8 次'],[16,'共 16 次']],1))+
  field('计划开始（可选）',input('useFrom','','time'))+field('计划结束（可选）',input('useUntil','','time'))+
  `<div class="full" data-release aria-live="polite"></div>`+
  `<div class="full">${check('known','已在体适能或场馆公告核对本次放号规则',false,'yes','required')}</div>`+
  note('只添加放号提醒。填写预计使用时段后，还会检查是否和课表、考试或其他日程重叠。','fine full')
 const el=dialog('提醒我去预约',form('reserveReminder',body,'保存提醒',btn('取消','close')),'editor')
 const f=$('form',el),preview=$('[data-release]',f)
 function inspect(){
  const v=Object.fromEntries(new FormData(f))
  if(!v.openAt||!v.useDay||v.days===''){preview.innerHTML='';return}
  try{
   const plan=releasePlan(v,placeById[v.venue]?.name,db.events)
   const warnings=plan.flatMap(p=>p.conflicts.map(item=>p.date+' '+item.title+' '+eventTime(item)))
   preview.innerHTML=hint('首次提醒　'+when(plan[0].trigger)+(plan.length>1?'，共 '+plan.length+' 次。':''),'Bell')+
    (warnings.length?hint('计划时段冲突　'+warnings.slice(0,4).join('、'),'TriangleAlert','warn'):'')
  }catch(e){preview.innerHTML=note(e.message)}
 }
 f.addEventListener('input',inspect);f.addEventListener('change',inspect)
}
register({releaseCalendar:(_,b)=>saveCalendar(b.closest('dialog').events,'体适能预约提醒')},{
 async reserveReminder(v,f){
  if(!v.known)throw Error('请核对场馆的放号规则。')
  const plan=releasePlan(v,placeById[v.venue]?.name,db.events)
  const conflicts=plan.filter(p=>p.conflicts.length)
  if(conflicts.length&&!await ask('计划使用时段有冲突',conflicts.length+' 个场次会与日程重叠。是否保留放号提醒？','保存提醒'))return
  const rows=plan.map(r=>r.reminder)
  const {fresh}=previewImport(rows,db.events)
  if(!fresh.length)throw Error('已有相同放号提醒，请在日程中查看。')
  if(!await addEvents(rows,'预约提醒'))return
  closeAll();rt.date=fresh[0].date;render()
  const el=dialog('已保存 '+fresh.length+' 条提醒',note('首条提醒时间为 '+when(fresh[0].start?Date.parse(fresh[0].date+'T'+fresh[0].start+':00+08:00')-fresh[0].lead*60000:0)+'。')+
   hint('手机日历需要导入日历文件。放号后请自行在体适能完成预约。','Bell')+
   `<div class="mini-actions">${btn('导入系统日历','releaseCalendar','','CalendarPlus','btn primary')}${btn('查看日程','go','study/agenda?date='+fresh[0].date,'CalendarDays')}</div>`)
  el.events=fresh
 }
},{},{reservationImage:scanReservation})
