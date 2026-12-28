'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
test('浏览器备用存储写入中途失败时恢复原记录，稍后可整批重试',async t=>{
 const prev={window:global.window,channel:global.BroadcastChannel}
 global.window=new EventTarget()
 global.BroadcastChannel=undefined
 const store=new Map([['suat-one.v1.events','[{"title":"原日程"}]'],['suat-one.v1.grades','[{"title":"原成绩"}]']])
 let fault=false
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  getItem:k=>store.get(k)??null,removeItem:k=>store.delete(k),setItem(k,v){
    if(k.endsWith('.grades')&&fault)throw new DOMException('Full','QuotaExceededError')
    store.set(k,v)
  }
 }})
 t.after(()=>{global.window=prev.window;global.BroadcastChannel=prev.channel;delete globalThis.localStorage})
 const {rt,db,save,load,retryStorage}=await import('../public/app/state.mjs')
 await load();assert.equal(rt.mode,'本机浏览器')
 assert.equal(db.events[0].title,'原日程')
 db.events=[{title:'新日程'}];db.grades=[{title:'新成绩'}];db.ratings=[{id:'a'}]
 fault=true
 assert.equal(await save('events','ratings','grades'),false)
 assert.equal(rt.storageError,true)
 assert.equal(store.has('suat-one.v1.ratings'),false)
 assert.equal(JSON.parse(store.get('suat-one.v1.events'))[0].title,'原日程')
 assert.equal(JSON.parse(store.get('suat-one.v1.grades'))[0].title,'原成绩')
 assert(await save('profile'));assert(rt.storageError)
 fault=false
 assert(await retryStorage());assert(!rt.storageError)
 assert.equal(JSON.parse(store.get('suat-one.v1.events'))[0].title,'新日程')
 assert.deepEqual(JSON.parse(store.get('suat-one.v1.ratings')),db.ratings)
 assert.equal(JSON.parse(store.get('suat-one.v1.grades'))[0].title,'新成绩')
})

