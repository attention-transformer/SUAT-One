import {validDate,validTime,today,id,offset} from './domain.mjs'
export const postTypes=['学习搭子','约球','拼车','社团招新','失物招领','闲置转让','求助','活动组队','意见反馈']
const keys=['type','title','text','location','date','time','expires','contact']
const chars=(v,max,required=false)=>{
 if(typeof v!=='string'||v.length>max||/[\x00-\x08\x0b-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(v.replace(/\r?\n/g,'')))throw new Error('内容过长或包含无法识别的字符。')
 const value=v.trim()
 if(required&&!value)throw new Error('请填写标题、内容和有效期。')
 return value
}
export function cleanPost(v){
 if(!v||!postTypes.includes(v.type))throw new Error('请选择一种互助类型。')
 if(!validDate(v.expires)||(v.date&&!validDate(v.date))||(v.time&&(!v.date||!validTime(v.time))))throw new Error('请检查有效期。填写时间时请同时填写日期。')
 if(v.date&&v.expires>v.date)throw new Error('有效期应在活动当天或之前。')
 const post={type:v.type,title:chars(v.title,45,true),text:chars(v.text,260,true),location:chars(v.location||'',60),date:v.date||'',time:v.time||'',expires:v.expires,contact:chars(v.contact||'',50)}
 return post
}
export function asCode(v){
 const p=cleanPost(v)
 const bytes=new TextEncoder().encode(JSON.stringify(keys.map(k=>p[k])))
 return 'SUAT1.'+btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
}
export function fromCode(value){
 const code=value.trim()
 if(!/^SUAT1\.[A-Za-z0-9_-]{10,2200}$/.test(code))throw new Error('无法识别。请复制以 SUAT1. 开头的完整分享码。')
 try{
  const a=atob(code.slice(6).replaceAll('-','+').replaceAll('_','/'))
  const items=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(a,s=>s.charCodeAt(0))))
  if(!Array.isArray(items)||items.length!==keys.length||items.some(t=>typeof t!=='string'))throw Error()
  return cleanPost(Object.fromEntries(keys.map((key,i)=>[key,items[i]])))
 }catch{throw new Error('分享码已损坏，或包含不支持的字段。')}
}
export function newPost(v,isOwn=true){
 const post=cleanPost(v)
 if(post.expires<today())throw new Error('这条互助信息已经过期。')
 if(offset(post.expires)>366)throw new Error('有效期最长为一年。')
 return {...post,own:isOwn,done:false,hidden:false,id:id(),at:Date.now()}
}
export const postStatus=p=>p.hidden?'已隐藏':p.done?'已结束':p.expires<today()?'已过期':'进行中'
export const asText=p=>[p.type+' · '+p.title,p.text,[p.date,p.time,p.location].filter(Boolean).join(' '),p.contact?'联系 '+p.contact:'','有效至 '+p.expires].filter(Boolean).join('\n')

