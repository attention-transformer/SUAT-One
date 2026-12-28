// 本机旧版导出的匿名排课。只解析 JSON 行，不执行传入的文件。
'use strict'
const fs=require('node:fs'),path=require('node:path')
const {verify,filename}=require('../server/room-archive.cjs')
if(!process.argv[2])throw Error('请指定旧版匿名排课文件的路径')
const src=fs.readFileSync(process.argv[2],'utf8'),lines=src.split(/\r?\n/)
const meta=JSON.parse(lines.find(l=>/^\s*metadata: /.test(l)).replace(/^\s*metadata: /,'').replace(/,\s*$/,''))
const slots=lines.filter(l=>/^\s*\{.*"room":.*"date":/.test(l)).map(l=>JSON.parse(l.trim().replace(/,$/,'')))
const snapshot={imported:meta.exportedOn,missing:meta.sources.reduce((n,s)=>n+s.segmentsWithoutRoom,0),slots}
const clean=verify(snapshot),byKey=new Map()
for(const {campus,building,room} of clean.slots){
 const r={campus,building,room}
 byKey.set(JSON.stringify(r),r)
}
const rooms=Array.from(byKey.values())
if(rooms.length!==meta.roomCount||clean.slots.length!==meta.slotCount||clean.info.first!==meta.firstDate||clean.info.last!==meta.lastDate)throw Error('记录与元数据不一致')
if(process.argv.includes('--directory'))fs.writeFileSync('public/data/room-list.json',JSON.stringify({date:clean.info.imported,rooms},null,1)+'\n')
if(process.argv.includes('--local-history')){
 const local=path.join(process.env.LOCALAPPDATA,'SUATOne')
 fs.mkdirSync(local,{recursive:true})
 fs.writeFileSync(path.join(local,filename),JSON.stringify({...snapshot,slots:clean.slots}),{flag:'wx',mode:0o600})
}
console.log(rooms.length,clean.slots.length,clean.info)
