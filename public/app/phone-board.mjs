// The native reader opens a separate public rider webpage. Only a small
// visible-text snapshot is returned and validated here, exactly as on Windows.
import {parseBoard,terminalSelected} from './official-board.mjs'
import {busLines} from './data.mjs'
let pending=null,seq=0,until=0
export const phoneBoard=()=>!!(window.SUAT_NATIVE&&window.DailyChannel)
export function phoneArrival(input){
 if(!phoneBoard())return Promise.resolve({error:'offline'})
 if(Date.now()<until)return Promise.resolve({error:'limited',retry:until})
 if(pending)return Promise.resolve({error:'busy',retry:Date.now()+2700})
 return new Promise(resolve=>{
   const serial=++seq
   const timer=setTimeout(()=>{if(pending?.serial===serial){pending=null;resolve({error:'connection'})}},21500)
   pending={serial,timer,resolve,input,at:Date.now()}
   window.DailyChannel.postMessage(JSON.stringify({type:'board',serial,...input}))
 })
}
export function receiveBoard(cmd){
 if(!pending||pending.serial!==cmd.serial)return
 const {timer,resolve,input,at}=pending
 pending=null;clearTimeout(timer)
 const line=busLines.find(l=>l.id===input.line),i=input.index
 if(cmd.error==='busy')return resolve({error:'busy',retry:Date.now()+1900})
 if(cmd.error==='limited'){until=Date.now()+300000;return resolve({error:'limited',retry:until})}
 if(!line||cmd.error||Date.now()-at>21000)return resolve({error:['terminal','changed','empty','busy','connection'].includes(cmd.error)?cmd.error:'connection'})
 const doc=cmd.doc
 if(!doc||doc.source!==input.source)return resolve({error:'changed'})
 if(terminalSelected(doc,line,i))return resolve({error:'terminal'})
 const board=parseBoard(doc,line,i,Date.now())
 resolve(board?{board}:{error:'empty'})
}
