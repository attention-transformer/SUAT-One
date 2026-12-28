'use strict'
// The test server receives a fake read-only mailbox and never connects to the Internet.
const {EventEmitter}=require('node:events'),assert=require('node:assert/strict')
const {run}=require('./browser-kit.cjs')
let client,arrival=false
const makeImap=options=>client=Object.assign(new EventEmitter(),{capabilities:new Set(['IDLE']),mailbox:{readOnly:true,uidValidity:1n},usable:true,
 async connect(){assert.match(options.auth.user,/@stu\.suat-sz\.edu\.cn$/)},close(){this.usable=false},async mailboxOpen(){return this.mailbox},
 async search(){return arrival?[99,100,101]:[99,100]},async *fetch(range){
  for(const uid of range.split(',').map(Number))yield {uid,envelope:{subject:uid===101?'期末考试安排演练':uid===99?'未注明领域的演练讲座':'虚构的 IMAP 只读演练',date:new Date(),messageId:uid+'@example.invalid',from:uid===99?[{name:'演练联络团队',address:'unit@example.invalid'}]:[{name:'教务处',address:'jwc@example.invalid'}]}}
 }
})
const imapVault={supported:true,read:async()=>null,clear:async()=>{},save:async()=>{throw Error('Default must be memory only')}}
run(async({create,svc})=>{
 for(const width of [390,1366,320,1440]){
  arrival=false
  const mailbox=width===320||width===1440
  const ui=await create(width),{p}=ui
  await ui.go('inbox/mail?link=imap'+(mailbox?'&method=mailbox':''))
  await ui.top().getByText('只读连接学校邮箱',{exact:true}).waitFor()
  assert.deepEqual(await ui.inspect('imap-'+width),[])
  if(process.env.SHOTS)await ui.screenshot('imap-'+width)
  assert(!await ui.top().locator('input[name=keep]').isChecked())
  const chooser=ui.top().locator('[name=imapMethod]:checked')
  assert.equal(await chooser.inputValue(),mailbox?'mailbox':'client')
  await ui.fill('user',mailbox?'20269999':'mock@stu.suat-sz.edu.cn')
  if(mailbox){
   await ui.fill('pass','not-saved')
   await ui.top().locator('input[name=keep]').check()
   await ui.top().locator('input[name=consent]').check()
   await ui.top().locator('[value=client]').check()
   assert.equal(await ui.top().locator('input[name=pass]').inputValue(),'')
   for(const n of ['keep','consent'])assert(!await ui.top().locator('input[name='+n+']').isChecked())
   await ui.top().locator('[value=mailbox]').check()
  }
  await ui.fill('pass','test-only-pass')
  await ui.send('imapConnect')
  assert(await ui.top().isVisible());assert(!svc.imap.status().active)
  await ui.top().locator('input[name=consent]').check()
  await ui.send('imapConnect');await ui.noDialog()
  await p.getByText('虚构的 IMAP 只读演练',{exact:true}).waitFor({timeout:12500})
  await p.locator('#imap-status').getByText('正在监听新邮件').waitFor()
  assert.equal(svc.imap.status().method,mailbox?'mailbox':'client')
  assert.deepEqual(await ui.inspect('imap-read-'+width),[])
  if(process.env.SHOTS)await ui.screenshot('imap-read-'+width)
  if(mailbox){
   await ui.click('filterMail','待确认')
   assert.equal(await p.locator('main [data-act=letter]').count(),1)
   await p.locator('main [data-act=letter]').getByText(/发件人分组和讲座领域待确认/).waitFor()
   await ui.click('letter');await ui.choose('categorize')
   await ui.change('group','学术邮箱')
   await ui.change('subject','数学与统计')
   assert.deepEqual(await ui.inspect('imap-edit-'+width),[])
   if(process.env.SHOTS)await ui.screenshot('imap-edit-'+width)
   await ui.send('mailTypeEditor')
   await ui.top().getByText(/学术邮箱 \/ 数学与统计/).waitFor()
   await ui.close();await p.getByText('没有待确认的分类',{exact:true}).waitFor()
   await ui.click('filterMail','全部')
   await ui.click('connection')
   await ui.top().getByText('邮箱独立密码',{exact:true}).waitFor()
   arrival=true;client.emit('exists')
   await ui.top().getByText(/已自动收到 1 封/).waitFor({timeout:12000})
   await ui.close()
   await p.getByText('期末考试安排演练',{exact:true}).waitFor()
   await p.locator('select[name=mailType]').selectOption('topic/考试')
   assert.equal(await p.locator('main [data-act=letter]').count(),1)
   await p.locator('main [data-act=letter]').getByText(/教务与学院 · 课程与考试/).waitFor()
   await ui.click('letter');await ui.choose('categorize')
   assert(!await ui.top().locator('[name=subject]').isVisible())
   await ui.change('type','讲座')
   assert(await ui.top().locator('[name=subject]').isVisible())
   await ui.send('mailTypeEditor')
   await ui.top().getByText('讲座',{exact:true}).waitFor()
   await ui.close()
   assert.equal(svc.imap.status().autoReceived,1)
   await p.locator('select[name=mailType]').selectOption('全部')
   await p.reload();await p.getByText('期末考试安排演练',{exact:true}).waitFor()
   await p.locator('main [data-act=letter]').filter({hasText:'期末考试安排演练'}).getByText(/讲座/).waitFor()
   await p.locator('main [data-act=letter]').filter({hasText:'未注明领域的演练讲座'}).getByText(/数学与统计/).waitFor()
   await ui.click('filterMail','待确认')
   assert.equal(await p.locator('main [data-act=letter]').count(),1)
   await p.locator('main [data-act=letter]').getByText(/讲座领域待确认/).waitFor()
   await ui.click('filterMail','全部')
   if(process.env.SHOTS)await ui.screenshot('imap-auto-'+width)
  }
  await ui.click('imapCommand','pause')
  await p.locator('#imap-status').getByText('已暂停').waitFor()
  await ui.click('imapCommand','resume')
  await p.locator('#imap-status').getByText('正在监听新邮件').waitFor()
  await ui.click('imapCommand','forget')
  await ui.top().locator('[data-yes]').click()
  await p.getByText('虚构的 IMAP 只读演练',{exact:true}).waitFor({state:'hidden'})
  assert.equal(svc.imap.status().active,false)
  assert(!await p.evaluate(()=>JSON.stringify(localStorage).includes('test-only-pass')))
  assert.deepEqual(ui.errors,[]);await p.context().close()
  console.log('IMAP verified',width)
 }
},{makeImap,imapVault}).catch(e=>{console.error(e);process.exitCode=1})
