'use strict'
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
require('../public/lib/mail-import.js')
let changes,backup,defaults,row
before(async()=>{
 const [events,files,state,domain]=await Promise.all(['event-changes','backup','state','domain'].map(n=>import('../public/app/'+n+'.mjs')))
 changes=events;backup=files;defaults=state.defaults
 row=Object.freeze(domain.cleanEvent({id:'course',kind:'课程',title:'数学',date:'2027-01-10',start:'08:00',end:'09:00',teacher:'甲',location:'图书馆'}))
})
test('互不相干的日程修改按任意次序合并，保留另一页的完成标记',()=>{
 const a={...row,title:'高等数学'},b={...row,location:'阅览室'}
 for(const [ours,theirs] of [[a,b],[b,a]]){
  const result=changes.planEdit([{...theirs,done:true}],row,ours)
  assert.deepEqual(result.values.events,[{...a,location:b.location,done:true}])
 }
})
test('竞争值、依赖类型的字段以及编辑期间的删除不自动覆盖',()=>{
 const ours={...row,note:'这里'},theirs={...row,note:'那里'}
 const r=changes.planEdit([theirs],row,ours)
 assert.equal(r.reason,'conflict')
 assert.deepEqual(r.conflicts.map(f=>f.label),['备注'])
 assert.equal(changes.planEdit([theirs],row,theirs).row.note,'那里')
 const a={...row,kind:'待办',teacher:''},b={...row,teacher:'乙'}
 for(const [left,right] of [[a,b],[b,a]]){
  assert.equal(changes.planEdit([left],row,right).reason,'conflict')
 }
 assert.equal(changes.planEdit([],row,ours).reason,'removed')
 assert.equal(changes.planAction([theirs],row,'delete').reason,'changed')
 assert.equal(changes.planAction([theirs],row,'toggle').reason,'changed')
 assert.equal(changes.planAction([{...row,id:'copy'}],row,'undelete').reason,'changed')
 assert.deepEqual(changes.planAction([],row,'undelete').values.events,[row])
})
test('确认时间冲突后仍核对最新课表，不能沿用已过时的确认',()=>{
 const other={...row,id:'other',title:'讲座'}
 const r=changes.planEdit([row,other],row,row)
 assert.equal(r.reason,'overlap')
 assert.equal(changes.planEdit([row,other],row,row,r.fingerprint).values.events.length,2)
 assert.equal(changes.planEdit([row,{...other,start:'08:10'}],row,row,r.fingerprint).reason,'overlap')
})
const message=i=>globalThis.CampusImport.normalizeJson({messageId:'m'+i+'@test.invalid',subject:'合成资料 '+i,body:'演示用例',date:'2026-12-19T00:00:00Z'})
test('旧备份在邮件和归档上限前后分批还原，逐项核对 ID、分类、收藏和已读',async()=>{
 const all=Array.from({length:30001},(_,i)=>message(i))
 for(const n of [29999,30000,30001]){
  const db=defaults()
  db.importedMail=all.slice(0,n)
  db.archive=db.importedMail.slice(0,n-10000).map(globalThis.CampusImport.identity)
  const id=globalThis.CampusImport.identity(all[n-1])
  db.read=db.favs=['mail:'+id];db.mailRules={['type/'+id]:'讲座'}
  const doc=backup.snapshot(db,{mail:true})
  let pages=0
  const restored=await backup.prepareRestore(doc,defaults(),()=>{pages++})
  assert(pages>1)
  for(const k of ['importedMail','archive','mailRules','read','favs'])assert.deepEqual(restored[k],db[k])
 }
})
test('导出前与导入时使用同一套检查，可中止且不会改动目标库',async()=>{
 const doc=backup.snapshot(defaults(),{mail:true}),target=defaults()
 doc.data.importedMail=Array.from({length:900},(_,i)=>message(i))
 target.importedMail=[message(1000)]
 const before=structuredClone(target)
 await assert.rejects(backup.prepareRestore(doc,target,()=>false),/取消/)
 doc.data.importedMail[809]={}
 await assert.rejects(backup.inspectMail(doc.data.importedMail),/810/)
 await assert.rejects(backup.prepareRestore(doc,target),/810/)
 await assert.rejects(backup.encodeBackup(doc,'example-only-passphrase'),/810/)
 assert.deepEqual(target,before)
})
test('学业文件也要先验证可读性，不生成无法恢复的文件',async()=>{
 const doc=backup.academicCopy(defaults())
 doc.data.events=[row,row]
 await assert.rejects(backup.encodeBackup(doc,'example-only-passphrase'),/重复/)
})
