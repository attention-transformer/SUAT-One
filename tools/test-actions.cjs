const {run,day,sampleMail,caseRoot}=require('./browser-kit.cjs')
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict')
const dataFile=(name,body,mimeType='text/csv')=>({name,mimeType,buffer:Buffer.from(body)})
const conf=(process.env.CASES||'').split(' ').filter(Boolean)
const pick=name=>!conf.length||conf.includes(name)
const stages=[]
let at
async function exercise(ui,create){
 const {p,go,click,main,top,choose,inModal,fill,change,send,close,noDialog,expect,errors,screenshot,inspect,fileMode,width}=ui
 const shot=async label=>{at=label;const problems=await inspect(at);if(problems.length||process.env.SHOTS==='yes')await screenshot(label);assert.deepEqual(problems,[]);stages.push(width+' '+label)}
 const clear=ui.discardDialogs
 const save=async(action,filename)=>{
  const [d]=await Promise.all([p.waitForEvent('download'),action()])
  const dest=path.join(caseRoot,width+'-'+filename)
  await d.saveAs(dest);await d.delete()
  assert((await fs.stat(dest)).size>0)
  return dest
 }
 const submitEvent=async(title='')=>{
  if(title)await fill('title',title)
  await send('eventEditor')
  await p.locator('dialog[open] [data-form=eventEditor]').waitFor({state:'hidden'})
 }
 const selectFile=async(name,file)=>top().locator('[name='+name+']').setInputFiles(file)
 const runCsv=async(mode,str)=>{
  at='import '+mode;await click('import')
  await change('mode',mode)
  await selectFile('file',Array.isArray(str)?str.map((body,i)=>dataFile('test-'+i+'.csv',body)):dataFile('test.csv',str))
  if(['教务','教室'].includes(mode))await top().locator('[name=termVerified]').check()
  await send('readExport')
  await inModal('commitImport').waitFor()
  if(Array.isArray(str))await expect('dialog[open]',/合并了 2 份表，去除 [1-9]\d* 个重复时段。识别了 3 个教学地点/)
  await shot('preview-'+mode)
  await choose('commitImport')
  await noDialog()
  await p.waitForTimeout(100)
 }
 const schedule='课程名称,教学班代码,授课校区,日期时间地点人员\n概率论,ABC123,光明校区,1~4周 星期一 1~2节 天璇楼-101\n高数,ABC456,光明校区,1~8(单)周 星期二 3~4节 天枢楼-203'
 if(pick('study')){
  at='agenda';await go('study/agenda')
  await click('new');await fill('title','自习与复习 <安全>');await fill('date',day())
  await fill('start','07:00');await fill('end','08:00')
  await change('every','7');await fill('until',day(14))
  await shot('repeat');await submitEvent();await noDialog()
  await expect('main',/自习与复习 <安全>/)
  await click('event');await expect('h2,strong,h3',/自习与复习/,top())
  const single=await save(()=>choose('oneICS'),'event.ics')
  assert.match(await fs.readFile(single,'utf8'),/BEGIN:VEVENT/i)
  await choose('finish');await noDialog()
  await go('study/week');await click('calendarExport')
  await top().locator('[name=done]').check()
  const cal=await save(()=>send('exportCalendar'),'term.ics')
  assert.equal((await fs.readFile(cal,'utf8')).match(/BEGIN:VEVENT/ig)?.length,3)
  await noDialog();await runCsv('课程','课名,日期,节次,开始,结束,地点\n数据结构,'+day()+',,10:15,11:55,天璇楼')
  await expect('main',/数据结构/);await shot('timetable')
  if(width<700){
   const pane=p.locator('.mobile-week'),date=p.locator('[name=datepick]'),old=await date.inputValue()
   const swipe=async(a,b)=>pane.evaluate((el,[x,y])=>{
     const at=clientX=>({identifier:4,target:el,clientX,clientY:330})
     function touch(type,point){
       const key=type==='touchstart'?'touches':'changedTouches'
       try{return new TouchEvent(type,{[key]:[new Touch(point)],bubbles:true})}
       catch(err){
         // Windows WebKit has Touch but does not expose a constructible Touch.
         if(!(err instanceof TypeError||err instanceof ReferenceError))throw err
         return Object.assign(new Event(type,{bubbles:true}),{touches:[],changedTouches:[],[key]:[point]})
       }
     }
     el.dispatchEvent(touch('touchstart',at(x)))
     el.dispatchEvent(touch('touchend',at(y)))
   },[a,b])
   const weekAhead=new Date(Date.parse(old)+7*86400000).toISOString().slice(0,10)
   const changed=target=>p.waitForFunction(d=>document.querySelector('[name=datepick]').value===d,target,{timeout:1500})
   await swipe(270,80);await changed(weekAhead);assert.equal(await date.inputValue(),weekAhead)
   await swipe(80,270);await changed(old);assert.equal(await date.inputValue(),old)
  }
  await go('study/exams');await runCsv('考试','考试科目,考试时间,考试地点,座位号,学期\n大学外语,'+day(7)+' 09:00-11:00,图书馆,08,当前学期\n程序设计,'+day(77)+' 09:00-11:00,图书馆,12,下一学期')
  await change('examTerm','当前学期',p);await expect('main',/大学外语/);assert.doesNotMatch(await p.locator('main').innerText(),/程序设计/)
  const exams=await save(()=>click('examExport'),'exam.ics')
  assert.equal((await fs.readFile(exams,'utf8')).match(/BEGIN:VEVENT/ig)?.length,1)
  await click('event');await expect('dialog[open]',/08/);await close()
  await go('study/grades');at='grades'
  await click('newGrade','');await fill('title','高等数学');await fill('credits','3');await change('letter','A+')
  await send('grade');await noDialog();await expect('.grade-row',/高等数学/)
  await send('whatIf',p);await expect('#estimate',/后续课程/)
  await runCsv('成绩','名称,学分,期中成绩,学期\n学术英语,2,91,第一学期')
  await expect('main',/待出分/)
  await runCsv('成绩','名称,学分,等级,学期,期末成绩\n大学体育,1,P,第一学期,\n学术英语,2,B+,第一学期,87')
  await expect('.grade-breakdown',/91.*87/);assert.equal(await p.locator('.grade-row').count(),3)
  await expect('main',/大学体育/);await shot('grades')
  const exportCsv=await save(()=>click('exportGrades'),'grades.csv')
  assert.match(await fs.readFile(exportCsv,'utf8'),/学术英语/)
  await go('study/rooms')
  await runCsv('教室',[schedule,schedule.replace('天枢楼-203','天枢楼-206')]);await expect('main',/合并了 2 张同学期开课表/)
  await fill('date','2026-08-24',p.locator('[data-form=findRooms]'));await send('findRooms',p)
  await click('roomDetail');await expect('dialog[open]',/无法确认/);await close();await shot('rooms')
  await go('home');await p.reload();await expect('main',/数据结构|自习与复习/)
  console.log(width,'academic & calendar passed')
 }
 if(pick('life')){
  at='campus';await go('campus/services');await click('service','card');await expect('dialog[open]',/校园卡/);await close()
  await click('sports');await expect('dialog[open]',/体适能/);await shot('sports')
  await choose('placeAppointment');await fill('date',day(6));await fill('start','17:00');await fill('end','18:00')
  await submitEvent('已约体育馆');await clear()
  await click('sports');await choose('pasteReservation')
  await shot('reservation-paste')
  await fill('confirmation','已取消  '+day(8)+' 19:00–20:00')
  await top().locator('[name=confirmed]').check();await send('readReservation')
  await expect('.error',/失效/,top())
  await fill('confirmation','预约成功\n订单号：928490261\n使用日期：'+day(8)+'\n时段：19:00–20:00\n场地：羽毛球馆 3 号场\n入场码：646451\n预约人：合成用户甲\n下单时间：'+day()+' 10:30')
  await send('readReservation');await expect('h2',/新建预约/,top())
  const value=async name=>top().locator('[name='+name+']').inputValue()
  assert.equal(await value('date'),day(8));assert.equal(await value('start'),'19:00');assert.equal(await value('end'),'20:00')
  assert.equal(await value('location'),'羽毛球馆 3 号场')
  assert(await top().locator('[type=submit]').evaluate(el=>{
   const rect=el.getBoundingClientRect()
   return rect.bottom<=innerHeight&&document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)?.closest('button')===el
  }),'reservation confirmation should remain reachable')
  await shot('reservation');await submitEvent();await noDialog()
  await click('sports');await expect('dialog[open]',/羽毛球馆 3 号场/)
  await clear();await go('campus/places');await click('facility','rooms')
  await choose('pasteReservation')
  await fill('confirmation','使用时间：'+day(9)+' 09:00-10:00\n地点：图书馆 305 讨论间')
  await top().locator('[name=confirmed]').check();await send('readReservation')
  await expect('h2',/核对图书馆预约规则/,top());await top().locator('[data-yes]').click()
  await expect('h2',/新建预约/,top());assert.equal(await value('location'),'图书馆 305 讨论间')
  await submitEvent();await noDialog()
  await go('campus/places');await click('facility');await shot('facility');await close()
  await go('campus/bus');at='bus'
  assert.equal(await p.locator('[name=alightAt]').inputValue(),'')
  await change('alightAt','天权区书院',p)
  await expect('#bus-result',/途经站点/)
  await click('reverseBus')
  assert.equal(await p.locator('[name=boardAt]').inputValue(),'天权区书院')
  assert.equal(await p.locator('[name=alightAt]').inputValue(),'瑶光区')
  await send('busFind',p)
  await expect('#live-bus .arrival-heading',/天权区书院/)
  await shot('bus-route')
  await click('cityBus','B929:0')
  const optionCount=name=>top().locator('select[name='+name+'] option').count()
  assert.equal(await optionCount('destination'),13)
  await change('boarding','11');assert.equal(await optionCount('destination'),2)
  await choose('cityDirection','B929:1');assert.equal(await optionCount('destination'),8)
  await expect('dialog[open]',/深理工明珠校区 → 深理工西门/);await shot('cross-campus')
  await send('cityPlan')
  assert.equal(await value('location'),'深理工明珠校区')
  assert.equal(await value('start'),'')
  await fill('date',day(13));await fill('start','12:30');await submitEvent();await clear()
  await click('cityBus','M176:0')
  await expect('dialog[open]',/第 2 站/);assert.equal(await value('boarding'),'1')
  await choose('cityDirection','M176:1')
  await expect('dialog[open]',/没有「深理工西丽校区」站/);await shot('xili-return');await clear()
  await p.keyboard.press('Control+k')
  await fill('globalQuery','西门到明珠怎么坐车')
  await expect('#global-results',/B929/)
  await top().locator('[data-act=cityBus][data-id="B929:0"]').click()
  await expect('dialog[open]',/深理工西门 → 深理工明珠校区/);await clear()
  await click('busEdit');await fill('times','07:30 07:30 11:00 21:50');await fill('date',day(1))
  await send('recordBus');await noDialog();await expect('main',/21:50/);await shot('bus')
  await click('busEvent');await submitEvent('乘校巴');await clear()
  await go('campus/fresh');at='fresh'
  const first=p.locator('[name=checklistItem]').first()
  await first.check();await p.reload()
  await first.waitFor();assert(await first.isChecked())
  await go('campus/life');at='ledger'
  await click('ledger');await fill('amount','19.50');await fill('note','午餐测试');await send('bill');await noDialog()
  await expect('main',/午餐测试/);await click('budget');await fill('budget','850');await send('budget');await noDialog()
  await shot('life')
  const ledger=await save(()=>click('exportBills'),'expense.csv')
  assert.match(await fs.readFile(ledger,'utf8'),/19\.50/)
  console.log(width,'campus tasks passed')
 }
 if(pick('explore')){
  at='mentor';await go('explore/mentors');await fill('exploreQuery','OCT',p)
  await p.waitForTimeout(260);await click('mentor');await expect('dialog[open]',/教师主页/)
  await shot('mentor');await choose('mentorLead')
  await fill('note','进一步了解招生方向');await fill('date',day(9));await send('editLead');await clear()
  await go('explore/trail');await click('leadDetail');await expect('dialog[open]',/进一步了解/);await clear()
  at='papers';await go('explore/papers')
  if(!fileMode){await fill('paperTerms','study',p);await send('paperLookup',p);await expect('main',/Sample offline study/)}
  await click('paper');await choose('star');await shot('publication');await clear()
  at='board';await go('explore/board');await click('postEdit')
  await fill('title','三人英语角');await fill('text','周六阅读交流，欢迎来讨论。');await fill('date',day(1))
  await fill('time','19:30');await fill('location','图书馆');await send('editPost')
  await choose('postShare');await shot('share')
  const qr=await save(()=>top().locator('a[download]').click(),'share.png')
  await clear();at='receive QR'
  const second=await create(width)
  try{
   await second.go('explore/board');await second.click('postReceive')
   await second.top().locator('input[name=picture]').setInputFiles(qr)
   await second.send('readPost');await second.p.locator('[data-accept]').click();await second.noDialog()
   await second.expect('main',/三人英语角/)
   assert.deepEqual(second.errors,[])
  }finally{await second.p.close()}
  console.log(width,'mentors, papers, QR exchange passed')
 }
 if(pick('inbox')){
  at='news';await go('inbox/news');await click('digest')
  await shot('digest')
  // The bundled news is a snapshot. A new week may genuinely have no entries.
  if(!await top().locator('[data-act=digestExport]').count()){
   await expect('dialog[open]',/这一段时间暂未收录/)
   await top().getByRole('button',{name:'最近有记录的一天',exact:true}).click()
   await top().locator('[data-act=digestExport]').waitFor()
  }
  const file=await save(()=>choose('digestExport'),'report.txt')
  assert.match(await fs.readFile(file,'utf8'),/深理日常/)
  await clear();await click('feedSources');await shot('feeds')
  await fill('findSource','博士招生公告')
  await expect('[data-source-count]',/显示 1 个栏目/,top())
  await expect('.source-list',/最近标注 20\d\d-\d\d-\d\d/,top())
  await change('sourcePeriod','older')
  await expect('[data-source-count]',/日期较早/,top())
  await change('sourcePeriod','');await fill('findSource','图书馆')
  await choose('onlySource','l8')
  await expect('.source-limit',/图书馆/);await click('resetNews');await clear()
  at='notice capture';await click('captureNotice');await fill('sent',day(4))
  await fill('message','奖学金说明会\n时间：明天 09:30-11:00。地点：天枢楼。报名截止：今天 18:00。')
  await send('parseNotice');await expect('dialog[open]',/09:30.*11:00/)
  await shot('pasted');await choose('useNotice','event')
  assert.equal(await top().locator('[name=date]').inputValue(),day(5))
  assert.equal(await top().locator('[name=end]').inputValue(),'11:00')
  assert.equal(await top().locator('[name=location]').inputValue(),'天枢楼')
  await submitEvent();await choose('useNotice','deadline');await submitEvent();await clear()
  at='inbox';await go('inbox/mail')
  if(!fileMode){
    await click('connection');await choose('approvalNote');await expect('dialog[open]',/移除等待标记/)
    await shot('approval');await clear()
  }
  at='mail upload';await click('mailImport')
  await selectFile('files',dataFile('letters.json',JSON.stringify([sampleMail]),'application/json'))
  await send('letters');await choose('confirmLetters');await noDialog()
  await expect('main',/校内学术讲座预告/)
  await click('letter');await expect('dialog[open]',/报名截止/)
  await shot('mail');await choose('mailDate')
  await submitEvent('讲座提醒');await clear()
  at='watch folder';await click('chooseFolder');await choose('pickFolder')
  await expect('main',/Folder sample 0/)
  await p.evaluate(()=>window.testAddFile());await click('readFolder')
  await expect('main',/Folder sample 1/);await shot('folder')
  await click('readFolder');await p.waitForTimeout(140);assert.equal(await p.locator('main [data-act=letter]').count(),3)
  await click('stopFolder');await p.reload();await expect('main',/Folder sample 0/)
  if(!fileMode)await expect('main',/等待审批|审批通过/)
  console.log(width,'feed & email passed')
 }
 if(pick('settings')){
  at='search';await go('home');await p.keyboard.press('Control+k');await fill('globalQuery','怎么借书')
  await expect('#global-results',/图书/);await shot('search');await clear()
  at='bookmarks';await go('me/saved');await click('editLink')
  await fill('title','个人课程资料');await fill('url','https://www.suat-sz.edu.cn/')
  await send('customLink');await noDialog();await expect('main',/个人课程资料/)
  at='settings';await go('me/settings')
  await click('profileEdit');await fill('name','晴天');await fill('college','曙光书院');await send('profileEdit')
  await noDialog();await click('theme','dark');await shot('night');await p.reload();await expect('main',/晴天/)
  await click('backup')
  if(await top().locator('[name=mail]').count())await top().locator('[name=mail]').check()
  const key='local-test-only-177'
  await fill('secret',key);await fill('repeat',key)
  const backup=await save(()=>send('backup'),'backup.suat');await clear()
  const content=await fs.readFile(backup,'utf8');assert.doesNotMatch(content,/晴天|个人课程资料|local-test-only|校内学术讲座预告/)
  if(pick('life')){
   const {decodeBackup}=await import('../public/app/backup.mjs')
   const fields=(await decodeBackup(new Uint8Array(await fs.readFile(backup)),key)).data
   assert.doesNotMatch(JSON.stringify(fields),/928490261|646451|合成用户甲/)
   assert(fields.events.some(e=>e.source==='体适能记录'&&e.location==='羽毛球馆 3 号场'))
   assert(fields.events.some(e=>e.source==='预约记录'&&e.location==='图书馆 305 讨论间'))
  }
  const other=await create(width)
  try{
   at='encrypted restore';await other.go('me/settings');await other.click('restore')
   await other.top().locator('[name=backupFile]').setInputFiles(backup)
   await other.fill('secret',key);await other.send('restore')
   await other.p.locator('[data-replace]').click();await other.noDialog()
   await other.p.reload();await other.expect('main',/晴天/)
   await other.go('me/saved');await other.expect('main',/个人课程资料/)
   if(pick('inbox')){await other.go('inbox/mail');await other.expect('main',/校内学术讲座预告/)}
   if(pick('study')){await other.go('study/grades');await other.expect('main',/高等数学/)}
   if(pick('explore')){await other.go('explore/board');await other.expect('main',/三人英语角/)}
   assert.deepEqual(other.errors,[])
  }catch(e){console.log(await other.top().innerText({timeout:300}).catch(()=>''));throw e}finally{await other.p.close()}
  console.log(width,'search, profile & backup roundtrip passed')
 }
 assert.deepEqual(errors,[])
}
run(async({create,fileMode})=>{
 for(const width of (process.env.SIZES||'1440 390').split(' ').map(Number)){
  const ui=await create(width)
  try{await exercise(ui,create)}
  catch(e){
   console.log('Failed at',at,ui.p.url(),ui.errors)
   console.log((await ui.p.locator('body').innerText()).slice(-650))
   await ui.screenshot('failed');throw e
  }finally{await ui.p.close()}
 }
 await fs.writeFile('work/report-actions'+(fileMode?'-offline':'')+'.json',JSON.stringify(stages,null,2))
}).catch(e=>{console.error(e);process.exitCode=1})

