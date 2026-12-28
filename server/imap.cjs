'use strict'
// User-initiated, local-only access to a school mailbox. Never exposed by the sync hub.
const {createHash}=require('node:crypto')
const {Parser}=require('htmlparser2')
const {ImapFlow}=require('imapflow')
const {normalizeJson}=require('../public/lib/mail-import.js')
const {classify}=require('../public/lib/mail-classify.js')
const {MailError}=require('./cli.cjs')
const {merge}=require('./mail.cjs')
const host='imap.exmail.qq.com',limit=60,maxBytes=96*1024
const methods=Object.freeze(['client','mailbox'])
const reasons={
 auth:'邮箱未接受本次授权。请在学校邮箱核对 IMAP 权限和客户端专用密码，已停止重试。',
 mailboxAuth:'邮箱未接受独立密码。请检查邮箱地址和 IMAP 开关。若已开启微信安全登录，请改用客户端专用密码。已停止重试。',
 readonly:'未能以只读方式打开收件箱。已停止读取，请在学校邮箱检查权限。',
 network:'暂时无法连接收信服务器。请检查网络，稍后再试。',
 storage:'无法读取或更新 Windows 加密凭据。请先移除已保存的授权再试。',
 protocol:'邮件服务暂时无法返回收件箱内容。请稍后再试。'
}
function address(value){
 const user=typeof value==='string'?value.trim():''
 if(user.length>100||!(/^[a-z0-9_+.-]{1,64}@(?:stu\.)?suat-sz\.edu\.cn$/i.test(user)))return ''
 return user
}
function secret(value,method){
 return methods.includes(method)&&typeof value==='string'&&value.length>=6&&value.length<=256&&
  !/[\0-\x1f\x7f]/.test(value)&&(method==='mailbox'?!!value.trim():!/\s/.test(value))
}
function textOnly(html){
 const ignored=new Set(['script','style','head','template','noscript','svg','iframe','object','audio','video'])
 const breaks=new Set(['p','br','div','hr','tr','li','h1','h2','h3','h4','h5','h6','blockquote'])
 let output='',skip=0
 const parser=new Parser({
  onopentag(tag){if(ignored.has(tag))skip++;if(!skip&&breaks.has(tag))output+='\n'},
  onclosetag(tag){if(ignored.has(tag)&&skip>0)skip--},
  ontext(text){if(!skip)output+=text}
 },{decodeEntities:true})
 parser.end(html)
 return output.replace(/[\x00-\x08\x0b-\x1f]+/g,' ').replace(/\s*\n\s*/g,'\n').trim()
}
function bodyPart(node,parts=[],depth=0){
 if(!node||depth>12||parts.length>100||node.disposition?.toLowerCase()==='attachment'||node.dispositionParameters?.filename||node.parameters?.name)return
 const type=String(node.type||'').toLowerCase()
 if(type.startsWith('multipart/')){
  for(const child of node.childNodes||[])bodyPart(child,parts,depth+1)
 }else if(['text/plain','text/html'].includes(type)){
  const id=String(node.part||(depth===0?'1':''))
  if(/^[1-9]\d*(?:\.[1-9]\d*)*$/.test(id))parts.push({id,html:type==='text/html'})
 }
 return parts.find(p=>!p.html)||parts[0]
}
async function readMessage(client,m,identity){
 const part=bodyPart(m.bodyStructure),envelope=m.envelope||{},from=envelope.from?.[0]||{}
 let body=''
 if(part){
  const response=await client.download(String(m.uid),part.id,{uid:true,maxBytes,chunkSize:32768})
  if(response?.content){
   const chunks=[]
   let size=0
   for await(const chunk of response.content){
    const data=Buffer.from(chunk).subarray(0,maxBytes-size)
    chunks.push(data);size+=data.length
    if(size>=maxBytes)break
   }
   const text=Buffer.concat(chunks).toString('utf8')
   body=(part.html?textOnly(text):text)+(size>=maxBytes?'\n\n[正文过长，已截取前 96 KB。请在学校邮箱核对原文。]':'')
  }
 }
 const fallbackId='local-imap-'+createHash('sha256').update(identity+'/'+m.uid).digest('hex')
 const date=new Date(envelope.date||m.internalDate||0)
 return normalizeJson({subject:String(envelope.subject||'').slice(0,1024),senderName:String(from.name||'').slice(0,256),
  senderEmail:String(from.address||'').slice(0,320),date:isNaN(date)?'':date.toISOString(),
  body:body.trim()||'[无可预览的文字正文，请在学校邮箱查看。]',messageId:envelope.messageId||fallbackId,folder:'收件箱'})
}
async function inbox(client,user,now,previous,stillCurrent,progress){
 const validity=String(client.mailbox.uidValidity)
 // Rebuild the small window so messages moved out of INBOX disappear on the next check.
 const hits=await client.search({since:new Date(now-7*86400000)},{uid:true})
 if(!Array.isArray(hits))throw Error('protocol')
 const ids=hits.filter(x=>Number.isSafeInteger(x)&&x>0).sort((a,b)=>b-a).slice(0,limit)
 const wanted=new Set(ids),byId=new Map(),need=[]
 for(const uid of ids){
  if(validity===previous.validity&&previous.byId.has(uid))byId.set(uid,previous.byId.get(uid))
  else need.push(uid)
 }
 if(need.length){
  progress(0,need.length)
  const messages=[]
  // No secondary commands while the fetch iterator holds the IMAP command lock.
  for await(const msg of client.fetch(need.join(','),{uid:true,envelope:true,internalDate:true,bodyStructure:true},{uid:true})){
   if(wanted.has(msg.uid))messages.push(msg)
  }
  let completed=0
  for(const msg of messages){
   if(!stillCurrent())return
   const row=await readMessage(client,msg,user.toLowerCase()+'/'+validity)
   // The same rules run even when no browser is open. Corrections stay in that browser.
   row.imapClass=classify(row)
   byId.set(msg.uid,row)
   progress(++completed,need.length)
  }
 }
 const merged=merge([...byId.values()],[])
 const same=validity===previous.validity
 const added=same?new Set([...byId].filter(([uid])=>uid>previous.high).map(([,row])=>row.messageId)):new Set()
 for(const row of previous.items)added.delete(row.messageId)
 return {validity,byId,items:merged.items,clipped:merged.clipped||hits.length>limit,
   high:Math.max(same?previous.high:0,...byId.keys()),added:added.size}
}
function empty(){return {byId:new Map(),items:[],clipped:false,high:0,added:0}}
function imapService({vault,make=options=>new ImapFlow(options),clock=Date.now,change=()=>{}}){
 let credentials=null,cache=empty(),client=null,worker=null,stopped=false,ready=false,epoch=0,rev=0
 let keep=false,paused=false,activity='',since=0,next=0,problem='',failures=0,pending=false
 let method='client',progress=null,lastCheck='',autoReceived=0,lastArrival=0
 const signal=()=>change('mail',rev)
 const status=()=>({supported:vault.supported,active:!!credentials,connected:ready,watching:ready&&!!client?.capabilities?.has('IDLE'),
  methods,method,progress,lastCheck,autoReceived,lastArrival,classified:cache.items.filter(m=>m.imapClass?.type).length,
  types:new Set(cache.items.map(m=>m.imapClass?.type).filter(Boolean)).size,
  review:cache.items.filter(m=>m.imapClass?.needsReview).length,
  activity,keep,paused,count:cache.items.length,clipped:cache.clipped,since,next,rev,issue:reasons[problem]||''})
 function resetCache(){
  cache=empty();since=0;lastCheck='';lastArrival=0;autoReceived=0;progress=null;rev++
 }
 function close(){
  const c=client
  client=null;ready=false;pending=false
  try{c?.close()}catch{}
 }
 const save=()=>keep&&credentials?vault.save({items:[],...credentials,paused}):vault.clear()
 function perform(kind,fn){
  if(stopped||worker)return false
  const current=++epoch
  activity=kind;problem=''
  worker=Promise.resolve().then(()=>fn(()=>!stopped&&epoch===current)).catch(()=>{
   close();problem='storage';paused=true;next=0
  }).finally(()=>{worker=null;activity='';progress=null;signal()})
  signal()
  return true
 }
 function disconnect(){
  close()
  if(!credentials||stopped||paused)return
  problem='network';next=clock()+Math.min(1800000,30000*2**Math.min(failures++,6))
  signal()
 }
 function wake(c){
  if(client!==c||!ready||paused||stopped)return
  pending=true
  if(!worker)next=clock()+500
 }
 async function sync(current,via='manual'){
  const first=via==='connect'
  next=0;pending=false
  let stage='network'
  try{
   if(!ready){
    const c=client=make({host,port:993,secure:true,tls:{servername:host,rejectUnauthorized:true,minVersion:'TLSv1.2'},
     auth:{user:credentials.user,pass:credentials.pass},disableAutoEnable:true,disableCompression:true,
     logger:false,logRaw:false,autoIdleDelay:1800,maxIdleTime:240000,connectionTimeout:12000,greetingTimeout:10000,socketTimeout:330000})
    c.on('error',()=>{if(client===c&&!worker)disconnect()})
    c.on('close',()=>{if(client===c&&!worker)disconnect()})
    c.on('exists',()=>wake(c));c.on('expunge',()=>wake(c))
    await c.connect()
    if(!current())return
    stage='readonly'
    const box=await c.mailboxOpen('INBOX',{readOnly:true})
    if(!box?.readOnly||!c.mailbox?.readOnly)throw Error('readonly')
    if(!current())return
    ready=true
   }
   stage='protocol'
   const result=await inbox(client,credentials.user,clock(),cache,current,(done,total)=>{
    if(!current())return
    progress={done,total}
    if(!done||done%5===0)signal()
   })
   if(!current())return
   if(client.usable===false)throw Error('disconnected')
   if(first&&keep){
    stage='storage'
    await save()
    if(!current())return
   }
   cache=result;rev++;since=clock();failures=0;problem='';lastCheck=via
   if(result.added&&(via==='notify'||via==='timer'||via==='reconnect')){
    autoReceived+=result.added;lastArrival=since
   }
   next=since+(pending?500:180000)
  }catch(e){
   if(!current())return
   const denied=e?.authenticationFailed||['AUTHENTICATIONFAILED','AUTHORIZATIONFAILED','NOPERM','PRIVACYREQUIRED'].includes(e?.serverResponseCode)
   close()
   problem=denied?(method==='mailbox'?'mailboxAuth':'auth'):stage
   if(first||denied||stage==='storage'||stage==='readonly'){
    paused=true;next=0
    if(first||denied){
     credentials=null
     if(denied)resetCache()
     if(keep)await vault.clear()
     keep=false
    }else if(keep)await save()
   }else next=clock()+Math.min(1800000,30000*2**Math.min(failures++,6))
  }
 }
 async function boot(){
  try{
   const data=await vault.read()
   // Old DPAPI entries were exclusively for client-specific passwords.
   const stored=data?.method===undefined?'client':data.method
   if(data&&vault.supported&&address(data.user)&&secret(data.pass,stored)){
    method=stored
    credentials={user:address(data.user),pass:data.pass,method};keep=true;paused=data.paused===true
    if(!paused)next=clock()
   }else if(data)problem='storage'
  }catch{problem='storage';paused=true}
 }
 function connect(obj){
  const user=address(obj.user),requested=obj.method===undefined?'client':obj.method
  if(obj.consent!==true||!user||!secret(obj.pass,requested)||typeof obj.keep!=='boolean'||(obj.keep&&!vault.supported))throw new MailError('imapInvalid')
  if(credentials||cache.items.length)return false
  return perform('connecting',async current=>{
   if(vault.supported)await vault.clear()
   if(!current())return
   method=requested
   credentials={user,pass:obj.pass,method};keep=obj.keep;paused=false;failures=0;since=0
   await sync(current,'connect')
  })
 }
 function pull(){return !!credentials&&!paused&&perform('syncing',sync)}
 function resume(){
  return !!credentials&&paused&&perform('connecting',async current=>{
   paused=false;failures=0
   if(keep)await save()
   if(current())await sync(current,'resume')
  })
 }
 async function interrupt(forget=false){
  if(stopped)return false
  ++epoch;paused=true;next=0;close()
  await worker
  if(stopped)return false
  const ran=perform('saving',async()=>{
   if(forget){credentials=null;keep=false;resetCache();method='client';failures=0;paused=false;await vault.clear()}
   else if(keep)await save()
  })
  await worker
  return ran
 }
 async function shutdown(){stopped=true;epoch++;close();await worker;credentials=null;cache=empty()}
 function tick(){
  if(!next||next>clock()||!credentials||worker||stopped||paused)return
  const via=!ready?(since?'reconnect':'startup'):pending?'notify':'timer'
  perform('syncing',current=>sync(current,via))
 }
 return {status,list:()=>({rev,items:cache.items}),boot,connect,pull,interrupt,resume,tick,shutdown,idle:async()=>{await worker}}
}
module.exports={imapService,bodyPart,textOnly,readMessage}
