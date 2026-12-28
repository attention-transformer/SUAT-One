'use strict'
// Read only the two routes used by the campus travel panel. The workbook is not redistributed.
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
const {readRows}=require('../public/lib/xlsx-reader.js')
const {createHash}=require('node:crypto')
const root=path.resolve(__dirname,'..')
const brief='https://jtys.sz.gov.cn/zwgk/ztzl/wgk/jcgk/jcygk/zdzcjc/content/post_13105850.html'
const file='https://jtys.sz.gov.cn/attachment/1/1778/1778185/13105850.xlsx'
async function build(){
 const bytes=fs.readFileSync(process.argv[2]||path.join(root,'work/input/transport-202611.xlsx'))
 const rows=await readRows(bytes)
 assert.equal(rows[0][0],'深圳市公交线路一览表（2026年11月）')
 assert.equal(rows[1][5],'上行途经站点')
 assert.equal(rows[1][6],'下行途经站点')
 const routes={}
 for(const [code,short,clocks,fare] of [
   ['B929',['明珠校区','深理工西门'],[['07:00','21:40'],['07:00','21:40']],'1 元'],
   ['M176',['前海大厦','深大总医院'],[['07:00','21:00'],['07:00','22:00']],'2.5 元']
 ]){
  const matches=rows.filter(r=>r[2]===code)
  assert.equal(matches.length,1)
  const [row,operator,,from,to,up,down]=matches[0]
  const trips=[up,down].map((s,i)=>{
   const stops=s.split('、').map(t=>t.trim())
   assert.equal(stops[0],i?to:from)
   assert.equal(stops.at(-1),i?from:to)
   assert(stops.every(t=>t&&t.length<50))
   return {short:short[i],first:clocks[i][0],last:clocks[i][1],stops}
  })
  routes[code]={code,row,operator,trips,fare}
 }
 const report={period:'2026-11',brief,file,hash:createHash('sha256').update(bytes).digest('hex'),checked:'2026-12-26',routes}
 fs.writeFileSync(path.join(root,'public/data/transit.json'),JSON.stringify(report,null,2)+'\n')
 console.log(report.hash,Object.keys(routes),Object.values(routes).map(s=>s.trips.map(d=>d.stops.length)))
}
build().catch(e=>{console.error(e);process.exitCode=1})

