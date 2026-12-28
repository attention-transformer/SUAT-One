'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path'),fs=require('node:fs/promises')
const {mailService,merge}=require('../server/mail.cjs')
const {MailError,classify,envFor}=require('../server/cli.cjs')
const {pullMail}=require('../server/wecom-mail.cjs')
const {createVault}=require('../server/vault.cjs')
const {parseEml,parseFiles,identity}=require('../public/lib/mail-import.js')
require('../public/lib/mail-classify.js')
require('../public/lib/mail-notices.js')
const start=Date.parse('2026-12-26T03:00:00Z')
const message=(v=1)=>({messageId:'item-'+v+'@test.local',subject:'合成测试 '+v,senderName:'测试中心',body:'模拟通知',date:new Date(start+60000*v).toISOString()})
function setup(){
 const state={t:start,changes:[],pulls:[],attempts:0,auth:false,fail:'',stored:null}
 const cli={
  status:async()=>state.auth,version:async()=>'1.0.0',authorize:async()=>{state.attempts++;if(state.fail)throw new MailError(state.fail);state.auth=true},
  diagnose:async()=>[{name:'模拟环境',result:'PASS'}],
  pull:async q=>{state.pulls.push(q);if(state.fail)throw new MailError(state.fail);return {messages:[message(1),message(state.pulls.length)],nextSince:q.now.toISOString()}},
  forget:async()=>{state.auth=false}
 }
 const vault={supported:true,read:async()=>state.stored,save:async data=>{if(state.full)throw Error();state.stored=structuredClone(data)},clear:async()=>{state.stored=null}}
 const create=()=>mailService({cli,vault,change:(...e)=>state.changes.push(e),clock:()=>state.t})
 return {s:create(),state,create,cli,vault}
}
const options={minutes:1,days:7,auto:true,keep:true}
test('本机检查和二维码确认不会读取真实或模拟的收件箱',async()=>{
 const {s,state}=setup()
 await s.boot();s.check();assert(!s.connect());await s.idle()
 assert(!s.status().auth);assert.equal(state.attempts,0)
 s.connect();await s.idle();assert(s.status().auth);assert(!s.status().readable)
 s.diagnose();await s.idle();assert.equal(s.status().diagnosis.length,1)
 assert.equal(state.pulls.length,0);assert.equal(state.attempts,1)
 await s.shutdown()
})
test('审批不通过时保持暂停，禁止循环重试授权',async()=>{
 const {s,state}=setup()
 state.fail='approval';s.connect();await s.idle()
 assert.equal(s.status().lastIssue.key,'approval');assert(s.status().paused)
 for(let i=0;i<10;i++){state.t+=1000000;s.tick()}
 assert.equal(state.attempts,1);assert.equal(state.pulls.length,0)
 assert(!s.status().qr);assert(!s.status().auth)
 for(const text of ['待学校审批','管理员审批中','approval required','等待审批','pending approval'])assert.equal(classify(text).id,'approval')
 assert.equal(classify('邮箱读取权限不足，模拟敏感内容').id,'denied')
 assert(!classify('邮箱读取权限不足，模拟敏感内容').message.includes('模拟敏感内容'))
 await s.shutdown()
})
test('自动收信只在开启后工作，去重、重启、变更范围、暂停与断开',async()=>{
 const {s,state,create}=setup();state.auth=true;await s.boot()
 s.tick();assert.equal(state.pulls.length,0)
 s.configure(options);await s.idle()
 s.tick();await s.idle()
 assert.equal(state.pulls.length,1);assert.equal(s.status().count,1);assert.equal(s.status().newCount,1)
 assert(s.status().readable);const checkpoint=s.status().since
 state.t+=59999;s.tick();assert.equal(state.pulls.length,1)
 state.t+=1;s.tick();await s.idle()
 assert.equal(state.pulls[1].since,checkpoint)
 assert(state.pulls[1].known.has(message().messageId));assert.equal(s.status().count,2)
 assert.equal(s.status().newCount,1);assert(state.stored)
 await s.shutdown()
 const next=create();await next.boot();assert.equal(next.list().items.length,2);assert(next.status().auto)
 next.tick();await next.idle();assert.equal(state.pulls.length,3)
 next.configure({...options,days:10});await next.idle();next.tick();await next.idle()
 assert.equal(state.pulls.at(-1).since,'')
 await next.stopAuto();state.t+=700000;next.tick();assert.equal(state.pulls.length,4)
 await next.forget(true);assert.equal(next.list().items.length,0);assert.equal(state.stored,null);assert.equal(state.auth,false);await next.shutdown()
})
test('网络异常退避，部分数据、权限失效和持久保存失败不越过检查点',async()=>{
 const {s,state}=setup();state.auth=true;s.configure(options);await s.idle()
 s.tick();await s.idle();const base=s.status().since
 state.t+=60000;state.fail='network';s.tick();await s.idle()
 assert.equal(s.status().since,base);assert.equal(s.status().next,state.t+60000)
 state.t+=60000;s.tick();await s.idle();assert.equal(s.status().next,state.t+120000)
 for(const stage of ['partial','expired','denied','unbound','account','approval']){
  state.fail=stage
  s.pull();await s.idle();assert.equal(s.status().since,base);assert(s.status().paused);assert.equal(s.status().next,0);assert(!s.status().readable)
 }
 state.full=true;state.fail=''
 s.pull();await s.idle();assert.equal(s.status().lastIssue.key,'io');assert.equal(s.status().since,base)
 assert.equal(s.list().items.length,1);await s.shutdown()
})
test('不支持或异常参数、中途停止不继续读取',async()=>{
 const {s,state,cli}=setup()
 assert.throws(()=>s.configure({...options,minutes:0}))
 assert.throws(()=>s.configure({...options,days:190}))
 state.auth=true
 cli.pull=async({signal})=>new Promise((res,rej)=>{
   if(signal.aborted)rej(new MailError('cancelled'))
   else signal.addEventListener('abort',()=>rej(new MailError('cancelled')),{once:true})
 })
 s.configure(options);await s.idle();s.tick();await s.cancel()
 assert.equal(s.status().lastIssue.key,'cancelled');assert.equal(s.status().activity,'');assert(s.status().paused);assert.equal(s.status().next,0)
 await s.shutdown()
})
test('读取分页、去重和正文对齐，使用一小时重叠，没有发送及修改命令',async()=>{
 const calls=[]
 const run=async args=>{
  const [group,cmd,,value]=args,v=JSON.parse(value)
  assert.equal(group,'mail');assert(['search','get'].includes(cmd))
  calls.push({cmd,v})
  if(cmd==='search'){
   const item={mail_id:v.cursor?'two':'one',subject:'合成示例',send_time:'2026-12-26 10:30:15'}
   return JSON.stringify({has_more:!v.cursor,total_count:2,next_cursor:v.cursor?'':'page-2',mails:[item]})
  }
  return JSON.stringify({mail_list:v.mail_ids.map(id=>({ori_mail_id:id,content:'body-'+id,attachments:[{name:'sample.pdf'}]})).reverse()})
 }
 const a=await pullMail({run,days:7,now:new Date(start)})
 assert.equal(a.messages.length,2)
 assert.equal(a.messages[0].body,'body-one');assert.deepEqual(a.messages[0].attachments,['sample.pdf'])
 assert.equal(a.messages[1].body,'body-two');assert.equal(calls[0].v.begin_time,'2026-12-19 11:00:00')
 assert.deepEqual(calls[0].v.folder_names,['收件箱'])
 calls.length=0
 const b=await pullMail({run,days:7,since:a.nextSince,now:new Date(start+5*60000),known:new Set(a.messages.map(m=>m.messageId))})
 assert.equal(calls[0].v.begin_time,'2026-12-26 10:00:00');assert.equal(calls.length,2)
 assert.equal(b.messages.length,0)
})
test('分页截断、缺少正文或重复游标一律不前移',async()=>{
 for(const result of [{has_more:false,notice:'返回条数受限'},{has_more:false,total_count:4,mails:[]},{has_more:true,next_cursor:'same'},{mails:[]},{has_more:false,mails:[{mail_id:'a'}]}]){
  await assert.rejects(()=>pullMail({run:async()=>JSON.stringify(result),days:1,now:new Date(start)}))
 }
 assert.equal(merge([message(1),message(2)],[message(1)]).items.length,2)
})
test('本地邮件导入 CN 主题、时间与链接，附件和重复身份',async()=>{
 const subject='讲座通知 12月30日报告'
 const mail=['From: Test <test@example.test>','Message-ID: <SIMPLE@EXAMPLE.TEST>','Date: Sun, 20 Dec 2026 10:00:00 +0800','Subject: =?UTF-8?B?'+Buffer.from(subject).toString('base64')+'?=','Content-Type: text/plain; charset=utf-8','Content-Transfer-Encoding: 8bit','','讲座时间：2026年12月30日 15:00，地点：天璇楼 201。'].join('\r\n')
 const f=new File([mail],'test.eml',{type:'message/rfc822'})
 const {rows,errors}=await parseFiles([f])
 assert.deepEqual(errors,[]);assert.equal(rows[0].subject,subject)
 assert.equal(identity(rows[0]),'id:SIMPLE@example.test')
 assert(globalThis.CampusNotices.analyze(rows[0]).event?.iso?.includes('2026-12-30'))
 assert(globalThis.CampusClassify.classify(rows[0],{}).type)
})
test('Windows 用户缓存仅保留受保护副本，隔离目录里往返与清理',{skip:process.platform!=='win32'},async()=>{
 const parent=path.resolve('work')
 await fs.mkdir(parent,{recursive:true})
 const dir=await fs.mkdtemp(path.join(parent,'test-vault-'))
 const v=createVault(dir)
 try{
  await v.save({items:[message(1)],keep:true})
  const bytes=await fs.readFile(path.join(dir,'mail-cache.dpapi'))
  assert(!bytes.includes(Buffer.from(message(1).subject)))
  assert.deepEqual((await v.read()).items,[message(1)])
  await v.clear();assert.equal(await v.read(),null)
 }finally{await v.clear();await fs.rmdir(dir)}
})

