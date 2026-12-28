'use strict'
// Deliberate live smoke test. Stop at an upstream access restriction. Store station
// metadata and timestamps only, never full HTML or vehicle identifiers.
const fs=require('node:fs/promises'),path=require('node:path')
const lines=require('../public/data/bus-stops.json')
const {service}=require('../server/arrivals.cjs')
const {setTimeout:delay}=require('node:timers/promises')
async function main(){
 if(process.env.TEST_BUSES!=='yes')throw Error('需显式设置 TEST_BUSES=yes，才会读公开站牌。')
 const forced=process.argv.includes('--secondary')?'chelaile':process.argv.includes('--city')?'jtzs':undefined
 const checks=[],manager=service()
 const dest=path.resolve('work/check-stops-'+(forced||'default')+'.json')
 await fs.mkdir(path.dirname(dest),{recursive:true})
 try{
  for(const line of lines){
   for(const [i,station] of line.stops.slice(0,-1).entries()){
    if(checks.length)await delay(20500)
    const source=forced||line.preferred?.[i]||'jtzs'
    const result=await manager.query(line.id,i,forced)
    const b=result.board
    if(b&&(b.source!==source||b.station!==station||b.index!==i||b.line!==line.id))throw Error('站牌与所选站点不一致。')
    const item={source,line:line.id,no:i+1,station,at:b?.at||Date.now(),status:b?.state||result.error,hasEta:b?.minutes!=null||!!b?.clock}
    checks.push(item)
    await fs.writeFile(dest,JSON.stringify(checks,null,2))
    console.log(line.id,i+1,station,item.status,item.hasEta?'ETA':'')
    if(['limited','changed','browser'].includes(result.error))throw Error('站牌已暂停。')
   }
  }
  console.log('checked',checks.length,forced||'default')
 }finally{await manager.shutdown()}
}
main().catch(e=>{console.error(e.message);process.exitCode=1})

