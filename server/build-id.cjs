'use strict'
// Source and release builds share an ID. Use file content, never local paths,
// timestamps, Git metadata, caches, generated bundles or account data.
const {version}=require('../package.json')
function sourceId(){
 const fs=require('node:fs'),path=require('node:path'),digest=require('node:crypto').createHash('sha256')
 const root=path.join(__dirname,'..')
 const mobile=require('../tools/release-files.cjs').sourcePaths(root).filter(p=>
  /^mobile\/(?:lib|web|android\/app|ios\/(?:Runner[/.]|Schedule\/))/.test(p)||/^mobile\/pubspec\.(?:yaml|lock)$/.test(p))
 const entries=['package.json','package-lock.json','tools/build.cjs','tools/package.cjs',
  'public/index.html','public/app.webmanifest',...mobile]
 for(const [folder,pattern] of [
  ['public',/\.css$/],['public/app',/\.mjs$/],['public/lib',/\.js$/],['public/lib/vendor',/^sax\.js$/],
  ['public/data',/\.json$/],['public/assets',/\.(css|json|svg|png|webp)$/],['public/world',/\.(html|css|js)$/],
  ['server',/\.cjs$/],['shipping',/\.(js|cmd)$/],
 ]){
  for(const name of fs.readdirSync(path.join(root,folder)).sort())if(pattern.test(name))entries.push(folder+'/'+name)
 }
 for(const name of entries){
  const bytes=fs.readFileSync(path.join(root,name))
  digest.update(name+'\0'+bytes.length+'\0').update(bytes)
 }
 return digest.digest('hex').slice(0,12)
}
const build=typeof __SUAT_BUILD__==='string'?__SUAT_BUILD__:sourceId()
module.exports={version,build}
