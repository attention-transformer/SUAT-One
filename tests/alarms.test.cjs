'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {alarmsService,validTimes}=require('../server/alarms.cjs')
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os')
const root=Date.parse('2026-12-26T15:00:00+08:00'),minute=60000,device='ad1827ed-66b1-4609-bbed-317be426998d'
const enable={device,mode:'enable',consent:true}
async function setup(t){
 const base=await fs.mkdtemp(path.join(os.tmpdir(),'suat-alarm-'))
 t.after(()=>fs.rm(base,{recursive:true,force:true}))
 const fixture={now:root,sent:[],base}
 fixture.build=async(override={})=>{
  const svc=alarmsService({base,supported:true,notify:async n=>fixture.sent.push(n),clock:()=>fixture.now,...override})
  await svc.load()
  return svc
 }
 return fixture
}
test('后台提醒仅保存经过同意的未来时间，不保存名称，支持改期和取消',async t=>{
 const d=await setup(t),svc=await d.build(),due=root+5*minute
 assert(!svc.status().enabled)
 for(const data of [{...enable,consent:false},{...enable,mode:'sync'},{...enable,device:''}]){
  assert((await svc.command({...data,times:[due]})).error)
 }
 assert(!validTimes([due+'']));assert(!validTimes([due+1000]));assert(!validTimes(Array(5001).fill(due)))
 await svc.command({...enable,times:[due,root-1*minute],title:'sensitive'})
 const record=await fs.readFile(path.join(d.base,'reminder-times-v1.json'),'utf8')
 assert(!record.includes('sensitive'));assert.equal(svc.status().count,1)
 assert(!JSON.stringify(svc.status()).includes(device))
 const other='ad1827ed-66b1-4609-bbed-317be426998e'
 assert((await svc.command({...enable,device:other,times:[]})).error)
 assert((await svc.command({mode:'sync',device:other,times:[]})).error)
 await svc.command({mode:'sync',device,times:[due+minute]})
 d.now=due;await svc.tick();assert.deepEqual(d.sent,[])
 await svc.command({mode:'disable',device,consent:true})
 d.now+=minute;await svc.tick();assert.deepEqual(d.sent,[])
 assert(!svc.status().enabled)
 assert.equal((await fs.readdir(d.base)).length,0)
})
test('关网页后的提醒按时间合并，重启不重复，陈旧记录自动清除',async t=>{
 const d=await setup(t),first=await d.build()
 await first.command({...enable,times:[root+minute,root+minute,root+2*minute,root+4*minute]})
 await first.shutdown()
 const next=await d.build()
 d.now+=minute+1
 await Promise.all([next.tick(),next.tick(),next.tick()]);assert.deepEqual(d.sent,[2])
 assert.equal(next.status().count,2)
 await next.shutdown()
 const reopened=await d.build();await reopened.tick();assert.deepEqual(d.sent,[2])
 d.now+=minute;await reopened.tick();assert.deepEqual(d.sent,[2,1])
 d.now+=20*minute;await reopened.tick();assert.deepEqual(d.sent,[2,1]);assert.equal(reopened.status().count,0)
})
test('禁止后台通知时报告错误，测试按钮有冷却期',async t=>{
 const d=await setup(t),svc=await d.build({notify:async()=>{throw Error()}})
 await svc.command({...enable,times:[root+minute]})
 assert((await svc.command({...enable,mode:'test'})).error)
 assert.match((await svc.command({...enable,mode:'test'})).error,/稍等/)
 d.now+=minute;await svc.tick()
 assert(svc.status().problem);assert.equal(svc.status().count,0)
})
