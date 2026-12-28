// Build replaces the list and revision. Only immutable public assets, never POST, API, or query results.
const root=new URL(self.registration.scope)
const prefix='suat-one-public:'+root.pathname+':'
const revision=__SUAT_REV__
const name=prefix+revision
const sources=new Set(__SUAT_FILES__.map(p=>new URL(p,root).href))
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
   const cache=await caches.open(name)
   try{await cache.addAll([...sources].map(url=>new Request(url,{cache:'reload',credentials:'omit',redirect:'error'})))}
   catch(e){await caches.delete(name);throw e}
 })())
})
self.addEventListener('notificationclick',event=>{
 if(event.notification.tag!=='suat-one-reminder')return
 event.notification.close()
 event.waitUntil((async()=>{
  const windows=await self.clients.matchAll({type:'window'})
  const here=windows.find(w=>w.url.startsWith(root.href))
  if(here){
   await here.focus()
   here.postMessage({type:'suat-open-agenda'})
  }else await self.clients.openWindow(new URL('#study/agenda',root).href)
 })())
})
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
   for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==name)await caches.delete(key)
   await self.clients.claim()
 })())
})
self.addEventListener('fetch',event=>{
 const req=event.request
 if(req.method!=='GET'||req.headers.has('range'))return
 const url=new URL(req.url)
 if(url.origin!==root.origin||url.search)return
 url.hash=''
 const key=url.href===root.href?new URL('index.html',root).href:url.href
 if(!sources.has(key))return
 event.respondWith((async()=>{
  const cache=await caches.open(name)
  return await cache.match(key)||fetch(req)
 })())
})
