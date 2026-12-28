'use strict'
// Only this isolated desktop worker needs to contact the user's chosen server.
self.onmessage=async({data})=>{
 try{
  const {url,method,headers,body}=data
  const target=new URL(url)
  const loopback=['localhost','127.0.0.1','[::1]'].includes(target.hostname)
  if(target.username||target.password||target.hash||target.search||
     !(target.protocol==='https:'||target.protocol==='http:'&&loopback)||
     !(method==='GET'&&/^\/v2\/(status|campus)$/.test(target.pathname)||
       method==='POST'&&/^\/v2\/(bus|create|read|write|remove)$/.test(target.pathname))||
     !Object.keys(headers).every(s=>['Content-Type','Authorization','If-None-Match'].includes(s)))throw Error()
  const r=await fetch(target.href,{method,headers,body,credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(32000)})
  const tag=r.headers.get('ETag'),reader=r.body?.getReader()
  const chunks=[]
  const max=target.pathname==='/v2/campus'||target.pathname==='/v2/read'?12000000:32000
  let length=0
  if(reader){
   while(true){
    const {value,done}=await reader.read()
    if(done)break
    length+=value.length
    if(length>max){await reader.cancel();throw Error()}
    chunks.push(value)
   }
  }
  const bytes=new Uint8Array(length)
  let pos=0
  for(const chunk of chunks){bytes.set(chunk,pos);pos+=chunk.length}
  self.postMessage({status:r.status,tag,bytes},[bytes.buffer])
 }catch{self.postMessage({failed:true})}
}
