'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {followable,cleanFollows,followsItem,newsDate,freshMatches,soon,prioritized}=require('../public/app/news-focus.mjs')
const {mobileData}=require('../public/app/mobile-data.mjs')
const day='2026-12-27'
const profile={followed:['mpSchool','w112'],interests:['奖学金']}
const make=(id,data)=>({id,url:'https://www.suat-sz.edu.cn/info/1049/'+id+'.htm',title:'校园消息',date:day,source:'w47',...data})
test('关注学校转载、指定账号与主题，忽略不认识的来源和重复勾选',()=>{
 assert.equal(followable.filter(n=>n.mp).length,11)
 assert.deepEqual(cleanFollows(['mpSchool','x','x','w112','mpSchool']),profile.followed)
 assert(followsItem(make('a',{also:['w112']}),profile))
 assert(followsItem(make('b',{account:'mpSchool'}),profile))
 assert(followsItem(make('c',{title:'奖学金申请'}),profile))
 assert(!followsItem(make('d',{}),profile))
})
test('旧推送不打扰，近期事项分清来源日期、结束日期与活动时间',()=>{
 const a=make('a',{source:'w112',date:'2026-02-01'})
 const b=make('b',{account:'mpSchool',expires:'2026-12-30'})
 const c=make('c',{also:['w112'],event:'2026-12-29',time:'09:00'})
 const d=make('d',{source:'w112',event:'2026-12-26'})
 const e=make('e',{title:'奖学金申请',date:'',observed:'2026-12-26'})
 const all=[a,b,c,d,e]
 assert.deepEqual(soon([...all,b],day).map(r=>r.n.id),['c','b'])
 assert.equal(newsDate(a),null)
 assert.equal(newsDate(b).kind,'简报相关日期')
 assert.equal(newsDate(c).time,'09:00')
 assert.deepEqual(freshMatches(all,profile,['c'],day).map(r=>r.id),['b','e'])
 assert.deepEqual(prioritized(all,profile,['news:b'],day).map(r=>r.id),['c','e','a','b','d'])
})
test('手机客户端保留学分通过标志，不传登录信息、备注或邮件内容给小组件',()=>{
 const d=mobileData({events:[{title:'演示课',date:day,note:'不要出现在组件里'}],grades:[{title:'演示课',letter:'A',points:4,credits:3,pass:true},{title:'未通过',letter:'F',pass:false,credits:1,points:0}],profile:{theme:'light',name:'不要出现在组件里'},importedMail:[{title:'不要出现在组件里'}],syncLink:'不要出现在组件里'},day)
 assert.equal(d.stats.earned,3);assert.equal(d.stats.gpa,3)
 assert(!JSON.stringify(d).includes('不要出现在组件里'))
})