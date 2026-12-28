import {campus,flat} from './data.mjs'
import accounts from '../data/accounts.json' with {type:'json'}
import {offset,today,validDate,validTime} from './domain.mjs'

export const followable=[...accounts.map(a=>({id:a.id,title:a.name,mp:true})),...campus.feeds,{id:'book',title:'万事通简报'}]
const ids=new Set(followable.map(v=>v.id))
export const cleanFollows=list=>Array.isArray(list)?[...new Set(list.filter(k=>ids.has(k)))]:[]
export function followsItem(n,profile){
 const names=[n.source,n.account,...n.also||[]]
 if(profile.followed?.some(k=>names.includes(k)))return true
 const text=flat([n.group,n.title,n.sourceName,n.accountName,n.location].join(' '))
 return profile.interests?.some(k=>flat(k)&&text.includes(flat(k)))||false
}
// A briefing's editorial expiration date is not proof of a submission deadline.
export function newsDate(n){
 if(validDate(n.event))return {day:n.event,time:validTime(n.time)?n.time:'',kind:'活动'}
 if(validDate(n.expires)&&n.account)return {day:n.expires,time:'',kind:'简报相关日期'}
 return null
}
export function soon(rows,day=today(),days=14){
 const list=[],seen=new Set()
 for(const n of rows){
  const cue=newsDate(n)
  if(!cue||seen.has(n.url)||cue.day<day||offset(cue.day,day)>days)continue
  list.push({n,...cue});seen.add(n.url)
 }
 return list.sort((a,b)=>a.day.localeCompare(b.day)||(a.time||'24:00').localeCompare(b.time||'24:00')||a.n.id.localeCompare(b.n.id))
}
export function freshMatches(rows,profile,seen,day=today()){
 const known=new Set(seen)
 return rows.filter(n=>{
  if(known.has(n.id)||!followsItem(n,profile))return false
  const recent=[n.date,n.observed].find(validDate),cue=newsDate(n)
  if(cue&&cue.day<day)return false
  return cue&&offset(cue.day,day)<=14||!!recent&&recent<=day&&offset(day,recent)<7
 })
}
export function prioritized(rows,profile,read,day=today()){
 const matched=freshMatches(rows,profile,[],day)
 const visited=new Set(read)
 const early=matched.filter(n=>!visited.has('news:'+n.id)).slice(0,6)
 return [...new Map([...early,...rows].map(n=>[n.id,n])).values()]
}