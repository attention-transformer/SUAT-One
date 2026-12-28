'use strict'
// Standalone sync and public information service. It cannot call any Windows
// education, email, account-login or OS interfaces, even when on the same host.
const fs=require('node:fs'),fsp=fs.promises,path=require('node:path'),http=require('node:http'),os=require('node:os')
const {createHash}=require('node:crypto')
const {storage,maxSize,validId,validToken}=require('./sync-store.cjs')
const {service:busService}=require('./arrivals.cjs')
const {refreshService}=require('./refresh.cjs')
const {syncTeam,mergeArticles}=require('./accounts.cjs')
const seed=require('../public/data/campus.json')
const publicArticles=require('../public/data/mp-headlines.json').items
const revision=payload=>createHash('sha256').update(payload).digest('hex').slice(0,20)
const cleanOrigin=raw=>{
 try{const u=new URL(raw)
 if((u.protocol==='https:'||u.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(u.hostname))&&u.origin===raw)return u.origin
 }catch{}
 return ''
}
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.woff2':'font/woff2','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.txt':'text/plain','.webmanifest':'application/manifest+json','.md':'text/plain'}
const noCache={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'SAMEORIGIN','Permissions-Policy':'microphone=(), payment=(), usb=()'}
async function body(req,cap){
 if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw Error('type')
 if(Number(req.headers['content-length'])>cap)throw Error('size')
 const buffers=[];let n=0
 for await(const chunk of req.iterator({destroyOnReturn:false})){
  if((n+=chunk.length)>cap)throw Error('size')
  buffers.push(chunk)
 }
 const doc=JSON.parse(Buffer.concat(buffers).toString('utf8'))
 if(!doc||typeof doc!=='object'||Array.isArray(doc))throw Error('type')
 return doc
}
function hub({base,root,origins=[],capacity,clock=Date.now,updates=true,buses=updates,readBoard,download,interval,refreshGap,publicOnly=false}={}){
 if(!base||origins.some(x=>!cleanOrigin(x)))throw Error('请配置独立数据目录和有效的 HTTPS 来源。')
 const allow=new Set(origins),publicDir=path.join(base,'public-cache')
 if(root&&[base,publicDir].some(p=>path.resolve(p).startsWith(path.resolve(root)+path.sep)||path.resolve(p)===path.resolve(root)))throw Error('数据目录不可放进静态站点。')
 const reader=refreshService({base:publicDir,seed,clock,download,interval,gap:refreshGap,change:()=>{cached=null}})
 const live=busService({enabled:buses,read:readBoard,clock})
 const vault=publicOnly?null:storage({base:path.join(base,'private'),clock,capacity})
 const cacheFile=path.join(publicDir,'handbook.json')
 let timer,stopping=false,teamJob,controller,cached,self,server
 let team={items:publicArticles,checked:0,history:[],ok:false}
 async function fetchTeam(){
  controller=new AbortController()
  try{
   const result=await syncTeam({history:team.history,signal:controller.signal,now:clock(),download,gap:refreshGap})
   if(stopping)return
   const next={history:result.history,items:mergeArticles(result.items,team.items),checked:clock(),ok:!!result.ok}
   await fsp.mkdir(publicDir,{recursive:true})
   await fsp.writeFile(cacheFile+'.tmp',JSON.stringify(next))
   await fsp.rename(cacheFile+'.tmp',cacheFile);team=next;cached=null
  }catch{team={...team,checked:clock(),ok:false};cached=null}
  finally{teamJob=null}
 }
 function tick(){
  if(stopping||!updates)return
  reader.start()
  if(!teamJob&&(!team.checked||clock()-team.checked>=(team.ok?4*3600000:1800000)))teamJob=fetchTeam()
 }
 function snapshot(){
  const status=reader.status()
  if(!cached||cached.checked!==status.checked||cached.team!==team.checked){
   const payload=JSON.stringify({kind:'suat-public/2',items:reader.news(),reports:status.reports,checked:status.checked,success:status.success,
    articles:team.items.filter(x=>x.channel!=='reader'),team:{checked:team.checked,ok:team.ok}})
   cached={payload,checked:status.checked,team:team.checked,tag:'"'+revision(payload)+'"'}
  }
  return cached
 }
 const rates=new Map()
 function limited(ip,key,cap){
  const stamp=clock(),id=ip+'-'+key
  let slot=rates.get(id)
  if(!slot||stamp-slot.time>=60000){
   if(rates.size>=3000){for(const [k,v] of rates)if(stamp-v.time>=60000)rates.delete(k);if(rates.size>=3000)return true}
   rates.set(id,slot={time:stamp,n:0})
  }
  return ++slot.n>cap
 }
 async function respond(req,res){
  const raw=req.url,origin=req.headers.origin
  const cors={}
  const send=(code,data,headers={})=>{
   if(res.writableEnded||res.destroyed)return
   res.writeHead(code,{...noCache,...cors,'Content-Type':'application/json; charset=utf-8',...headers})
   res.end(data==null?undefined:typeof data==='string'||Buffer.isBuffer(data)?data:JSON.stringify(data))
  }
  if(stopping)return send(503,{error:'服务正在关闭。'})
  if(raw.length>800||!raw.startsWith('/')||raw.startsWith('//')||raw.includes('\\'))return send(400,{error:'地址无效。'})
  const u=new URL(raw,'http://localhost'),p=u.pathname,method=req.method
  if(!p.startsWith('/v2/')){
    if(!root||!['GET','HEAD'].includes(method)||!/^[/\w.-]+$/.test(p)||p.split('/').some(s=>s.startsWith('.')))return send(404,{error:'未找到页面。'})
    const rel=p==='/'?'index.html':p.slice(1)
    const type=mime[path.extname(rel)]
    if(!type||!/^((assets|world|lib)\/[\w./-]+|[\w.-]+)$/.test(rel))return send(404,{error:'未找到文件。'})
    const file=path.resolve(root,rel)
    if(!file.startsWith(path.resolve(root)+path.sep))return send(404,null)
    try{
      const real=await fsp.realpath(file)
      if(!real.startsWith((await fsp.realpath(root))+path.sep))return send(404,null)
      let bytes=await fsp.readFile(real)
      if(rel==='mobile-boot.js')bytes=Buffer.concat([bytes,Buffer.from('\nwindow.SUAT_HOSTED=true;\n')])
      return send(200,method==='HEAD'?null:bytes,{'Content-Type':type,'Cache-Control':'no-cache','Content-Security-Policy':"base-uri 'self'; object-src 'none'; frame-ancestors 'self'; form-action 'self'"})
    }catch{return send(404,null)}
  }
  if(origin){
    if(!cleanOrigin(origin)||(!allow.has(origin)&&origin!==self&&!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(origin)))return send(403,{error:'此页面来源未获许可。'})
    Object.assign(cors,{'Vary':'Origin','Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Authorization, Content-Type, If-None-Match','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Expose-Headers':'ETag','Access-Control-Max-Age':'600'})
  }
  if(method==='OPTIONS')return send(204,null)
  if(!['GET','POST'].includes(method)||u.search||u.hash)return send(400,{error:'地址或操作无效。'})
  const remote=req.socket.remoteAddress||'unknown'
  if(limited(remote,'requests',600))return send(429,{error:'操作较多，稍后自动重试。'})
  if(method==='GET'&&p==='/v2/status'){
   const s=reader.status()
   return send(200,{service:'SUAT Hub',schema:2,private:!!vault,buses,checked:s.checked,success:s.success,count:s.count,available:s.reports.filter(x=>x.count).length,
    team:team.checked,updating:s.running||!!teamJob,updates,tag:snapshot().tag})
  }
  if(method==='GET'&&p==='/v2/campus'){
   const {tag,payload}=snapshot()
   if(req.headers['if-none-match']===tag)return send(304,null,{ETag:tag})
   return send(200,payload,{ETag:tag})
  }
  if(method!=='POST')return send(404,null)
  if(p==='/v2/bus'){
   if(limited(remote,'boards',65))return send(429,{error:'请稍后再查。'})
   const {line,index,source}=await body(req,2048)
   if(!['A','B'].includes(line)||!Number.isInteger(index)||!['jtzs','chelaile'].includes(source))return send(400,{error:'station'})
   const result=await live.query(line,index,source)
   return send(result.error==='station'?400:200,result)
  }
  if(!vault||!/^\/v2\/(create|read|write|remove)$/.test(p))return send(404,null)
  const token=req.headers.authorization?.match(/^Bearer ([\w-]{43})$/)?.[1]
  if(!validToken(token))return send(403,{error:'需要同步凭据。'})
  const write=p==='/v2/create'||p==='/v2/write'
  if(limited(remote,write?'write':'read',write?65:300))return send(429,{error:'请求过多，请稍后重试。'})
  const doc=await body(req,write?Math.ceil(maxSize*4/3)+2048:1024)
  if(!validId(doc.id))return send(422,{error:'同步空间编号无效。'})
  const result=p==='/v2/create'?vault.create(token,doc.id,doc.auth,doc.payload)
   :p==='/v2/read'?vault.read(doc.id,token,doc.known):vault.edit(doc.id,token,doc.revision,doc.payload,p==='/v2/remove')
  send(result.status,result.body)
 }
 async function listen(port=0,host='127.0.0.1'){
  if(server)throw Error('Service already active')
  if(!['127.0.0.1','0.0.0.0'].includes(host)||host==='0.0.0.0'&&!origins.length)throw Error('开放部署需要明确配置 HTTPS 来源。')
  await reader.load()
  try{
   const v=JSON.parse(await fsp.readFile(cacheFile,'utf8'))
   if(Array.isArray(v.items)&&Array.isArray(v.history))team={...v,items:mergeArticles(v.items,publicArticles)}
  }catch{}
  server=http.createServer({requestTimeout:30000,headersTimeout:15000},(req,res)=>respond(req,res).catch(e=>{
    req.resume()
    if(!res.headersSent)res.writeHead(e.message==='size'?413:400,{...noCache,'Content-Type':'application/json'})
    res.end('{"error":"请求未完成，请检查数据和服务。"}')
  }))
  await new Promise((yes,no)=>{server.once('error',no);server.listen(port,host,yes)})
  self='http://127.0.0.1:'+server.address().port
  tick()
  if(updates){timer=setInterval(tick,60000);timer.unref()}
  return self
 }
 async function close(){
  if(stopping)return
  stopping=true;clearInterval(timer);controller?.abort()
  const done=server?.listening?new Promise(ok=>server.close(ok)):null
  server?.closeIdleConnections?.()
  await Promise.allSettled([done,reader.shutdown(),live.shutdown(),teamJob])
  vault?.close()
 }
 return {listen,close,invite:ttl=>vault.invite(ttl),publicSnapshot:snapshot}
}
async function main(){
 const dir=path.resolve(process.env.SUAT_HUB_DATA||path.join(os.homedir(),'.suat-hub'))
 if(process.argv.includes('--invite')){
  const db=storage({base:path.join(dir,'private')})
  try{console.log('一次性邀请码，30 分钟有效，请只在自己的设备使用。\n'+db.invite())}finally{db.close()}
  return
 }
 const origins=(process.env.SUAT_HUB_ORIGINS||'').split(',').map(x=>x.trim()).filter(Boolean)
 const site=path.resolve(__dirname,'../web')
 const root=path.resolve(process.env.SUAT_HUB_WEB||(fs.existsSync(path.join(site,'mobile-boot.js'))?site:path.join(__dirname,'../交付-2.0/深理日常-手机网页')))
 if(!fs.existsSync(path.join(root,'mobile-boot.js')))throw Error('请指定手机网页目录，或先构建手机网页包。')
 const instance=hub({base:dir,root,origins,capacity:Number(process.env.SUAT_HUB_CAPACITY||100),publicOnly:process.argv.includes('--public-only'),
   updates:!process.argv.includes('--offline'),buses:!process.argv.includes('--no-bus')&&!process.argv.includes('--offline')})
 const address=await instance.listen(Number(process.env.PORT||18727),process.env.SUAT_HUB_BIND||'127.0.0.1')
 console.log('深理日常移动服务已启动。'+address)
 for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>instance.close())
}
module.exports={hub,cleanOrigin}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1})
