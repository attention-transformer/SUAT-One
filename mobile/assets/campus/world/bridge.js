// The campus model and this bridge are both served from the parent application.
;(()=>{
 if(window.parent===window)return
 const allowed=location.protocol==='file:'||location.protocol==='about:'&&location.origin==='null'?'null':location.origin
 const send=(type,id='')=>parent.postMessage({channel:'suat-world',type,id},allowed==='null'?'*':allowed)
 const byId=id=>document.getElementById(id)
 const open=byId('map-open'),list=byId('map-results'),map=byId('campus-map')
 let ready=false,queued='',attempts=0,latest=''
 const jump=id=>{
   if(!ready){queued=id;return}
   if(!id||typeof id!=='string'||id.length>100)return
   try{
    if(map.open)map.close()
    open.click()
    const btn=Array.from(list.querySelectorAll('button[data-stop]')).find(b=>b.dataset.stop===id)
    if(btn){btn.click();byId('viewport')?.focus({preventScroll:true});return}
    if(map.open)map.close()
   }catch{}
   send('miss',id)
 }
 window.addEventListener('message',e=>{
   if(e.source!==parent||e.origin!==allowed||e.data?.channel!=='suat-atlas'||e.data.type!=='jump')return
   jump(e.data.id)
 })
 document.addEventListener('click',e=>{
   const item=e.target?.closest('[data-stop],[data-view],[data-pin]')
   if(!item)return
   const key=item.dataset.stop||item.dataset.pin
   if(key){latest=key;send('spot',key)}
   else if(item.dataset.view)send('view',item.dataset.view)
 },true)
 const probe=setInterval(()=>{
   if(open?.onclick&&list&&map){
     ready=true;clearInterval(probe);send('ready',latest)
     if(queued){jump(queued);queued=''}
   }else if(++attempts>600){clearInterval(probe);send('fail')}
 },100)
})()

