'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),{EventEmitter}=require('node:events')
const {Readable}=require('node:stream'),fs=require('node:fs/promises'),path=require('node:path')
const {imapService,bodyPart,textOnly}=require('../server/imap.cjs')
const {serverFor}=require('../server/main.cjs')
const opts={user:'fixture@stu.suat-sz.edu.cn',pass:'local-test-only',consent:true,keep:false}
function fixture(){
 let now=1798344000000
 const calls=[],saved={value:null},ids=[1,2]
 const vault={supported:true,read:async()=>saved.value,save:async v=>{saved.value=v},clear:async()=>{saved.value=null}}
 let current,settings
 const make=s=>{
  settings=s
  const c=current=Object.assign(new EventEmitter(),{
   usable:true,capabilities:new Set(['IDLE']),mailbox:{uidValidity:1n,readOnly:true},
   async connect(){calls.push('connect')},close(){calls.push('close');c.usable=false;c.emit('close')},
   async mailboxOpen(name,o){assert.equal(name,'INBOX');assert.deepEqual(o,{readOnly:true});return c.mailbox},
   async search(query,o){assert.equal(o.uid,true);assert(query.since instanceof Date);return ids.slice()},
   async *fetch(range,query,o){
    assert.equal(o.uid,true);assert(!query.source);assert(query.bodyStructure)
    c.inFetch=true
    for(const id of range.split(',').map(Number))yield {uid:id,envelope:{subject:'演练消息 '+id,from:[{address:'sender@example.invalid'}]},internalDate:new Date(now-id*1000),
     bodyStructure:{type:'multipart/alternative',childNodes:[{type:'text/plain',part:'1',disposition:'attachment'},{type:'text/html',part:'2'}]}}
    c.inFetch=false
   },
   async download(uid,part,o){
    assert(!c.inFetch);assert.equal(part,'2');assert.equal(o.uid,true);assert.equal(o.maxBytes,96*1024)
    calls.push('body '+uid)
    return {content:Readable.from(['<head>hidden</head><script>unsafe()</script><p>新邮件 &amp; 提醒</p><img src="https://example.invalid/a.jpg">'])}
   }
  })
  return c
 }
 const service=(maker=make)=>imapService({vault,make:maker,clock:()=>now})
 return {ids,vault,make,service,calls,get saved(){return saved.value},get client(){return current},get settings(){return settings},advance:t=>now+=t}
}
test('IMAP 只选正文，不把附件、转发邮件、图片和脚本当成可读内容',()=>{
 assert.equal(bodyPart({type:'message/rfc822',childNodes:[{type:'text/plain',part:'1'}]}),undefined)
 assert.equal(bodyPart({type:'text/plain',parameters:{name:'file.txt'}}),undefined)
 assert.equal(bodyPart({type:'multipart/alternative',childNodes:[{type:'text/html',part:'1'},{type:'text/plain',part:'2'}]}).id,'2')
 assert.equal(textOnly('<html><style>bad</style>你好<br>校园<p>这里</p></html>'),'你好\n校园\n这里')
})
test('IMAP 固定安全端点、仅收件箱、不重复下载、变更通知及断线恢复',async()=>{
 const f=fixture(),svc=f.service()
 await svc.boot()
 for(const other of [{user:'john@example.invalid'},{pass:'123'},{consent:false},{user:'test@stud.suat-sz.edu.cn'}])assert.throws(()=>svc.connect({...opts,...other}))
 assert.equal(f.calls.length,0)
 assert(svc.connect(opts));await svc.idle()
 assert.equal(f.settings.host,'imap.exmail.qq.com');assert.equal(f.settings.port,993)
 assert(f.settings.secure&&f.settings.tls.rejectUnauthorized)
 assert.equal(f.settings.logger,false)
 assert.equal(svc.list().items.length,2);assert.equal(svc.list().items[0].body,'新邮件 & 提醒')
 assert.equal(f.saved,null);assert(svc.status().watching)
 f.ids.push(3);f.client.emit('exists');f.advance(800);svc.tick();await svc.idle()
 assert.equal(svc.list().items.length,3);assert.equal(f.calls.filter(x=>x.startsWith('body')).length,3)
 f.ids.shift();f.client.emit('expunge');f.advance(800);svc.tick();await svc.idle()
 assert.equal(svc.list().items.length,2)
 f.client.emit('error',Error(opts.pass));assert(!svc.status().connected)
 f.advance(31000);svc.tick();await svc.idle()
 assert(svc.status().connected)
 assert.equal(f.calls.filter(x=>x==='connect').length,2)
 assert(!JSON.stringify(svc.status()).includes(opts.pass))
 await svc.interrupt(true);assert.equal(svc.list().items.length,0);assert.equal(svc.status().active,false)
 await svc.shutdown()
})
test('IMAP 选择保存时只向凭据保管库提供授权，暂停及重启均有效',async()=>{
 const f=fixture(),svc=f.service()
 svc.connect({...opts,keep:true});await svc.idle()
 assert.deepEqual(f.saved.items,[]);assert.equal(f.saved.user,opts.user)
 await svc.interrupt();assert(f.saved.paused);await svc.shutdown()
 const s=f.service()
 await s.boot();s.tick();await s.idle();assert.equal(f.calls.filter(x=>x==='connect').length,1)
 assert(s.resume());await s.idle();assert(s.status().connected)
 await s.shutdown()
 const restarted=f.service();await restarted.boot();restarted.tick();await restarted.idle()
 assert(restarted.status().connected)
 await restarted.interrupt(true);assert.equal(f.saved,null);await restarted.shutdown()
})
test('IMAP 授权被拒、非只读连接均停止，不重复尝试，不暴露服务端错误',async()=>{
 for(const denied of [true,false]){
  const f=fixture(),svc=f.service(settings=>{
   const c=f.make(settings)
   if(denied)c.connect=async()=>{f.calls.push('connect');throw Object.assign(Error(opts.pass),{authenticationFailed:true})}
   else c.mailbox.readOnly=false
   return c
  })
  assert(svc.connect({...opts,keep:true}));await svc.idle()
  f.advance(4500000);svc.tick();await svc.idle()
  assert.equal(f.calls.filter(x=>x==='connect').length,1)
  assert(svc.status().paused);assert(!svc.status().active);assert.equal(f.saved,null)
  assert(!JSON.stringify(svc.status()).includes(opts.pass));assert.equal(svc.list().items.length,0);await svc.shutdown()
 }
})
test('IMAP 验证中撤销不会留下过期响应、缓存或开机授权',async()=>{
 let started,resolve
 const f=fixture(),setup=new Promise(r=>started=r),release=new Promise(r=>resolve=r)
 const svc=f.service(settings=>{
  const c=f.make(settings);c.connect=async()=>{started();await release};return c
 })
 svc.connect({...opts,keep:true});await setup
 const removing=svc.interrupt(true);resolve();await removing
 assert(!svc.status().connected);assert(!svc.status().active);assert.equal(f.saved,null);await svc.shutdown()
})
test('独立邮箱密码明示选择，兼容旧专用密码，后台分类只返回汇总状态',async()=>{
 const f=fixture(),s=f.service()
 assert.deepEqual(s.status().methods,['client','mailbox'])
 for(const method of ['sso','',null,{},true])assert.throws(()=>s.connect({...opts,method}))
 assert.throws(()=>s.connect({...opts,method:'mailbox',consent:false}))
 assert.throws(()=>s.connect({...opts,method:'mailbox',user:{toString(){return opts.user}}}))
 assert.equal(f.calls.length,0)
 assert(s.connect({...opts,method:'mailbox'}));await s.idle()
 assert.equal(f.saved,null);assert.equal(s.status().method,'mailbox')
 assert.equal(s.status().classified,2);assert.equal(s.status().autoReceived,0)
 assert.equal(s.status().lastCheck,'connect')
 assert(s.list().items.every(m=>m.imapClass?.type))
 assert.equal(f.settings.auth.pass,opts.pass)
 assert(!JSON.stringify(s.status()).includes('演练消息'))
 f.ids.push(3);f.client.emit('exists');f.advance(800);s.tick();await s.idle()
 assert.equal(s.status().autoReceived,1);assert.equal(s.status().lastCheck,'notify')
 assert.equal(s.status().classified,3)
 f.advance(181000);s.tick();await s.idle()
 assert.equal(s.status().autoReceived,1);assert.equal(s.status().lastCheck,'timer')
 assert.equal(f.calls.filter(x=>x.startsWith('body')).length,3)
 assert(s.pull());await s.idle();assert.equal(s.status().lastCheck,'manual')
 await s.interrupt(true);assert.equal(s.status().classified,0);assert.equal(s.status().autoReceived,0)
 assert(s.connect(opts));await s.idle();assert.equal(s.status().method,'client')
 await s.shutdown()
})
test('独立密码仅在明确勾选后写入保护库，恢复连接保留方式且不把密码传给状态页',async()=>{
 const f=fixture(),s=f.service()
 assert(s.connect({...opts,method:'mailbox',keep:true}));await s.idle()
 assert.equal(f.saved.method,'mailbox');assert.deepEqual(f.saved.items,[])
 await s.shutdown()
 const later=f.service();await later.boot();later.tick();await later.idle()
 assert.equal(later.status().method,'mailbox');assert(later.status().connected)
 for(const secret of [opts.pass,opts.user])assert(!JSON.stringify(later.status()).includes(secret))
 await later.interrupt(true);assert.equal(f.saved,null);await later.shutdown()
 await f.vault.save({...opts,items:[],paused:false})
 const legacy=f.service();await legacy.boot();legacy.tick();await legacy.idle()
 assert.equal(legacy.status().method,'client');assert(legacy.status().connected)
 await legacy.shutdown()
})
test('独立密码失效时停止重试，清理旧授权，不自动切换方法',async()=>{
 const f=fixture();let denied=false
 const svc=f.service(settings=>{
   const client=f.make(settings)
   if(denied)client.connect=async()=>{f.calls.push('denied');throw Object.assign(new Error(opts.pass),{authenticationFailed:true})}
   return client
 })
 svc.connect({...opts,method:'mailbox',keep:true});await svc.idle()
 f.client.emit('error',new Error('offline'));denied=true;f.advance(31000);svc.tick();await svc.idle()
 assert.equal(svc.status().active,false);assert.equal(f.saved,null)
 assert.match(svc.status().issue,/独立密码/);assert(!svc.status().issue.includes(opts.pass))
 f.advance(3600000);svc.tick();await svc.idle();assert.equal(f.calls.filter(c=>c==='denied').length,1)
 assert.equal(svc.list().items.length,0);denied=false
 assert(svc.connect({...opts,method:'mailbox'}));await svc.idle();assert(svc.status().connected)
 await svc.shutdown()
})
test('Windows 独立密码跨服务重启，默认不落盘，自愿加密保存仅含凭据且可清除',{skip:process.platform!=='win32'},async t=>{
 const base=await fs.mkdtemp(path.join(require('node:os').tmpdir(),'suat-imap-fixture-'))
 const vault=require('../server/vault.cjs').createVault(base)
 const f=fixture(),open=()=>imapService({vault,make:f.make})
 const service=open(),later=open()
 t.after(async()=>{
  await service.shutdown();await later.shutdown()
  await vault.clear();await fs.rmdir(base)
 })
 assert(service.connect({...opts,method:'mailbox'}));await service.idle()
 assert(service.status().connected);assert.deepEqual(await fs.readdir(base),[])
 await service.interrupt(true)
 assert(service.connect({...opts,method:'mailbox',keep:true}));await service.idle()
 assert(service.status().connected);assert(service.status().keep)
 await service.shutdown()
 const ciphertext=await fs.readFile(path.join(base,'mail-cache.dpapi'))
 for(const value of [opts.user,opts.pass,'演练消息'])assert(!ciphertext.includes(value))
 const entry=await vault.read()
 assert.deepEqual(entry.items,[]);assert.equal(entry.method,'mailbox')
 await later.boot();later.tick();await later.idle()
 assert(later.status().connected);assert.equal(later.status().method,'mailbox')
 assert.equal(f.settings.auth.user,opts.user);assert.equal(f.settings.auth.pass,opts.pass)
 assert.equal(later.status().classified,2)
 await later.interrupt(true)
 assert.deepEqual(await fs.readdir(base),[])
})
test('本机接口保护 IMAP 授权、脱敏状态、读取与撤销',async t=>{
 await fs.mkdir('work/tests',{recursive:true})
 const base=await fs.mkdtemp(path.resolve('work/tests/imap-')),f=fixture()
 const s=serverFor({updates:false,base,makeImap:f.make,imapVault:f.vault})
 t.after(async()=>{await s.shutdown();await fs.rmdir(base)})
 const url=await s.listen(0)
 const session=await (await fetch(url+'/api/session',{headers:{'x-suat-client':'one'}})).json()
 const query=(route,data,key=session.key)=>fetch(url+'/api/'+route,{method:data?'POST':'GET',
  headers:{'content-type':'application/json',origin:url,'x-suat-key':key},body:data?JSON.stringify(data):undefined})
 assert.equal((await query('imap/connect',opts,'')).status,403)
 assert.equal((await query('imap/connect',{...opts,consent:false})).status,400)
 assert.equal((await query('imap/connect',opts)).status,200)
 await s.imap.idle()
 const status=(await (await query('status')).json()).mail
 assert(status.imap.connected);assert(!JSON.stringify(status).includes(opts.pass));assert(!JSON.stringify(status).includes(opts.user))
 const list=await (await query('mail')).json()
 assert.equal(list.rev,status.rev);assert.equal(list.items.length,2)
 assert.equal((await query('imap/forget',{})).status,400)
 assert.equal((await query('imap/forget',{confirm:true})).status,200)
 assert.equal((await (await query('mail')).json()).items.length,0)
})
