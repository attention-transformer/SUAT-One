// Optional, developer-only fetch of the public lists. Only page titles and links ship.
const {getText}=require('../server/refresh.cjs')
const {resources}=require('../public/data/campus.json')
const fs=require('node:fs/promises')
const keys=process.argv.includes('--headings')?'w1616 w2118 w1126 w1721 w2923 w1213 w1522 w1916 w1125 w1410 w1516 w2311'.split(' '):'w282 l8 w2613 w2212 camp camp97 camp98 w3150 w3147 siata'.split(' ')
;(async()=>{
 await fs.mkdir('work/input',{recursive:true})
 for(const key of keys){
  const src=resources.find(r=>r.id===key)
  if(!src?.url)throw new Error('Missing source '+key)
  const html=await getText(src.url)
  console.log(key,html.length)
  await fs.writeFile('work/input/'+key+'.txt',html)
  await new Promise(res=>setTimeout(res,1500))
 }
})().catch(e=>{console.error(e?.cause?.message||e.message);process.exitCode=1})
