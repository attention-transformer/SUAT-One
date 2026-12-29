'use strict'
const test=require('node:test')
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const {worldFiles}=require('../tools/release-files.cjs')

test('构建标识只计入分发的场景文件，跳过个人保留的独立预览',t=>{
 const entry=require.resolve('../server/build-id.cjs')
 const load=()=>{delete require.cache[entry];return require(entry).build}
 const original=load()
 t.after(()=>{delete require.cache[entry]})
 const dir=path.resolve(__dirname,'../public/world')
 const list=fs.readdirSync
 // Simulate unpublished previews without creating or editing any map file.
 t.mock.method(fs,'readdirSync',function(folder,...args){
  const names=list.call(this,folder,...args)
  if(path.resolve(folder)===dir)return names.concat('旧场景预览.html')
  return names
 })
 assert.equal(load(),original)
 const read=fs.readFileSync
 const shipped=path.resolve(__dirname,'..',worldFiles.find(p=>p.endsWith('/index.html')))
 t.mock.method(fs,'readFileSync',function(file,...args){
  const data=read.call(this,file,...args)
  if(typeof file==='string'&&path.resolve(file)===shipped)return Buffer.concat([data,Buffer.from('\n')])
  return data
 })
 assert.notEqual(load(),original)
})
