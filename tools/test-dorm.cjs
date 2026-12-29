'use strict'
const assert=require('node:assert/strict')
const {run,day}=require('./browser-kit.cjs')
async function test(ui){
 const {p,go,click,choose,fill,change,send,top,close,noDialog,errors,width}=ui
 const shot=async name=>{
  assert.deepEqual(await ui.inspect(name),[])
  if(process.env.SHOTS)await ui.screenshot(name+'-'+width)
 }
 const monday=((8-new Date(day()+'T12:00:00Z').getUTCDay())%7)||7
 const date=day(monday)
 const file='课程名称,教学班代码,授课校区,日期时间地点人员\n线性代数,ABC123,光明校区,1~4周 星期一 1~2节 天璇楼-101\n高数,ABC456,光明校区,1~4周 星期一 5~6节 天璇楼-101'
 await go('study/rooms');await click('import');await change('mode','教室')
 await fill('first',date);await fill('last',day(monday+35))
 await top().locator('input[type=file]').setInputFiles({name:'rooms.csv',mimeType:'text/csv',buffer:Buffer.from('\ufeff'+file)})
 await top().locator('[name=termVerified]').check()
 await send('readExport');await choose('commitImport');await noDialog()
 await click('findStudyTime')
 await fill('date',date);await fill('from','08:30');await fill('until','15:00');await change('span','90');await send('studyWindow')
 await top().getByText(/10:00–11:30/).first().waitFor()
 await shot('study-windows')
 await choose('roomDetail');await top().getByText('所选时段　10:00–11:30',{exact:true}).waitFor()
 await close();await close()
 await go('campus/places');await click('chooseHours')
 await fill('date',date);await fill('at','08:00');await change('category','餐饮');await send('chooseHours')
 assert.equal(await top().locator('[data-hours] > .row').count(),2)
 await shot('dining-hours')
 await choose('facility','eat-court17');await top().getByText(/两个来源有差异/).waitFor()
 await close();await close()
 await go('campus/life');await click('utilities')
 await fill('water','15.03');await fill('electricity','85.04');await change('position','4')
 await send('splitUtilities')
 await top().getByText(/我分到 ¥25.01/).waitFor()
 await shot('utilities')
 await choose('utilityShare')
 assert.equal(+await top().locator('[name=amount]').inputValue(),25.01)
 await send('bill');await noDialog()
 await p.locator('main').getByText('宿舍账单分摊',{exact:false}).first().waitFor()
 await click('laundryTime');await fill('minutes','35');await fill('location','示例洗衣设备')
 await send('laundry')
 await top().locator('form[data-form=eventEditor]').waitFor()
 assert.equal(await top().locator('[name=lead]').inputValue(),'0')
 await close();await close()
 await top().locator('[data-yes]').click()
 await noDialog()
 await click('repairTicket');await fill('summary','演练故障');await fill('repairCode','AB12');await send('dormRepair')
 await top().locator('form[data-form=eventEditor]').waitFor()
 assert.match(await top().locator('[name=note]').inputValue(),/AB12/)
 await close();await close();await top().locator('[data-yes]').click();await noDialog()
 assert.deepEqual(errors,[])
 console.log('Study windows, dining evidence, cent-accurate share, pickup and repair passed',width)
}
run(async({create})=>{
 for(const width of [390,1366]){
  const ui=await create(width)
  try{await test(ui)}
  catch(e){console.log(ui.errors,(await ui.p.locator('dialog[open]').last().innerText({timeout:500}).catch(()=>'' )).slice(-220));await ui.screenshot('dorm-fail');throw e}
  finally{await ui.p.close()}
 }
}).catch(e=>{console.error(e);process.exitCode=1})
