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

test('中文检索的快速判断保留跨字段、全半角、特殊符号和兼容字符匹配',async()=>{
 const {matcher,matches}=await import('../public/app/data.mjs')
 const samples=[
  ['数据','结构','天璇楼','201'],['远程','讲 座','报-名'],['讲座','报名'],
  ['㍿','申请'],['课程调整','ＤＡＴＡ','研\u3000讨室'],['期末','\uFA19','学期'],
  ['演讲','公告','座位','课程'],['活（动）','室'],['天权','2号楼',['图书馆','报到']],
  ['周末','学习活动','①','组合 e\u0301'],['x','İstanbul','考试','㊗'],['周','\u{20000}','教室'],
  ['毕业设计',null,undefined,'🙂','ABC123',25],['研究生','讲\t座\n报\u00a0名','中国'],['演-讲','座·位']
 ]
 const queries=['讲座','讲座报名','研讨室','研 讨','活动室','天权２号楼','天璇楼201','著','é','株式会社','祝','数据结构','报到','校','课程','講座','学生','考试 祝','Data','图书馆 报到','-','','教室','一二三','中文','毕业','中国','i','③','1','🙂']
 for(const q of queries){
  const match=matcher(q)
  for(const words of samples)assert.equal(match(...words),matches(q,...words),JSON.stringify([q,words]))
 }
})
