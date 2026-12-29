'use strict'
const fs=require('node:fs/promises'),{existsSync,createReadStream}=require('node:fs')
const path=require('node:path'),os=require('node:os'),http=require('node:http'),{randomBytes}=require('node:crypto')
const {spawn}=require('node:child_process')
const {makeCli,MailError}=require('./cli.cjs'),{createVault}=require('./vault.cjs'),{mailService,merge}=require('./mail.cjs'),{imapService}=require('./imap.cjs')
const {refreshService}=require('./refresh.cjs'),{papers,weather}=require('./scholar.cjs')
const {alarmsService}=require('./alarms.cjs')
const {accountsService}=require('./accounts.cjs'),{educationService}=require('./education.cjs')
const {roomArchive,filename:roomFile}=require('./room-archive.cjs')
const {recognize}=require('./ocr.cjs')
const {service:arrivalService}=require('./arrivals.cjs')
const initialAccounts=require('../public/data/mp-headlines.json')
const root=path.resolve(__dirname,'..'),web=path.join(root,'public')
const campus=JSON.parse(require('node:fs').readFileSync(path.join(web,'data','campus.json'),'utf8'))
const port=18726,{version,build}=require('./build-id.cjs')
const defaultBase=path.join(process.env.LOCALAPPDATA||os.homedir(),'SUATOne')
const formats={'.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.txt':'text/plain; charset=utf-8','.webmanifest':'application/manifest+json','.woff2':'font/woff2','.csv':'text/csv; charset=utf-8'}
const findCLI=()=>[path.join(root,'runtime','wecom-cli.exe'),path.join(root,'node_modules','@wecom','cli-win32-x64','bin','wecom-cli.exe')].find(p=>existsSync(p))||path.join(root,'runtime','wecom-cli.exe')
const headers={
 'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin',
 'Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
 'Cache-Control':'no-store'
}
class BadRequest extends Error{constructor(status,msg){super(msg);this.status=status}}
async function body(req,limit=16384){
 if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw new BadRequest(415,'仅接收 JSON')
 const parts=[];let n=0
 for await(const c of req.iterator({destroyOnReturn:false})){n+=c.length;if(n>limit){req.resume();throw new BadRequest(413,'请求内容过长')}parts.push(c)}
 try{const o=JSON.parse(Buffer.concat(parts).toString('utf8'));if(o&&!Array.isArray(o)&&typeof o==='object')return o}catch{}
 throw new BadRequest(400,'参数无法读取')
}
function serverFor({base=defaultBase,cli=makeCli(base,findCLI()),vault=createVault(base),imapVault=createVault(path.join(base,'campus-imap')),makeImap,updates=true,fetcher,allowStop=false,reader,browser,notify,readBoard,liveBuses=updates||!!readBoard}={}){
 const key=randomBytes(32).toString('hex')
 const clients=new Set()
 let timer,refreshTimer,bound='',origin='',closing=false,initialisation
 const publish=(domain,seq)=>{for(const r of clients)r.write('data: '+JSON.stringify({domain,seq})+'\n\n')}
 const mail=mailService({cli,vault,change:publish})
 const imap=imapService({vault:imapVault,make:makeImap,change:publish})
 const mailRev=(a,b)=>b.rev?a.rev+'-'+b.rev:a.rev
 function mailStatus(){
   const a=mail.status(),b=imap.status()
   return {...a,imap:b,rev:mailRev(a,b)}
 }
 function combined(){
   const a=mail.list(),b=imap.list()
   return b.rev?{rev:mailRev(a,b),items:merge(b.items,a.items).items}:a
 }
 const feeds=refreshService({base,seed:campus,change:publish,download:fetcher})
 const mp=accountsService({base,change:publish,download:fetcher,initial:initialAccounts,reader})
 const buses=arrivalService({enabled:liveBuses,read:readBoard})
 const alarms=alarmsService({base,change:publish,...(notify?{notify,supported:true}:{})})
 const school=educationService({base,change:publish,browser})
 const api=async(req,res,url,send)=>{
  const get=req.method==='GET',p=url.pathname
  if(get&&p==='/api/health')return send(200,{service:'SUAT One',schema:1,version,build})
  if((req.headers.origin&&req.headers.origin!==origin)||(!get&&req.headers.origin!==origin)||
     (req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'))throw new BadRequest(403,'仅允许本机页面访问')
  if(get&&p==='/api/live'){
    if(req.headers['sec-fetch-site']!=='same-origin'||clients.size>=12)throw new BadRequest(403,'请重新打开本机窗口')
    res.writeHead(200,{...headers,'Content-Type':'text/event-stream','Connection':'keep-alive'})
    res.write('retry: 15000\n\n');clients.add(res);res.on('close',()=>clients.delete(res));return
  }
  if(get&&p==='/api/session'&&req.headers['x-suat-client']==='one')return send(200,{key,service:'SUAT One',allowStop})
  if(req.headers['x-suat-key']!==key)throw new BadRequest(403,'本地服务已重启，请重连')
  await initialisation
  if(get){
   if(p==='/api/rooms/history')return send(200,{history:await roomArchive(base)})
   if(p==='/api/status')return send(200,{version,build,alarms:alarms.status(),buses:liveBuses,roomHistory:existsSync(path.join(base,roomFile)),mail:mailStatus(),feed:feeds.status(),accounts:mp.status(),education:school.status()})
   if(p==='/api/mail')return send(200,combined())
   if(p==='/api/news')return send(200,{items:feeds.news(),feed:feeds.status()})
   if(p==='/api/accounts')return send(200,{items:mp.items(),status:mp.status()})
   if(p==='/api/weather')return send(200,await weather())
   throw new BadRequest(404,'未找到接口')
  }
  if(req.method!=='POST')throw new BadRequest(405,'请求方式不支持')
  const obj=await body(req,p==='/api/ocr/reservation'?5600100:p==='/api/alarms'?82000:16384)
  let ok=true
  switch(p){
   case '/api/alarms':{
     const result=await alarms.command(obj)
     if(result.error)throw new BadRequest(409,result.error)
     return send(200,result)
   }
   case '/api/bus/arrival':{
     const result=await buses.query(obj.line,obj.index,obj.source)
     if(result.error==='station')throw new BadRequest(400,'请选择有效线路和上车站。')
     return send(200,result)
   }
   case '/api/ocr/reservation':{
     if(obj.consent!==true)throw new BadRequest(400,'需选择单场预约截图。')
     try{
      const {fromScreenshot}=await import('../public/app/reservation.mjs')
      const raw=await recognize(obj.image)
      return send(200,{slot:fromScreenshot(raw)})
     }catch(e){
      throw new BadRequest(422,/^[\u4e00-\u9fa5W]/.test(e.message)&&e.message.length<140?e.message:'截图未能识别，请手填日期和时段。')
     }
   }
   case '/api/imap/connect':ok=imap.connect(obj);break
   case '/api/imap/pull':ok=imap.pull();break
   case '/api/imap/pause':ok=await imap.interrupt();break
   case '/api/imap/resume':ok=imap.resume();break
   case '/api/imap/forget':if(obj.confirm!==true)throw new BadRequest(400,'请确认移除本机 IMAP 授权');ok=await imap.interrupt(true);break
   case '/api/mail/check':ok=mail.check();break
   case '/api/mail/test':ok=mail.diagnose();break
   case '/api/mail/connect':if(obj.consent!==true)throw new BadRequest(400,'请先确认扫码授权');ok=mail.connect(obj.reset===true);break
   case '/api/mail/pull':ok=mail.pull(obj.rescan===true);break
   case '/api/mail/config':ok=mail.configure(obj);break
   case '/api/mail/pause':await mail.stopAuto();break
   case '/api/mail/cancel':await mail.cancel();break
   case '/api/mail/clear':if(obj.confirm!==true)throw new BadRequest(400,'请确认清除本机邮件缓存');await mail.forget(obj.reset===true);break
   case '/api/accounts':{
     if(!await mp.command(obj.mode,obj.consent))throw new BadRequest(409,'请等待本轮结束，或在一分钟后再次检查。')
     return send(200,mp.status())
   }
   case '/api/education':{
     if(obj.mode==='preview'||obj.mode==='check'){
       const result=school.get(obj.kind)
       if(!result||obj.at!==result.at)throw new BadRequest(409,'表格已经变化或预览已过期，请重新读取。')
       return send(200,obj.mode==='check'?{current:true}:result)
     }
     if(!school.command(obj.mode,obj.consent))throw new BadRequest(409,'请先打开学校页面并等待当前读取结束。')
     return send(200,school.status())
   }
   case '/api/feed/update':return send(200,{started:feeds.start(true),feed:feeds.status()})
   case '/api/papers':return send(200,await papers({scope:obj.scope,q:obj.q}))
   case '/api/stop':if(!allowStop||obj.confirm!==true)throw new BadRequest(403,'此处无法停止服务');send(200,{stopping:true});setImmediate(()=>shutdown());return
   default:throw new BadRequest(404,'未找到接口')
  }
  if(!ok)throw new BadRequest(409,'已有任务在运行，请稍后再试')
  send(200,{mail:mailStatus()})
 }
 const server=http.createServer(async(req,res)=>{
   function send(code,payload){if(!res.headersSent){res.writeHead(code,{...headers,'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(payload))}}
   try{
    if(req.headers.host!==bound||!req.url.startsWith('/')||req.url.startsWith('//'))throw new BadRequest(403,'请使用本机地址')
    const url=new URL(req.url,origin)
    if(url.origin!==origin)throw new BadRequest(403,'来源无效')
    if(url.pathname.startsWith('/api/'))return await api(req,res,url,send)
    if(!['GET','HEAD'].includes(req.method))throw new BadRequest(405,'请求方式不支持')
    const route=url.pathname==='/'?'/index.html':url.pathname
    if(!/^\/[A-Za-z0-9._/-]+$/.test(route)||route.includes('/.')||route.includes('..'))throw new BadRequest(404,'页面不存在')
    const file=path.resolve(web,'.'+route)
    const type=formats[path.extname(file)]
    if(!type||!file.startsWith(web+path.sep))throw new BadRequest(404,'文件不存在')
    const resolved=await fs.realpath(file).catch(()=>null)
    if(!resolved||!resolved.startsWith(web+path.sep))throw new BadRequest(404,'文件不存在')
    const st=await fs.stat(resolved)
    if(!st.isFile())throw new BadRequest(404,'文件不存在')
    const isWorld=route.startsWith('/world/')
    const csp=route==='/lib/hub-client.js'?"default-src 'none'; connect-src https: http://127.0.0.1:* http://localhost:* http://[::1]:*; frame-ancestors 'none'":"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors "+(isWorld?"'self'":"'none'")
    res.writeHead(200,{...headers,'Content-Type':type,'Content-Length':st.size,'Content-Security-Policy':csp,'X-Frame-Options':isWorld?'SAMEORIGIN':'DENY','Cache-Control':'no-cache'})
    if(req.method==='HEAD')res.end()
    else createReadStream(resolved).on('error',()=>res.destroy()).pipe(res)
   }catch(e){
    if(e instanceof BadRequest)return send(e.status,{error:e.message})
    if(e instanceof MailError)return send(400,{error:e.message})
    send(503,{error:'服务暂时不可用，请检查网络或稍后重试。'})
   }
 })
 async function listen(wanted=port){
  await fs.mkdir(base,{recursive:true,mode:0o700})
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(wanted,'127.0.0.1',()=>{server.off('error',reject);resolve()})})
  bound='127.0.0.1:'+server.address().port;origin='http://'+bound
  initialisation=Promise.all([mail.boot(),imap.boot(),feeds.load(),mp.load(),alarms.load()])
  await initialisation
  const cycle=()=>{mail.tick();imap.tick();if(updates){feeds.start();mp.tick()}}
  cycle()
  alarms.tick()
  timer=setInterval(()=>{mail.tick();imap.tick();alarms.tick()},3000)
  refreshTimer=setInterval(()=>{school.tick();if(updates){feeds.start();mp.tick()}for(const c of clients)c.write(': heartbeat\n\n')},30000)
  return origin
 }
 async function shutdown(){
  if(closing)return
  closing=true;clearInterval(timer);clearInterval(refreshTimer)
  for(const c of clients)c.end()
  const close=new Promise(resolve=>{server.close(resolve);server.closeIdleConnections()})
  await Promise.allSettled([mail.shutdown(),imap.shutdown(),alarms.shutdown(),feeds.shutdown(),mp.shutdown(),school.shutdown(),buses.shutdown(),close])
 }
 return {listen,shutdown,mail,imap,feeds,server,mp,school,alarms}
}
function show(address){
 if(process.platform!=='win32')return
 const exe=path.join(process.env.SystemRoot||'C:\\Windows','explorer.exe')
 spawn(exe,[address],{windowsHide:true,stdio:'ignore',detached:true}).on('error',()=>{}).unref()
}
async function main(){
 const args=new Set(process.argv.slice(2))
 const svc=serverFor({updates:!args.has('--offline'),allowStop:true})
 try{
  const origin=await svc.listen()
  console.log('深理日常 SUAT One '+version+' · '+build+'  '+origin+'\n仅供本机访问。关闭服务后自动更新会暂停。按 Ctrl+C 退出。')
  if(args.has('--open'))show(origin)
  process.on('SIGINT',()=>svc.shutdown())
  process.on('SIGTERM',()=>svc.shutdown())
 }catch(e){
   const url='http://127.0.0.1:'+port
   if(e.code==='EADDRINUSE'){
    const r=await fetch(url+'/api/health',{redirect:'error',signal:AbortSignal.timeout(2500)}).then(x=>x.json()).catch(()=>null)
    if(r?.service==='SUAT One'&&r?.schema===1){
     if(r.version!==version||r.build!==build){
      console.error('另一版本正在运行。请先在「我的 → 设置与备份」停止旧服务，再双击启动新版。浏览器里的日程和成绩会保留。')
      if(args.has('--open'))show(url+'/#me/settings')
      process.exitCode=1
      return
     }
     if(args.has('--open'))show(url)
     console.log('服务已在运行  '+url);return
    }
    console.error('端口 '+port+' 已被其他程序占用，请关闭占用它的程序再启动。')
   }else console.error('无法启动本机服务。请检查本机数据目录权限或重新解压。')
   process.exitCode=1
 }
}
module.exports={serverFor,findCLI}
if(require.main===module)main()
