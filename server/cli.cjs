'use strict'
const {spawn} = require('node:child_process')
const fs = require('node:fs/promises'), os = require('node:os'), path = require('node:path')
const {pullMail} = require('./wecom-mail.cjs')
const MiB = 1024*1024
const faults = {
 imapInvalid:'请核对学校邮箱、密码类型和收信授权。请勿使用学校统一认证密码。',
 missing:'没有找到企业微信官方组件。请使用完整的 Windows 版，或通过文件导入邮件。',
 network:'企业微信网络连接失败。检查网络、代理和电脑时间，恢复后重试。',
 timeout:'企业微信没有及时响应。可换网络再试，或缩短首次同步范围。',
 cancelled:'已停止本次连接。',
 expired:'当前授权已失效，官方组件未能续期。请重新扫码连接。',
 approval:'企业微信提示需要管理员审批。请在审批完成后再检查授权。等待期间可以使用本机文件导入。',
 denied:'企业微信拒绝读取邮件。请在企业微信确认机器人已获得“搜索与获取邮件内容”权限。若学校限制机器人，请联系管理员。',
 unbound:'尚未完成绑定。请用企业微信扫码，并在手机上确认授权。',
 account:'当前账号或企业未开放此项功能。请在企业微信中核对所属学校及机器人权限。',
 busy:'企业微信暂时限流。稍后会重试，避免连续点击。',
 io:'无法读写本机数据。请检查磁盘空间与当前 Windows 用户的文件夹权限。',
 invalid:'企业微信返回格式不符合预期。保留上次同步位置，请检查组件版本或稍后重试。',
 partial:'本次列表或正文不完整，已保留原有邮件和同步位置。请缩短同步范围或稍后重试。',
 huge:'本次返回内容过大，已保留上次进度。请缩短同步范围。',
 unknown:'企业微信组件执行失败。请检查网络和邮箱权限，也可以先导入邮件文件。'
}
class MailError extends Error {
  constructor(id,code){super(faults[id]||faults.unknown);this.id=id;this.code=/^\d{4,9}$/.test(String(code))?String(code):''}
}
// Classification is deliberately lossy. Never forward raw output, paths, tokens or account metadata to the UI/log.
function classify(s, fallback='unknown'){
 const code=s.match(/(?:errcode|error_code|错误码|code)["'\s:=：]+(\d{4,9})/i)?.[1]
 let id=fallback
 if(/待.{0,6}审批|审批中|管理员.{0,8}审批|审批.{0,5}通过后|需.{0,6}审核|pending approval|approval required|awaiting (?:admin )?approval/i.test(s))id='approval'
 else if(/853004|token.*(?:expired|invalid)|凭证.*(?:过期|无效)|(?:token|授权).*失效|自动刷新失败/i.test(s))id='expired'
 else if(/未授权|未配置凭证|请先.*auth init|unauthorized|not authenticated/i.test(s)&&!/(?:邮件|mail)/i.test(s))id='unbound'
 else if(/权限|未授权|permission|forbidden|denied|scope|不允许|无权|未开通.*邮件/i.test(s))id='denied'
 else if(/未开放|未启用|不支持|无此服务|企业.*限制|无效企业|机器人.*停用|not supported/i.test(s))id='account'
 else if(/too many|频繁|频率|限流|rate limit|429\b/i.test(s))id='busy'
 else if(/timeout|timed out|超时/i.test(s))id='timeout'
 else if(/network|dns|connect|certificate|网络|连接失败|域名|证书|tls|请求失败|893002/i.test(s))id='network'
 else if(/ioerror|893003|写入|无法保存/i.test(s))id='io'
 return new MailError(id,code)
}
function envFor(dir){
 const env={...process.env}
 // No inherited token overrides, hooks, alternate endpoints or CLI diagnostics.
 for(const name of Object.keys(env)) if(/^WECOM_CLI_/i.test(name))delete env[name]
 env.WECOM_CLI_CONFIG_DIR=dir
 return env
}
function run(exe,args,{cwd,config,timeout=35000,limit=16*MiB,signal,api=false}={}){
 return new Promise((resolve,reject)=>{
   if(signal?.aborted)return reject(new MailError('cancelled'))
   const child=spawn(exe,args,{cwd,env:envFor(config),windowsHide:true,shell:false,stdio:['ignore','pipe','pipe']})
   let size=0,stderr='',fault=''
   const out=[]
   const stop=(why)=>{fault=why;child.kill()}
   const abort=()=>stop('cancelled')
   signal?.addEventListener('abort',abort,{once:true})
   const timer=setTimeout(()=>stop('timeout'),timeout)
   const done=()=>{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
   child.stdout.on('data',b=>{size+=b.length;if(size>limit)stop('huge');else out.push(b)})
   child.stderr.on('data',b=>{if(stderr.length<24000)stderr+=b.toString('utf8').slice(0,24000)})
   child.once('error',()=>{done();reject(new MailError('missing'))})
   child.once('close',code=>{
     done()
     if(fault)return reject(new MailError(fault))
     const body=Buffer.concat(out).toString('utf8').trim()
     if(code!==0)return reject(classify(stderr+'\n'+body.slice(0,4096)))
     if(api){
       let result
       try{result=JSON.parse(body)}catch{return reject(new MailError('invalid'))}
       if(!result||typeof result!=='object')return reject(new MailError('invalid'))
       if(result.error||result.errcode)return reject(classify(JSON.stringify({error:result.error,errcode:result.errcode,message:result.message||result.errmsg})))
     }
     resolve(body)
   })
 })
}
async function job(fn){
 const base=await fs.realpath(os.tmpdir()),dir=await fs.mkdtemp(path.join(base,'suat-one-'))
 try{return await fn(dir)}
 finally{
   if(path.dirname(dir)===base&&/^suat-one-[a-zA-Z0-9]{6}$/.test(path.basename(dir))){
    await fs.rm(dir,{recursive:true,force:true,maxRetries:3}).catch(()=>{})
   }
 }
}
async function jobFile(dir,filename,max=2*MiB){
 const file=await fs.realpath(path.resolve(dir,filename))
 const rel=path.relative(dir,file)
 if(!rel||path.isAbsolute(rel)||rel==='..'||rel.startsWith('..'+path.sep))throw new MailError('invalid')
 const st=await fs.stat(file)
 if(!st.isFile()||st.size>max)throw new MailError('huge')
 return fs.readFile(file)
}
function makeCli(base,exe){
 const dir=path.join(base,'wecom')
 const call=(args,opts)=>run(exe,args,{config:dir,cwd:base,...opts})
 return {
   async status(){
    await fs.mkdir(dir,{recursive:true,mode:0o700})
    const status=await call(['auth','show','--status'],{timeout:10000,limit:2048})
    if(!['authorized','unauthorized'].includes(status))throw new MailError('invalid')
    return status==='authorized'
   },
   async version(){
    const version=await call(['--version'],{timeout:6000,limit:2048})
    return version.match(/\d+\.\d+\.\d+/)?.[0]||''
   },
   diagnose(signal){
    return job(async cwd=>{
     try{await call(['doctor','--out','report.json','--phase','env,fs,net,output','--max-mb','1'],{cwd,timeout:35000,limit:256*1024,signal})}
     catch(e){if(['cancelled','timeout','missing'].includes(e.id))throw e}
     const report=JSON.parse((await jobFile(cwd,'report.json',1024*1024)).toString('utf8'))
     const labels={'env.platform':'系统兼容性','fs.config_roundtrip':'配置保存与读取','fs.temp_roundtrip':'临时文件','fs.sandbox_write':'工作目录','fs.sandbox_escape_denied':'文件边界','net.dns':'解析企业微信域名','net.tls':'与企业微信建立加密连接','output.json':'数据格式','output.tty':'终端输出'}
     return report.checks.filter(i=>Object.hasOwn(labels,i.id)).map(i=>({name:labels[i.id],result:['PASS','FAIL','SKIP'].includes(i.status)?i.status:'SKIP'}))
    })
   },
   authorize(signal,report){
    return job(async cwd=>{
     const qrFile='bind.png'
     let sent=false
     const timer=setInterval(async()=>{
       if(sent||signal.aborted)return
       try{
         const png=await jobFile(cwd,qrFile,256*1024)
         if(!png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||!png.subarray(-8,-4).equals(Buffer.from('IEND')))return
         if(!signal.aborted){sent=true;report('data:image/png;base64,'+png.toString('base64'))}
       }catch{}
     },300)
     try{await call(['auth','init','--noninteractive','--no-browser','--output-qrcode',qrFile],{cwd,timeout:320000,limit:256*1024,signal})}
     finally{clearInterval(timer)}
    })
   },
   pull({signal,...params}){
    const end=Date.now()+180000
    return job(cwd=>pullMail({...params,run:args=>{
      const left=end-Date.now()
      if(left<100)throw new MailError('timeout')
      return call(args,{cwd,timeout:Math.min(45000,left),signal,api:true})
     },readBody:async filename=>(await jobFile(cwd,filename)).toString('utf8')
    })).catch(e=>{if(e instanceof MailError)throw e;throw new MailError('partial')})
   },
   async forget(){
    // Only this application's isolated credentials after explicit UI confirmation.
    const location=path.resolve(dir)
    if(path.dirname(location)!==path.resolve(base)||path.basename(location)!=='wecom')throw new MailError('io')
    const st=await fs.lstat(location).catch(()=>null)
    if(st?.isSymbolicLink())throw new MailError('io')
    if(st)await fs.rm(location,{recursive:true,force:true,maxRetries:2})
   }
 }
}
module.exports={makeCli,MailError,classify,envFor,jobFile,faults}
