'use strict'
const fs=require('node:fs'),esbuild=require('esbuild')
const {version,build}=require('../server/build-id.cjs')
const configs={bundle:true,write:false,metafile:true,charset:'utf8',legalComments:'eof',
 define:{__SUAT_BUILD__:JSON.stringify(build),__SUAT_VERSION__:JSON.stringify(version)}}
const marker='/* SUAT One '+version+' / '+build+' */'
function buildWeb(){
 const web=esbuild.buildSync({...configs,entryPoints:['public/app/main.mjs'],format:'iife',target:['chrome108','safari16'],minify:true,banner:{js:marker}})
 fs.writeFileSync('public/one.js',web.outputFiles[0].contents)
 console.log(marker)
 return web
}
function ensureWeb(){
 if(fs.existsSync('public/one.js')){
  const fd=fs.openSync('public/one.js','r')
  const prefix=Buffer.alloc(marker.length)
  try{fs.readSync(fd,prefix,0,prefix.length,0)}finally{fs.closeSync(fd)}
  if(prefix.toString()===marker)return
 }
 buildWeb()
}
if(require.main===module)buildWeb()
module.exports={buildWeb,ensureWeb,configs,marker}
