import {validDate,weekStart,plus} from './domain.mjs'
import accounts from '../data/accounts.json' with {type:'json'}
const byBusiness=new Map(accounts.map(a=>[btoa(a.bookId.replace(/^MP_WXS_/,'')),a]))
export const isOriginal=n=>/^https:\/\/mp\.weixin\.qq\.com\/s(?:\/[\w-]{6,120}(?:[?#]|$)|\?)/.test(n?.url||'')
export function publicKey(url){
 if(!isOriginal({url}))return url
 try{
  const u=new URL(url)
  if(u.pathname.startsWith('/s/'))return u.origin+u.pathname
  const keys=['__biz','mid','idx','sn']
  if(keys.every(k=>u.searchParams.get(k)))return u.origin+'/s?'+new URLSearchParams(keys.map(k=>[k,u.searchParams.get(k)]))
 }catch{}
 return url
}
// Campus columns also link other publishers. Attribute a post only when its public
// business identifier matches a configured account. The column name is not proof.
export function accountArticles(web,direct){
 const result=new Map(direct.map(a=>[publicKey(a.url),a]))
 for(const raw of web){
   if(!isOriginal(raw)||result.has(publicKey(raw.url)))continue
   const acct=byBusiness.get(new URL(raw.url).searchParams.get('__biz'))
   if(!acct)continue
   result.set(publicKey(raw.url),{...raw,channel:'column',account:acct.id,accountName:acct.name,originLabel:raw.sourceName})
 }
 return [...result.values()].sort((a,b)=>(b.date||b.observed||'').localeCompare(a.date||a.observed||''))
}
export const readingSource=n=>n.channel==='reader'?'微信读书直连':n.channel==='column'?'学校栏目收录':'万事通简报'
/** Group by the original publication day. Keep undated posts visible under their first known inclusion, never invent a publish date. */
export const articleDay=item=>item?.account?(validDate(item.date)?item.date:validDate(item.observed)?item.observed:''):''
export function issues(rows,weekly=false){
 const byDate=new Map(),urls=new Set()
 for(const row of rows){
   const day=articleDay(row)
   if(!day||!row.url||urls.has(publicKey(row.url)))continue
   urls.add(publicKey(row.url))
   const start=weekly?weekStart(day):day
   if(!byDate.has(start))byDate.set(start,{start,end:weekly?plus(start,6):day,weekly,items:[],accounts:new Set(),undated:0})
   const issue=byDate.get(start)
   issue.items.push(row)
   issue.accounts.add(row.account)
   if(!validDate(row.date))issue.undated++
 }
 return [...byDate.values()].sort((a,b)=>b.start.localeCompare(a.start))
}

