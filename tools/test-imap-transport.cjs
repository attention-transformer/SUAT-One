'use strict'
// A temporary TLS mailbox on loopback. No school account or outbound connection.
// Requires OpenJDK keytool. The test certificate is trusted only by this one client.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const tls=require('node:tls'),assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const {randomUUID}=require('node:crypto')
const {setTimeout:wait}=require('node:timers/promises')
const {ImapFlow}=require('imapflow')
const {imapService}=require('../server/imap.cjs')
const {analyze}=require('../public/lib/mail-notices.js')
function fixture(dir){
 const pfx=path.join(dir,'reader.p12'),pem=path.join(dir,'public.pem')
 const passphrase=randomUUID()
 const base=['-alias','local-reader','-keystore',pfx,'-storetype','PKCS12','-storepass',passphrase]
 const run=args=>execFileSync('keytool',[...args,...base],{windowsHide:true,stdio:'pipe',timeout:25000})
 run(['-genkeypair','-keyalg','RSA','-keysize','2048','-dname','CN=localhost','-ext','SAN=dns:localhost','-validity','1','-noprompt'])
 run(['-exportcert','-rfc','-file',pem])
 return {options:{pfx:fs.readFileSync(pfx),passphrase},ca:fs.readFileSync(pem)}
}
const body=n=>n===2?'模拟人工智能讲座报名。报名截止时间：2026年12月30日 17:00。':'这是模拟通知 '+n+'，图书馆讲座。'
const header='Content-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: 8bit\r\n\r\n'
const literal=s=>'{'+Buffer.byteLength(s)+'}\r\n'+s
function responseToFetch(line,count){
 assert(!/BODY\[/i.test(line),'read must not set the Seen flag')
 const ids=line.match(/UID FETCH ([0-9,:\*]+)/i)[1]
 const picked=ids.split(',').flatMap(range=>range.includes(':')?Array.from({length:count},(_,i)=>i+1):[+range])
 return picked.filter(n=>n>0&&n<=count).map(n=>{
  const parts=['UID '+n]
  const text=body(n)
  if(/BODYSTRUCTURE/i.test(line))parts.push('BODYSTRUCTURE ("TEXT" "PLAIN" ("CHARSET" "utf-8") NIL NIL "8BIT" '+Buffer.byteLength(text)+' 1 NIL NIL NIL NIL)')
  if(/INTERNALDATE/i.test(line))parts.push('INTERNALDATE "27-Dec-2026 08:00:00 +0800"')
  if(/ENVELOPE/i.test(line))parts.push('ENVELOPE ("Sun, 27 Dec 2026 08:00:00 +0800" "'+(n===2?'Test AI Lecture':'Test notice '+n)+'" (("Library" NIL "no-reply" "example.invalid")) NIL NIL ((NIL NIL "test" "example.invalid")) NIL NIL NIL "<local-'+n+'@example.invalid>")')
  if(/RFC822\.SIZE/i.test(line))parts.push('RFC822.SIZE '+Buffer.byteLength(header+text))
  if(/PEEK\[HEADER\]/i.test(line))parts.push('BODY[HEADER] '+literal(header))
  if(/PEEK\[TEXT\]/i.test(line))parts.push('BODY[TEXT]<0> '+literal(text))
  return '* '+n+' FETCH ('+parts.join(' ')+')\r\n'
 }).join('')
}
async function exercise(dir){
 const {options,ca}=fixture(dir),trace=[]
 let count=1,now=Date.parse('2026-12-27T04:30:00Z'),peer,idle,serverError
 const server=tls.createServer(options,socket=>{
  peer=socket;let text=''
  const send=value=>socket.write(value+'\r\n')
  send('* OK Fixture')
  socket.on('error',()=>{})
  socket.on('data',chunk=>{
   text+=chunk.toString('utf8')
   while(text.includes('\r\n')){
    const pos=text.indexOf('\r\n'),line=text.slice(0,pos)
    text=text.slice(pos+2)
    try{
     if(line==='DONE'){trace.push('DONE');send(idle+' OK done');idle='';continue}
     const [tag,method,kind]=line.split(' ')
     const op=method==='UID'?method+' '+kind:method
     trace.push(op)
     const ok=()=>send(tag+' OK complete')
     switch(op){
      case 'CAPABILITY':send('* CAPABILITY IMAP4rev1 IDLE');break
      case 'LOGIN':break
      case 'LIST':send('* LIST (\\HasNoChildren) "/" "INBOX"');break
      case 'LSUB':send('* LSUB () "/" "INBOX"');break
      case 'EXAMINE':
       send('* FLAGS (\\Seen)');send('* '+count+' EXISTS');send('* 0 RECENT')
       send('* OK [UIDVALIDITY 1] UIDs valid');send('* OK [UIDNEXT '+(count+1)+'] Next')
       send(tag+' OK [READ-ONLY] Examinable');continue
      case 'UID SEARCH':send('* SEARCH '+(count===1?'1':'1 2'));break
      case 'UID FETCH':socket.write(responseToFetch(line,count));break
      case 'IDLE':idle=tag;send('+ idling');continue
      case 'NOOP':break
      case 'LOGOUT':send('* BYE closing');break
      default:throw Error('Unexpected command '+op)
     }
     ok()
    }catch(e){serverError=e;socket.destroy();return}
   }
  })
 })
 await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve))
 let client
 const service=imapService({clock:()=>now,vault:{supported:false,read:async()=>null,clear:async()=>{}},make:options=>{
  assert.equal(options.secure,true);assert.equal(options.tls.rejectUnauthorized,true)
  client=new ImapFlow({...options,host:'127.0.0.1',port:server.address().port,tls:{...options.tls,servername:'localhost',ca}})
  return client
 }})
 try{
  assert(service.connect({user:'fixture@stu.suat-sz.edu.cn',pass:'fixture-password',method:'mailbox',consent:true,keep:false}))
  await service.idle()
  if(serverError)throw serverError
  assert(service.status().connected&&service.status().watching,JSON.stringify(service.status()))
  assert.equal(service.list().items.length,1)
  assert(JSON.stringify(service.list().items).includes(body(1)))
  for(let i=0;i<135&&!idle;i++)await wait(50)
  assert(idle)
  count=2
  peer.write('* 2 EXISTS\r\n')
  for(let i=0;i<50&&service.list().items.length<2;i++){
   await wait(60);now+=200;service.tick();await service.idle()
  }
  if(serverError)throw serverError
  assert.equal(service.list().items.length,2)
  assert(JSON.stringify(service.list().items).includes(body(2)))
  const incoming=service.list().items.find(m=>m.subject==='Test AI Lecture')
  assert.equal(service.status().lastCheck,'notify')
  assert.equal(service.status().autoReceived,1)
  assert.equal(incoming.imapClass.type,'讲座')
  assert(incoming.imapClass.disciplines.includes('计算机与人工智能'))
  assert(incoming.imapClass.topics.includes('活动报名'))
  assert.match(analyze(incoming).deadline.iso,/^2026-12-30T17:00/)
  now+=181000;service.tick();await service.idle()
  assert.equal(service.status().lastCheck,'timer')
  assert.equal(service.status().autoReceived,1)
  assert.equal(service.list().items.length,2)
  assert(trace.includes('EXAMINE')&&trace.includes('DONE'))
  assert(!trace.some(op=>/STORE|EXPUNGE|APPEND|SELECT/.test(op)))
  await service.interrupt(true)
  assert.equal(service.list().items.length,0)
  console.log('PASS · TLS, EXAMINE, PEEK, UTF-8, IDLE, classification, deadline, timer deduplication, forget')
 }catch(e){
  console.error('Test commands:',trace.join(', '))
  throw e
 }finally{
  await service.shutdown();peer?.destroy();server.close()
 }
}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'daily-test-'))
exercise(dir).catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>fs.rmSync(dir,{recursive:true,force:true}))
