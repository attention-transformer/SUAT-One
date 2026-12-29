'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {identity}=require('../public/lib/mail-import.js')
require('../public/lib/mail-classify.js')
require('../public/lib/mail-notices.js')
const message=i=>({
 messageId:'mock-'+i+'@test.invalid',senderName:'学院 '+i%7,senderEmail:'mock'+i%7+'@test.invalid',
 date:new Date(Date.UTC(2026,10,30,1,0,i%8)).toISOString(),
 subject:(i%2?'讲座报名':'课程调整')+' '+i,body:'实验室 ＡＢＣ，汇报地点　天璇楼-201。',attachments:[]
})

test('邮件查询与直接过滤的次序和计数相同，重叠消息只保留一份，规则更新后立即生效',async()=>{
 const {db,rt}=await import('../public/app/state.mjs')
 const {matches}=await import('../public/app/data.mjs')
 const {mailbox,mailInfo,messages,selectMail,specificMail,hasUnread}=await import('../public/app/mail-index.mjs')
 const rows=Array.from({length:90},(_,i)=>message(i))
 rt.localMail=rows.slice(0,60)
 db.importedMail=rows.slice(50).map(m=>({...m,subject:m.subject+' 本地副本'}))
 const unique=[...new Map([...rt.localMail,...db.importedMail].map(m=>[identity(m),m])).values()]
  .sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))
 assert.deepEqual(messages(),unique)
 assert.equal(unique.length,90)
 assert.equal(specificMail(identity(rows[51])),db.importedMail[1])
 db.read=rows.filter((_,i)=>i%3).map(m=>'mail:'+identity(m))
 db.favs=rows.filter((_,i)=>i%5===0).map(m=>'mail:'+identity(m))
 db.archive=rows.filter((_,i)=>i%4===0).map(identity)
 assert(hasUnread())
 const box=mailbox()
 for(const filter of ['全部','已归档','未读','收藏'])for(const q of ['讲座','实验室 abc','讲座报名 天璇楼201','test.invalid','本地副本','没有此内容','']){
  const actual=selectMail(box,filter,'全部',q,13)
  const expected=unique.filter(m=>{
   const key=identity(m)
   if(db.archive.includes(key)!==(filter==='已归档'))return false
   if(filter==='未读'&&db.read.includes('mail:'+key))return false
   if(filter==='收藏'&&!db.favs.includes('mail:'+key))return false
   const meta=globalThis.CampusClassify.classify(m)
   return matches(q,m.subject,m.senderName,m.senderEmail,m.body,meta.type,meta.senderGroup,meta.disciplines,meta.topics)
  })
  assert.equal(actual.count,expected.length,filter+q)
  assert.deepEqual(actual.rows,expected.slice(0,13),filter+q)
 }
 const item=rows[2],key=identity(item),original=mailInfo(item).type
 const override=original==='讲座'?'课程':'讲座'
 db.mailRules={['type/'+key]:override}
 assert.equal(mailInfo(item).type,override)
 db.mailRules={}
 assert.equal(mailInfo(item).type,original)
 db.archive=rows.filter((_,i)=>i%3===0).map(identity)
 assert(!hasUnread())
 assert.equal(mailbox().total,0)
 db.archive=db.archive.slice(1)
 assert.equal(mailbox().total,1)
 assert(hasUnread())
 rt.localMail=[]
 assert.equal(specificMail(identity(rows[0])),undefined)
 assert.equal(mailbox().total,0)
 assert(!hasUnread())
})
