'use strict'
const fs=require('node:fs/promises'),path=require('node:path')
const filename='room-history-v1.json'
function location(x){
 const text=s=>typeof s==='string'&&/^[\p{L}\p{N}()（）\- ]{1,36}$/u.test(s)
 if(!x||![x.campus,x.building,x.room].every(text))throw Error('教室名称无法核对')
 return {campus:x.campus,building:x.building,room:x.room}
}
function verify(raw){
 const valid=d=>typeof d==='string'&&/^20\d\d-\d\d-\d\d$/.test(d)&&new Date(d).toISOString().slice(0,10)===d
 if(!valid(raw.imported)||!Number.isInteger(raw.missing)||raw.missing<0||!Array.isArray(raw.slots)||!raw.slots.length||raw.slots.length>100000)throw Error('无效排课')
 const slots=raw.slots.map(s=>{
  const {date,start,end}=s
  if(!valid(date)||![start,end].every(Number.isInteger)||start<1||end>12||end<start)throw Error('无效节次')
  return {...location(s),date,start,end}
 })
 const dates=slots.map(s=>s.date).sort()
 return {info:{imported:raw.imported,first:dates[0],last:dates.at(-1),missing:raw.missing,source:'history'},slots}
}
async function roomArchive(base){
 try{
  const p=path.join(base,filename)
  if((await fs.lstat(p)).size>20*1024*1024)return null
  return verify(JSON.parse(await fs.readFile(p,'utf8')))
 }catch{return null}
}
module.exports={roomArchive,verify,filename}
