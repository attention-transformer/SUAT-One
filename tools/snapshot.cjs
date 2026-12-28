'use strict'
// Freeze public results from tools/check-feed.cjs. This never reads a student
// profile or an authenticated reader directory.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {combine,safeURL,articleURL}=require('../server/feeds.cjs')
const {mergeArticles}=require('../server/accounts.cjs')
const base=path.resolve(__dirname,'..')
const read=p=>JSON.parse(fs.readFileSync(path.join(base,p),'utf8'))
const catalog=read('public/data/campus.json')
const snapshot=read('work/test-public/headlines.json')
const known=new Set([...catalog.feeds.map(v=>v.id),'book'])
assert.equal(snapshot.schema,2)
assert(snapshot.checked<=Date.now()+1000)
assert(catalog.feeds.every(s=>snapshot.reports.some(r=>r.id===s.id&&r.url===s.url)))
assert(snapshot.reports.some(r=>r.count>0))
const allowed=['id','title','source','sourceName','url','group','date','event','time','end','location','weekly','originals','also']
for(const item of snapshot.news){
 assert(known.has(item.source))
 assert(safeURL(item.url))
 assert(!item.originals||item.originals.every(x=>articleURL(x)===x))
}
const oldIds=new Map(catalog.news.map(i=>[i.url,i.id]))
catalog.news=combine(snapshot.news,catalog.news).slice(0,2400).map(row=>{
 const clean=Object.fromEntries(allowed.filter(k=>Object.hasOwn(row,k)).map(k=>[k,row[k]]))
 if(oldIds.has(row.url))clean.id=oldIds.get(row.url)
 return clean
})
assert.equal(catalog.news.length,new Set(catalog.news.map(n=>n.id)).size)
catalog.snapshotAt=new Date(snapshot.checked+28800000).toISOString().slice(0,10)
const team=read('public/data/mp-headlines.json')
if(process.argv.includes('--briefs')){
 const result=read('work/test-public/briefings.json')
 assert(result.ok)
 const checked=result.items.filter(a=>a.channel==='handbook'&&articleURL(a.url)===a.url)
 assert(checked.length===result.items.length)
 const fields=[...allowed,'account','channel','expires','timing','observed']
 team.items=mergeArticles(checked,team.items).map(a=>Object.fromEntries(fields.filter(k=>Object.hasOwn(a,k)).map(k=>[k,a[k]])))
}
for(const [file,obj] of [['campus.json',catalog],['mp-headlines.json',team]]){
 const target=path.join(base,'public/data',file)
 fs.writeFileSync(target+'.part',JSON.stringify(obj))
 fs.renameSync(target+'.part',target)
}
console.log(catalog.snapshotAt,catalog.news.length,'public records,',team.items.length,'briefing references')
