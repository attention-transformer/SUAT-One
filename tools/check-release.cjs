'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {createHash}=require('node:crypto'),{unzipSync}=require('fflate')
const {execFileSync}=require('node:child_process')
const {hubName,apks,expected:inventory,sourcePaths,screenshots}=require('./release-files.cjs')
const root=path.resolve(__dirname,'..'),disk=path.join(root,process.argv.includes('--candidate')?'work/candidate':'交付-2.0')
const work=path.join(root,'work')
fs.mkdirSync(work,{recursive:true})
const out=fs.mkdtempSync(path.join(work,'verify-'))
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const read=p=>fs.readFileSync(p)
const w='深理日常-Windows',m='深理日常-手机网页',s='深理日常-源码',f='深理日常-离线版.html'
const android=fs.existsSync(path.join(disk,apks[0][1]))
if(process.argv.includes('--with-android'))assert(android,'Missing APKs')
const expected=inventory(android)
const rows=fs.readFileSync(path.join(disk,'SHA256SUMS.txt'),'utf8').trim().split(/\r?\n/)
assert.deepEqual(rows.map(x=>x.slice(66)),expected)
for(const row of rows){
 const name=row.slice(66)
 assert.equal(row.slice(0,64),sha(read(path.join(disk,name))),name)
}
function noPrivateText(bytes,label){
 let text=Buffer.from(bytes).toString('utf8')
 if(/^SUAT-One\/(?:tests\/imap\.test|tools\/test-imap(?:-transport)?)\.cjs$/.test(label)){
   text=text.replace(/\b(?:fixture|mock)@stu\.suat-sz\.edu\.cn\b/g,'test-fixture')
 }
 for(const re of [/[\w%+.-]+@stu\.suat[.\w-]{0,64}\.cn\b/i,/([A-Z]:[\\/]+Users[\\/]+ASUS[\\/]|file:\/\/\/[A-Z]:\/Users\/)/i,
 /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,/\.codex[\\/]+memories|data:image\/png;base64,[A-Za-z0-9+/=]{50,15000}.{0,4}wecom-auth/i]){
  assert(!re.test(text),'Private content pattern in '+label)
 }
}
function extract(name,sub,scope=''){
 const target=path.join(out,sub)
 const files=unzipSync(read(path.join(disk,name+'.zip'))),keys=Object.keys(files),seen=new Set()
 assert(keys.length>25)
 for(const k of keys){
  assert(k.startsWith(scope)&&k.split('/').every(x=>x&&x!=='.'&&x!=='..'&&!/[\\:<>"|?*\x00-\x1f]|[ .]$/.test(x)),k)
  assert(!seen.has(k.toLowerCase()),'case conflict '+k);seen.add(k.toLowerCase())
  const file=k.slice(scope.length)
  assert(!/(?:^|\/)(?:\.git|\.env|work|node_modules|\.runtime|\.codex|\.agents|Local Storage|Cookies|headlines\.json)(?:$|\/)|\.(?:log|enc|eml|mbox|pst|db|sqlite|xlsx|ics|suat|bak|pfx|pem)$/i.test(file),k)
  if(/\.(exe|dll|cmd|bat|com|ps1|vbs)$/i.test(file)){
   assert(name===w&&['runtime/node.exe','runtime/wecom-cli.exe','启动深理日常.cmd'].includes(file)||name===s&&['shipping/launch.cmd','mobile/android/gradlew.bat'].includes(file),k)
  }
  assert(!/(?:^|\/)(?:\.dart_tool|build|\.idea|\.gradle|xcuserdata|local\.properties|Generated\.xcconfig|flutter_export_environment\.sh|.*\.(?:keystore|jks|p12|mobileprovision|ipa|apk))$/i.test(file),file)
  if(/\.(?:html|json|js|css|mjs|cjs|txt|md|swift|kt|kts|dart|xml|pbxproj|xcconfig|yaml|properties|plist|lock|entitlements)$/i.test(file))noPrivateText(files[k],k)
  if(name!==s){
   assert.equal(sha(files[k]),sha(read(path.join(disk,name,file))),k)
   if(/\.(?:html|js|json|cjs)$/i.test(k))assert(!/local-test-only|@test\.invalid|@example\.test|合成用户甲|校内学术讲座预告/.test(Buffer.from(files[k]).toString('utf8')),k)
  }
  const dest=path.resolve(target,k)
  assert(dest.startsWith(target+path.sep),k)
  fs.mkdirSync(path.dirname(dest),{recursive:true})
  fs.writeFileSync(dest,files[k],{flag:'wx'})
 }
 assert(fs.existsSync(path.join(target,scope,'NOTICE.txt')))
 console.log(name,keys.length,'files verified')
 return path.join(target,scope)
}
const win=extract(w,'windows',w+'/'),staticRoot=extract(m,'mobile'),src=extract(s,'source','SUAT-One/')
const serverRoot=extract(hubName,'hub',hubName+'/')
// Check that the reader-facing table was regenerated with this data release.
for(const name of screenshots){
 const image=read(path.join(disk,name))
 assert.equal(image.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
 assert.equal(sha(image),sha(read(path.join(src,'docs',name))))
 assert(read(path.join(disk,'验收说明.md')).toString('utf8').includes(name))
}
const coverage=read(path.join(disk,'公开来源核对表.md')).toString('utf8')
const {places,campus}=require(path.join(src,'public/app/data.mjs'))
const countEvidence=code=>places.filter(p=>p.evidence===code).length
assert.equal(sha(read(path.join(src,'docs/公开来源核对表.md'))),sha(Buffer.from(coverage)))
for(const label of ['应用共收录 '+places.length+' 条设施和服务资料','校方资料 '+countEvidence('school')+' 项',
 '公开报道 '+countEvidence('press')+' 项','学生手册 '+countEvidence('student')+' 项','另有 '+countEvidence('model')+' 项仅为模型线索',
 ' / '+(campus.feeds.length+1)+' 个栏目返回条目','随包内置 '+campus.news.length+' 条'])assert(coverage.includes(label),'Update source table: '+label)
const chainCert=read(path.join(src,'mobile/assets/campus/siat-issuer.cer'))
assert.equal(new (require('node:crypto').X509Certificate)(chainCert).fingerprint256,'C0:6E:30:7F:7C:FC:1D:32:FA:72:A4:C0:33:C8:7B:90:01:9A:F2:16:F0:77:5D:64:97:8A:2E:CA:6C:8A:23:0E')
for(const k of sourcePaths())assert.equal(sha(read(path.join(src,k))),sha(read(path.join(root,k))),k)
for(const k of ['one.js','index.html','lib/hub-client.js','sw.js']){
 assert.equal(sha(read(path.join(serverRoot,'web',k))),sha(read(path.join(staticRoot,k))),k)
}
assert(!fs.existsSync(path.join(serverRoot,'runtime/wecom-cli.exe')))
assert.equal(sha(read(path.join(src,'mobile/assets/campus/one.js'))),sha(read(path.join(staticRoot,'one.js'))))
for(const name of ['移动服务部署.md','验收说明.md','使用说明.txt','公开来源核对表.md','2.0版本对照.md','Beta4优化记录.md'])noPrivateText(read(path.join(disk,name)),name)
const one=read(path.join(disk,f))
noPrivateText(one,f);fs.writeFileSync(path.join(out,f),one)
assert(!/<(?:script|link)\s[^>]*?(?:src|href)="\.?\//i.test(one.toString('utf8')))
assert(fs.existsSync(path.join(staticRoot,'sw.js')))
const node=path.join(win,'runtime/node.exe'),cli=path.join(win,'runtime/wecom-cli.exe')
assert.equal(sha(read(node)),sha(read(process.execPath)))
assert.equal(sha(read(cli)),sha(read(path.join(root,'node_modules/@wecom/cli-win32-x64/bin/wecom-cli.exe'))))
const invoke=(args,cwd,opts={})=>execFileSync(node,args,{cwd,windowsHide:true,encoding:'utf8',timeout:60000,...opts})
assert.equal(invoke(['-p','process.version'],win).trim(),process.version)
assert.equal(sha(read(path.join(win,'public/one.js'))),sha(read(path.join(staticRoot,'one.js'))))
const pkg=JSON.parse(read(path.join(src,'package.json'))),lock=JSON.parse(read(path.join(src,'package-lock.json'))).packages['']
for(const key of ['name','version','engines','dependencies','devDependencies','optionalDependencies'])assert.deepEqual(pkg[key],lock[key],key)
for(const f of ['README.md','DESIGN.md','PRODUCT.md','docs/使用说明.md','docs/验收说明.md','docs/维护手册.md','docs/交互索引.md','docs/Beta4优化记录.md','docs/Beta4性能样本.json','三维校园接口交接.md','tools/check-release.cjs'])assert(fs.existsSync(path.join(src,f)),f)
// Keep the speed table verifiable from the anonymized per-interaction samples.
function checkRecord(){
 const at=file=>read(path.join(src,file)).toString('utf8')
 const report=JSON.parse(at('docs/Beta4性能样本.json'))
 const guide=at('README.md'),record=at('docs/Beta4优化记录.md')
 assert.equal(report.format,'suat-benchmark/1')
 assert.equal(report.summary.length,5)
 if(pkg.version==='2.0.0-beta.4'){
  assert.equal(report.candidateBuild,require('../server/build-id.cjs').build,'Repeat the measurements for this build')
  assert(guide.includes(report.candidateBuild)&&record.includes(report.candidateBuild),'Update build in student guides')
  const base='/releases/download/v'+pkg.version+'/'
  assert(guide.includes(base+'SHA256SUMS.txt'))
  for(const name of ['Android-arm32.apk','Android-arm64.apk','Android-x86_64.apk','Windows-x64.zip','Offline.html']){
   assert(guide.includes(base+'SUAT-One-'+name),'Wrong student download link for '+name)
  }
 }
 for(const phase of ['before','after']){
  const timing=report.sourceTiming[phase].runs.flatMap(run=>run.startup)
  for(const delay of [0,100,350]){
   const rows=timing.filter(row=>row.delay===delay)
   assert.equal(rows.length,14)
   for(const row of rows){
    assert.equal(row.responses.length,4)
    assert(row.responses.every(resource=>resource.status===200))
    assert.equal(row.received,Math.max(...row.responses.map(r=>r.end)))
   }
  }
  for(const run of report.interactionCosts[phase]){
   for(const row of run.typing)assert(row.samples.every(s=>s.trusted&&Number.isFinite(s.elapsed)))
  }
  for(const width of [390,1440]){
   const rows=report.runtimeCosts.scroll[phase].flatMap(r=>r.results.filter(row=>row.size===width))
   assert.equal(rows.length,3)
   const n=rows.flatMap(r=>Object.values(r.scrolling)).reduce((x,y)=>x+y,0)
   assert.equal(n,report.runtimeCosts.summary[phase].scroll[width].n)
  }
 }
 for(const [i,item] of report.summary.entries()){
  for(const phase of ['before','after']){
   const rows=report.threeRuns[phase].map(r=>r.rows[i])
   assert.equal(rows.length,3)
   const samples=rows.flatMap(r=>r.samples),times=samples.map(s=>s.sync).sort((a,b)=>a-b)
   assert(times.every(n=>Number.isFinite(n)&&n>=0))
   assert.equal(samples.length,item[phase].n)
   for(const q of [50,95])assert.equal(+times[Math.ceil(times.length*q/100)-1].toFixed(2),item[phase]['p'+q])
   assert.equal(samples.filter(s=>s.lost||s.heading).length,item[phase].replaced)
  }
  const metrics=[item.before.p95,item.after.p95].map(v=>v.toFixed(1)+' ms')
  const pair='| '+metrics[0]+' | **'+metrics[1]+'** |'
  assert(record.includes(pair),'Missing performance evidence '+item.id)
  if(pkg.version==='2.0.0-beta.4')assert(guide.includes(pair),'Update the README measurement for '+item.id)
 }
}
checkRecord()
const env={...process.env,NODE_PATH:[path.join(root,'node_modules'),process.env.NODE_PATH].filter(Boolean).join(path.delimiter)}
invoke(['tools/build.cjs'],src,{env})
invoke(['tools/project-index.cjs','--check'],src,{env})
assert.equal(sha(read(path.join(src,'public/one.js'))),sha(read(path.join(win,'public/one.js'))),'source rebuild')
async function run(){
 const hosted=require(path.join(serverRoot,'server/hub.cjs')).hub({
  base:path.join(out,'temp-hub'),root:path.join(serverRoot,'web'),updates:false
 })
 const address=await hosted.listen()
 try{
  const stat=await (await fetch(address+'/v2/status')).json()
  assert.equal(stat.service,'SUAT Hub');assert.equal(stat.private,true)
  assert.equal((await fetch(address+'/api/session')).status,404)
  assert.match(await (await fetch(address+'/mobile-boot.js')).text(),/SUAT_HOSTED=true/)
 }finally{await hosted.close()}
 const modulePath=path.join(win,'server/main.cjs')
 const {serverFor,findCLI}=require(modulePath)
 assert.equal(path.resolve(findCLI()),cli)
 let used=false
 const forbidden=async()=>{used=true;throw new Error('No external traffic or authorization allowed in release verification')}
 const stub={status:forbidden,authorize:forbidden,pull:forbidden}
 const svc=serverFor({base:path.join(out,'empty-profile'),updates:false,cli:stub,vault:{read:async()=>null,supported:false},fetcher:forbidden})
 const origin=await svc.listen(0)
 try{
  const res=await fetch(origin)
  assert.equal(res.status,200);assert.match(await res.text(),/深理日常/)
  const health=await (await fetch(origin+'/api/health')).json()
  assert.equal(health.service,'SUAT One')
  assert.equal(health.version,pkg.version)
  assert.equal(health.build,require('../server/build-id.cjs').build)
  assert(read(path.join(win,'public/one.js')).toString('utf8').startsWith(require('./build.cjs').marker))
  const session=await (await fetch(origin+'/api/session',{headers:{'x-suat-client':'one'}})).json()
  assert(session.key)
  const news=await (await fetch(origin+'/api/news',{headers:{'x-suat-key':session.key}})).json()
  assert(news.items.length>=300)
  assert.equal((await fetch(origin+'/api/news')).status,403)
  console.log('Fresh Windows server',news.items.length,'public entries, no external calls')
 }finally{await svc.shutdown()}
 assert.equal(used,false)
 fs.writeFileSync(path.join(work,'verified-root.txt'),out)
 console.log('Checksums, binary comparison, source rebuild and isolated boot passed',path.basename(out))
}
run().catch(e=>{console.error(e);process.exitCode=1})

