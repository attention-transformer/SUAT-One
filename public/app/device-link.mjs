// Short-lived, local-only pairing. Neither signalling nor data goes through a service.
// The browser provides DTLS. Files are independently password-encrypted by backup.mjs.
export const maxDirect=32*1024*1024
const prefix='SUAT1.',span=5*60*1000,chunk=16384
const issue=text=>{throw new Error(text)}
const failure=()=>issue('配对码不完整或不属于本次连接，请重新扫描。')
const uuid=/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i
const b64=s=>btoa(s).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
const from64=s=>atob(s.replaceAll('-','+').replaceAll('_','/'))
export function localAddress(host){
 if(typeof host!=='string'||host.length>75)return false
 if(/^[a-z0-9][a-z0-9-]{6,62}\.local$/i.test(host))return true
 if(/^(?:f[cd][0-9a-f]{2}|fe[89ab][0-9a-f]):[0-9a-f:]+$/i.test(host)){
  try{return !!new URL('http://['+host+']/').host}catch{return false}
 }
 const parts=host.split('.')
 if(parts.length!==4||!parts.every(v=>/^(?:0|[1-9]\d{0,2})$/.test(v)&&+v<=255))return false
 const [a,b]=parts.map(Number)
 return a===10||a===172&&b>=16&&b<=31||a===192&&b===168||a===169&&b===254
}
function candidate(line){
 const p=line.split(' ')
 if(p.length<8||p.length>24||!/^a=candidate:[a-z0-9+/]{1,32}$/i.test(p[0])||p[1]!=='1'||p[2].toLowerCase()!=='udp'||!/^\d{1,10}$/.test(p[3])||!localAddress(p[4])||!/^\d{4,5}$/.test(p[5])||+p[5]<1024||+p[5]>65535||p[6]!=='typ'||p[7]!=='host')return ''
 return p.slice(0,8).join(' ')
}
// Transmit only the browser's data-channel parameters, never raw media descriptions.
function parameters(sdp){
 const lines=sdp.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
 const get=label=>lines.find(x=>x.startsWith(label))?.slice(label.length)
 const hosts=[...new Set(lines.filter(s=>s.startsWith('a=candidate:')).map(candidate).filter(Boolean))].slice(0,6)
 if(!hosts.length)issue('浏览器未提供可用的局域网连接。请连接同一 Wi-Fi，或使用加密文件。')
 return [get('a=mid:'),get('a=ice-ufrag:'),get('a=ice-pwd:'),get('a=fingerprint:sha-256 '),get('a=setup:'),hosts]
}
function rebuild(data,type){
 if(!Array.isArray(data)||data.length!==6||!data.slice(0,5).every(x=>typeof x==='string'&&/^[a-zA-Z0-9+/:_-]+$/.test(x)))return failure()
 const [mid,user,pwd,fp,setup,hosts]=data
 if(!/^[a-z0-9_-]{1,16}$/i.test(mid)||!/^[A-Za-z0-9+/]{4,256}$/.test(user)||!/^[A-Za-z0-9+/]{22,256}$/.test(pwd)||!/^(?:[\da-f]{2}:){31}[\da-f]{2}$/i.test(fp))return failure()
 if(type==='offer'?setup!=='actpass':!['active','passive'].includes(setup))return failure()
 if(!Array.isArray(hosts)||!hosts.length||hosts.length>6||hosts.some(x=>typeof x!=='string'||x.length>180||!x||candidate(x)!==x))return failure()
 const sdp=['v=0','o=- 12345678 2 IN IP4 127.0.0.1','s=-','t=0 0','a=group:BUNDLE '+mid,
  'm=application 9 UDP/DTLS/SCTP webrtc-datachannel','c=IN IP4 0.0.0.0',...hosts,'a=end-of-candidates',
  'a=ice-ufrag:'+user,'a=ice-pwd:'+pwd,'a=fingerprint:sha-256 '+fp,'a=setup:'+setup,'a=mid:'+mid,
  'a=sctp-port:5000','a=max-message-size:65536',''].join('\r\n')
 return {type,sdp}
}
export function parseTicket(text,kind,now=Date.now()){
 if(typeof text!=='string'||text.length>3500||!text.startsWith(prefix)||!['offer','answer'].includes(kind))return failure()
 let parts
 try{parts=JSON.parse(from64(text.slice(prefix.length)))}catch{return failure()}
 if(!Array.isArray(parts)||parts.length!==4)return failure()
 const [type,id,expires,data]=parts
 if(typeof id!=='string'||!uuid.test(id)||type!==kind||!Number.isSafeInteger(expires)||expires>now+span+30000)return failure()
 if(expires<=now)issue('配对码已过期。请从发送设备重新发起。')
 return {id,expires,description:rebuild(data,type)}
}
async function ready(pc){
 if(pc.iceGatheringState==='complete')return
 await new Promise(resolve=>{
  const done=()=>{clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',changed);resolve()}
  const changed=()=>{if(pc.iceGatheringState==='complete')done()}
  const timer=setTimeout(done,5400)
  pc.addEventListener('icegatheringstatechange',changed)
 })
}
async function checkDigits(pc){
 const fingerprints=[pc.localDescription,pc.remoteDescription].map(v=>parameters(v.sdp)[3].toUpperCase()).sort()
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(fingerprints.join('|')))
 return String(new DataView(bytes).getUint32(0)%1000000).padStart(6,'0')
}
export const linkAvailable=()=>typeof RTCPeerConnection==='function'&&!!globalThis.crypto?.subtle&&!!globalThis.crypto?.randomUUID
export function deviceLink(outgoing,update){
 if(!linkAvailable())issue('当前设备无法直传，可改用加密备份文件。')
 const pc=new RTCPeerConnection({iceServers:[],iceCandidatePoolSize:0})
 let dc,id=crypto.randomUUID(),expires=Date.now()+span,finished=false,authorized=false,connected=false,buffer=null,count=0,sending=false
 let timer=setTimeout(()=>fail('连接已过期，请重新配对。'),span)
 function stop(){
  if(finished)return
  finished=true;clearTimeout(timer)
  buffer=null
  dc?.close();pc.close()
 }
 function fail(reason='两台设备未能连接。请确认位于同一网络，或改用加密备份文件。'){
  if(finished)return
  stop();update('failed',reason)
 }
 pc.onconnectionstatechange=()=>{if(['failed','closed'].includes(pc.connectionState))fail()}
 async function local(type){
   await pc.setLocalDescription(type==='offer'?await pc.createOffer():await pc.createAnswer())
   await ready(pc)
   if(finished)throw Error('连接已结束。')
   const param=parameters(pc.localDescription.sdp)
   rebuild(param,type)
   return prefix+b64(JSON.stringify([type,id,expires,param]))
 }
 function attach(channel){
  if(dc||channel.label!=='suat-one-backup'){channel.close();fail();return}
  dc=channel;dc.binaryType='arraybuffer'
  dc.onopen=async()=>{
   try{
    const digits=await checkDigits(pc)
    if(finished)return
    connected=true;update('connected',digits)
   }catch{fail()}
  }
  dc.onclose=dc.onerror=()=>fail('连接已中断。请重新配对，或使用加密文件。')
  dc.onmessage=e=>{
   if(finished)return
   if(outgoing){
    if(e.data==='ready'&&!authorized&&!sending){authorized=true;update('ready');return}
    if(e.data==='received'&&sending&&count>0){stop();update('sent');return}
    return fail()
   }
   if(!authorized)return fail()
   if(!buffer){
    if(typeof e.data!=='string'||!/^file:[1-9]\d{0,7}$/.test(e.data))return fail()
    const n=Number(e.data.slice(5))
    if(n>maxDirect||n<48)return fail()
    buffer=new Uint8Array(n)
    update('receiving',n);return
   }
   if(!(e.data instanceof ArrayBuffer)||!e.data.byteLength||e.data.byteLength>chunk||count+e.data.byteLength>buffer.length)return fail()
   buffer.set(new Uint8Array(e.data),count)
   count+=e.data.byteLength
   if(count===buffer.length){
     const result=buffer
     dc.send('received')
     stop();update('received',result)
   }
  }
 }
 if(outgoing)attach(pc.createDataChannel('suat-one-backup',{ordered:true}))
 else pc.ondatachannel=event=>attach(event.channel)
 async function begin(){if(!outgoing||pc.localDescription)failure();return local('offer')}
 async function read(text){
  const ticket=parseTicket(text.trim(),outgoing?'answer':'offer')
  if(pc.remoteDescription||outgoing&&(id!==ticket.id||expires!==ticket.expires))failure()
  if(!outgoing){
   id=ticket.id;expires=ticket.expires
   clearTimeout(timer);timer=setTimeout(()=>fail('配对已超时。'),Math.max(1,expires-Date.now()))
  }
  await pc.setRemoteDescription(ticket.description)
  if(!outgoing)return local('answer')
 }
 function approve(){
  if(!connected||outgoing||authorized||dc?.readyState!=='open')return failure()
  authorized=true;dc.send('ready')
 }
 async function send(bytes){
  if(!outgoing||!authorized||!connected||sending||dc?.readyState!=='open'||!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>maxDirect)issue('直传上限为 32 MB，请检查连接或改用备份文件。')
  sending=true
  try{
   dc.send('file:'+bytes.length)
   for(let i=0;i<bytes.length;i+=chunk){
     while(!finished&&dc.bufferedAmount>512*1024)await new Promise(resolve=>setTimeout(resolve,32))
     if(finished||dc.readyState!=='open')return fail()
     const part=bytes.subarray(i,i+chunk)
     dc.send(part)
     count+=part.length
   }
  }catch{fail()}
 }
 return {begin,read,send,approve,stop}
}

