import {db,checkpoint,commit} from './state.mjs'
import {ask,topModal,render,undoNotice,toast} from './ui.mjs'

// Remember only the removed entries and their positions until the notice goes away.
// A second tab may write while the question or undo button is on screen.
export async function removeRecord(group,key,title,message,{identify=v=>v.id,linked,after,repaint=true}={}){
 const guard=checkpoint(),sheet=topModal()
 const removed=[]
 const collect=(field,find)=>{
  const index=db[field].findIndex(find)
  if(index<0)return
  removed.push({field,index,value:db[field][index]})
 }
 collect(group,v=>identify(v)===key)
 if(!removed.length)return toast('记录已变化，请重新打开。')
 if(linked)collect('favs',v=>v===linked)
 if(!await ask(title,message,'删除',true))return
 const changes={}
 for(const {field,index} of removed)changes[field]=db[field].filter((_,i)=>i!==index)
 await commit(changes,guard)
 const next=checkpoint()
 if(sheet===topModal())sheet?.close()
 if(repaint)render()
 after?.(false)
 undoNotice('已删除',async()=>{
  const restore={}
  for(const {field,index,value} of removed){
   const list=db[field].slice()
   list.splice(index,0,value)
   restore[field]=list
  }
  await commit(restore,next)
  if(repaint)render()
  after?.(true)
 })
}
