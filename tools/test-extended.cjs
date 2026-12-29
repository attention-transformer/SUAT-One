'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path')
const {zipSync,strToU8}=require('fflate')
const {run,caseRoot,day}=require('./browser-kit.cjs')
function makeWorkbook(data){
 const header='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
 const ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main",rel="http://schemas.openxmlformats.org/officeDocument/2006/relationships",pkg='http://schemas.openxmlformats.org/package/2006/relationships'
 const cell=(v,x,y)=>`<c r="${String.fromCharCode(65+x)}${y+1}" t="inlineStr"><is><t>${v}</t></is></c>`
 const sheet=`<worksheet xmlns="${ns}"><sheetData>${data.map((r,i)=>`<row r="${i+1}">${r.map((v,j)=>cell(v,j,i)).join('')}</row>`).join('')}</sheetData></worksheet>`
 return Buffer.from(zipSync({
  '[Content_Types].xml':strToU8(header+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
  '_rels/.rels':strToU8(header+`<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
  'xl/_rels/workbook.xml.rels':strToU8(header+`<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`),
  'xl/workbook.xml':strToU8(header+`<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets><sheet name="教学班" sheetId="1" r:id="rId1"/></sheets></workbook>`),
  'xl/worksheets/sheet1.xml':strToU8(header+sheet)
 }))
}
const school=makeWorkbook([['课程名称','教学班代码','授课校区','日期时间地点人员'],['概率论','ABC123','光明校区','1~4周 星期一 1~2节 天璇楼-101'],['高数','ABC456','光明校区','1~8(单)周 星期二 3~4节 天枢楼-203']])
const list=[]
run(async({create,fileMode})=>{
 for(const width of (process.env.SIZES||'390 1440').split(' ').map(Number)){
  const ui=await create(width)
  const {p,go,main,click,choose,top,send,expect,noDialog,fill,change,close,screenshot,inspect,errors}=ui
  let stage=''
  const check=async label=>{
   stage=label
   const issues=await inspect(label)
   if(issues.length||process.env.SHOTS==='yes')await screenshot(label)
   assert.deepEqual(issues,[]);list.push({width,label})
  }
  const finish=ui.discardDialogs
  const record=async(action,fn)=>{
   const [item]=await Promise.all([p.waitForEvent('download'),action()])
   const dest=path.join(caseRoot,'advanced-'+width+'-'+fn)
   await item.saveAs(dest);await item.delete()
   return dest
  }
  try{
   stage='home links'
   await go('home')
   const testLink=async selector=>{
    const el=p.locator(selector).first()
    await el.scrollIntoViewIfNeeded()
    assert.equal(await el.evaluate(button=>{const box=button.getBoundingClientRect();const hit=document.elementFromPoint(box.left+box.width/2,box.top+box.height/2);return button.contains(hit)}),true)
    await el.click()
   }
   await testLink('.agenda-title a')
   await p.waitForFunction(()=>location.hash==='#study/agenda'&&document.body.dataset.view==='study')
   await testLink('#header .brand')
   await p.waitForFunction(()=>location.hash==='#home'&&document.body.dataset.view==='home')
   await go('study/week');stage='course XLSX'
   await click('import');await change('mode','教务')
   await top().locator('[name=file]').setInputFiles({name:'全校开课表.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:school})
   await top().locator('[name=termVerified]').check();await send('readExport')
   await expect('dialog[open]',/选择自己修读的教学班/)
   const chooseClass=top().locator('.choose-row').filter({hasText:'ABC123'})
   await chooseClass.locator('input').check()
   await fill('selectCourse','高数');await expect('.chosen-courses',/概率论/)
   await check('excel');await choose('commitImport');await noDialog()
   await expect('main',/概率论/);assert.doesNotMatch(await p.locator('main').innerText(),/高数/)
   await click('event')
   await expect('dialog[open]',/教学班/);await finish()
   stage='ICS export';await click('calendarExport')
   await change('range','all');const filename=await record(()=>send('exportCalendar'),'semester.ics')
   const output=await fs.readFile(filename,'utf8')
   assert.equal(output.match(/BEGIN:VEVENT/g)?.length,4)
   assert.match(output,/天璇楼/);assert.match(output,/ABC123/)
   const other=await create(width)
   try{
    stage='ICS import'
    await other.go('study/week');await other.click('import')
    await other.top().locator('[name=file]').setInputFiles(filename)
    await other.send('readExport');await other.expect('dialog[open]',/拟加入 4 项日程/)
    await other.choose('commitImport');await other.noDialog()
    await other.expect('main',/概率论/)
    await other.click('event');await other.expect('dialog[open]',/天璇楼/);await other.expect('dialog[open]',/ABC123/)
    assert.deepEqual(other.errors,[])
   }catch(e){console.log('Second browser',await other.top().innerText({timeout:200}).catch(()=>''));throw e}finally{await other.p.close()}
   console.log(width,'real XLSX and ICS across profiles passed')
   stage='learning';await go('study/planner')
   await click('newTrack');await fill('title','完成第一章习题');await send('addTrack');await noDialog()
   await expect('main',/完成第一章习题/);await click('trackDone')
   await go('study/tools');await click('focusSize','15');await click('focusGo');await click('focusReset')
   await expect('.clock-value',/15:00/)
   const fit=p.locator('form[data-form=fit]')
   await fill('title','测量回归',fit);await fill('xy','1, 3\n2, 5\n3, 7',fit)
   await send('fit',p);await expect('.equation',/2.*1/)
   await click('saveFit')
   const regression=await record(()=>click('fitExport'),'fit.csv')
   assert.match(await fs.readFile(regression,'utf8'),/残差/);await check('laboratory')
   await p.reload();await click('experiments');await expect('dialog[open]',/测量回归/)
   await choose('loadFit');await expect('.equation',/2.*1/)
   stage='sources';await go('campus/handbook');await click('book');await check('book');await finish()
   await go('me/sources');await fill('sourceQuery','图书馆',p);await expect('main',/图书馆/)
   await click('resource');await check('source');await finish()
   stage='subscriptions';await go('inbox/subscriptions');await click('interests')
   await fill('keywords','书院，天枢，暑期');await send('interests');await noDialog();await expect('main',/书院/)
   await go('explore/events');await click('news');await check('event-source');await finish()
   await go('inbox/briefs');await click('news');await expect('dialog[open]',/简报/);await finish()
   stage='global search';await p.keyboard.press('Control+k')
   const searches=['怎么借书','图书馆几点开放','怎么预约羽毛球','校车','宿舍水电','怎么打印','校园卡丢了','粘贴通知','下次考试','明天有课吗','我的邮箱','学分','奖学金','医保','地铁','查重','选课','报修','怎么查快递','VPN']
   for(const q of searches){
    await fill('globalQuery',q)
    await p.locator('.direct-result').first().waitFor()
    assert(!/undefined|NaN/.test(await p.locator('#global-results').innerText()),q)
   }
   await p.keyboard.press('Escape');if(await top().count())await p.keyboard.press('Escape');await noDialog()
   stage='invalid file, intro and controls';await go('study/week')
   await click('import')
   await top().locator('[name=file]').setInputFiles({name:'invalid.xlsx',mimeType:'application/octet-stream',buffer:Buffer.from('not a spreadsheet')})
   await send('readExport');await expect('dialog[open] .error',/Excel/);await check('invalid');await close()
   await go('study/grades');await click('newGrade','');await fill('title','TO BE DISCARDED');await p.keyboard.press('Escape')
   await top().locator('[data-yes]').click();await noDialog()
   assert.doesNotMatch(await p.locator('main').innerText(),/TO BE DISCARDED/)
   assert.deepEqual(errors,[])
   console.log(width,'study tools, source detail, subscriptions, search and invalid inputs passed')
  }catch(e){
   console.error('Failure',stage,width,errors,(await p.locator('body').innerText()).slice(-405));await screenshot('extended-failed');throw e
  }finally{await p.close()}
 }
 await fs.writeFile('work/report-extended'+(fileMode?'-offline':'')+'.json',JSON.stringify(list,null,2))
}).catch(e=>{console.error(e);process.exitCode=1})

