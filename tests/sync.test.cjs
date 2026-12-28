'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os')
const {hub}=require('../server/hub.cjs')
const core=import('../public/app/sync-core.mjs')
const ev=(id='ev1',title='隔离测试课程',n={})=>({id,title,kind:'课程',date:'2026-12-27',start:'09:00',end:'10:30',...n})
const dataset=()=>({events:[ev()],grades:[{id:'g1',title:'测试成绩',letter:'A',credits:1,term:'示例'}],favs:['mail:secret','place:mainlib'],checklist:[0,2],
 importedMail:[{content:'PRIVATE-MAIL'}],profile:{school:'PRIVATE-USER'},rooms:{slots:[ev()]}})
async function environment(t,config={}){
 const base=await fs.mkdtemp(path.join(os.tmpdir(),'suat-hub-'))
 const make=()=>hub({base,updates:false,...config})
 const app=make()
 t.after(async()=>{await app.close();await fs.rm(base,{recursive:true,force:true})})
 return {base,app,url:await app.listen(),make}
}
test('同步只接收本人确认的凭据，禁止携带网址参数和远端明文服务',async()=>{
 const {createLink,pairingCode,parsePairing,syncOrigin,portable}=await core
 const a=createLink('https://sync.school.example/')
 assert.deepEqual(parsePairing(pairingCode(a)),a)
 for(const addr of ['http://example.org','https://a@b.com','https://a.example/a','https://a.example?x','ftp://127.0.0.1','https://example.org/#pw'])assert.throws(()=>syncOrigin(addr))
 for(const code of ['news','SUATSYNC2.a','SUATSYNC2.'+'x'.repeat(2300)])assert.throws(()=>parsePairing(code))
 const copy=portable(dataset())
 assert.deepEqual(Object.keys(copy),['events','grades','favs','checklist'])
 assert.deepEqual(copy.checklist,[0,2])
 assert.deepEqual(copy.favs,['place:mainlib'])
 assert(!JSON.stringify(copy).includes('PRIVATE'))
 assert.throws(()=>portable({...copy,events:[ev(),ev()]}))
})
test('合并分别添加、另一端删除、本地编辑与同一项冲突。合并前不改原数据',async()=>{
 const {portable,reconcile}=await core
 const before=portable(dataset()),local=structuredClone(before),remote=structuredClone(before)
 local.events.push(ev('b','新增甲'))
 remote.events.push(ev('c','新增乙'))
 remote.events[0].title='调课';local.checklist=[];remote.checklist.push(1)
 const merged=reconcile(before,portable(local),portable(remote))
 assert.equal(merged.conflicts.length,0);assert.equal(merged.merged.events.length,3)
 assert.deepEqual(merged.merged.checklist,[1])
 local.events=local.events.slice(1)
 const conflict=reconcile(before,local,remote)
 assert.equal(conflict.conflicts[0].name,'events/ev1')
 assert.equal(reconcile(before,local,remote,{'events/ev1':'local'}).merged.events.length,2)
 assert.equal(reconcile(before,local,remote,{'events/ev1':'remote'}).merged.events.length,3)
 assert.equal(before.events[0].title,'隔离测试课程')
})
test('一次性建库、过期拒绝、密文传输、重启、并发改写拦截与删除',async t=>{
 let now=Date.now()
 const {base,app,url,make}=await environment(t,{clock:()=>now})
 const {newVault,readVault,saveVault,removeVault,unseal,createLink,request,portable}=await core
 const old=app.invite(1500);now+=2000
 await assert.rejects(newVault(url,old,dataset()),e=>e.status===403)
 const token=app.invite(),owner=await newVault(url,token,dataset())
 await assert.rejects(newVault(url,token,dataset()),e=>e.status===403)
 const info=owner.info
 await assert.rejects(readVault({...info,auth:createLink(url).auth}),e=>e.status===403)
 const wire=await request(url,'read',{id:info.id},info.auth)
 assert(!JSON.stringify(wire).includes('隔离'))
 assert.deepEqual((await readVault(info)).data,owner.base)
 assert.deepEqual(await readVault(info,1),{revision:1})
 await assert.rejects(unseal(info,2,wire.payload))
 await assert.rejects(readVault({...info,key:createLink(url).key}))
 const a=portable(dataset());a.events[0].title='更改'
 const outcomes=await Promise.allSettled([saveVault(info,1,a),saveVault(info,1,a)])
 assert.equal(outcomes.filter(x=>x.value===2).length,1)
 assert.equal(outcomes.find(x=>x.reason).reason.status,409)
 await assert.rejects(removeVault(info,1),e=>e.status===409)
 await app.close()
 const file=await fs.readFile(path.join(base,'private','vaults.sqlite'))
 for(const word of [info.key,info.auth,token,'更改','测试成绩','PRIVATE-MAIL'])assert(!file.includes(word))
 const other=make()
 try{
  const address=await other.listen(),link={...info,origin:address}
  assert.equal((await readVault(link)).data.events[0].title,'更改')
  await removeVault(link,2)
  await assert.rejects(readVault(link),e=>e.status===403)
 }finally{await other.close()}
})
test('公共服务无私人入口，公共数据和站牌只读，支持免重复下载',async t=>{
 const {url}=await environment(t,{publicOnly:true})
 const {request}=await core
 const info=await request(url,'status')
 assert.equal(info.private,false);assert.equal(info.buses,false)
 const snap=await request(url,'campus')
 assert(snap.items.length>100);assert(snap.tag)
 assert(snap.articles.every(a=>a.channel!=='reader'))
 assert((await request(url,'campus',null,null,{tag:snap.tag})).unchanged)
 for(const p of ['api/session','api/education','api/mail','v2/read?token=bad','v2/vaults.sqlite','%2e%2e/private/vaults.sqlite'])assert(!(await fetch(url+'/'+p)).ok)
 assert.equal((await fetch(url+'/v2/status',{headers:{Origin:'https://example.org'}})).status,403)
 assert.equal((await fetch(url+'/v2/status',{headers:{Origin:'http://127.0.0.1:18726'}})).status,200)
 await assert.rejects(request(url,'bus',{line:'C',source:'jtzs',index:0}),e=>e.status===400)
 assert.equal((await request(url,'bus',{line:'A',source:'jtzs',index:0})).error,'offline')
})
