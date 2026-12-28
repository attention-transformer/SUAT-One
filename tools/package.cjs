'use strict'
// Distribution is based on explicit inputs. Never include testing state, exports, or the user profile.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const {createHash}=require('node:crypto'),{zipSync}=require('fflate'),esbuild=require('esbuild')
const {hubName,apks,expected,sourcePaths,screenshots}=require('./release-files.cjs')
const root=path.resolve(__dirname,'..')
process.chdir(root)
const output=path.join(root,process.argv.includes('--candidate')?'work/candidate':process.argv.includes('--stage')?'work/rehearsal':'交付-2.0')
const windows='深理日常-Windows',mobile='深理日常-手机网页',portable='深理日常-离线版.html',source='深理日常-源码'
const quick=process.argv.includes('--preview')
const read=p=>fs.readFileSync(p)
const txt=p=>read(p).toString('utf8')
const hash=data=>createHash('sha256').update(data).digest('hex')
const put=(name,data)=>{
 const dest=path.resolve(output,name)
 assert(dest.startsWith(output+path.sep))
 fs.mkdirSync(path.dirname(dest),{recursive:true})
 if(dest.endsWith('.exe')&&fs.existsSync(dest)&&hash(read(dest))===hash(data))return
 fs.writeFileSync(dest,data)
}
const fileList=(dir,rx)=>fs.readdirSync(dir,{withFileTypes:true}).filter(f=>f.isFile()&&rx.test(f.name)).map(f=>path.posix.join(dir,f.name)).sort()
function archive(name,files,folder=''){
 const items={}
 for(const [k,v] of Object.entries(files)){
  assert(!/^(?:[\\/]|[A-Za-z]+:)|(?:^|\/)(?:\.{1,2}|work|node_modules|\.git)(?:\/|$)|\.(?:log|exe\.config|eml|enc|mbox|suat)$/i.test(k),'Unexpected file '+k)
  const p=folder?folder+'/'+k:k
  const level=/\.(?:webp|png|woff2)$/.test(p)?0:p.endsWith('.exe')?4:7
  items[p]=[typeof v==='string'?Buffer.from(v):v,{level}]
 }
 const bytes=zipSync(items)
 put(name+'.zip',bytes)
 console.log(name,Object.keys(files).length,'files',Math.round(bytes.length/1024)+' KB')
}
const noticeFiles=new Map()
const collect=(graph,kind)=>{
 for(const p of Object.keys(graph.inputs)){
  const m=p.match(/^(.*?node_modules\/(?:@[^/]+\/)?[^/]+)(?:\/.*)?$/)
  if(!m)continue
  const pkg=m[1],meta=JSON.parse(txt(pkg+'/package.json'))
  const file=fs.readdirSync(pkg).find(n=>/^licen[sc]e(?:\..*)?$/i.test(n))
  if(!file)throw new Error('Include license for '+pkg)
  const key=meta.name+' '+meta.version
  if(!noticeFiles.has(key)||kind==='web')noticeFiles.set(key,{file:pkg+'/'+file,kind})
 }
}
const configs={bundle:true,write:false,metafile:true,charset:'utf8',legalComments:'eof'}
const web=esbuild.buildSync({...configs,entryPoints:['public/app/main.mjs'],format:'iife',target:['chrome108','safari16'],minify:true})
fs.writeFileSync('public/one.js',web.outputFiles[0].contents)
const svr=esbuild.buildSync({...configs,entryPoints:['server/main.cjs'],platform:'node',format:'cjs',target:'node22',external:['playwright-core']})
collect(web.metafile,'web');collect(svr.metafile,'node')
for(const [title,file] of [
 ['Lucide','public/assets/lucide-LICENSE.txt'],['Figtree','public/assets/OFL.txt'],['sax','public/lib/vendor/sax-LICENSE.md'],
 ['Three.js','public/world/THREE-LICENSE.txt'],['Campus data credits','public/world/NOTICES.txt']
])noticeFiles.set(title,{file,kind:'web'})
function notices(node=false){
 return [...noticeFiles.entries()].filter(([,r])=>node||r.kind==='web').map(([label,r])=>'=== '+label+' ===\n\n'+txt(r.file)).join('\n\n')
}
const files=['public/one.js','public/index.html','public/app.webmanifest',...fileList('public',/\.css$/),...fileList('public/lib',/\.js$/),...fileList('public/lib/vendor',/^(sax\.js|sax-LICENSE\.md)$/),...fileList('public/assets',/\.(png|webp|css|svg|txt)$/),...['index.html','app.js','bridge.js','styles.css','THREE-LICENSE.txt','NOTICES.txt'].map(x=>'public/world/'+x)]
const common=Object.fromEntries(files.map(p=>[p.slice('public/'.length),read(p)]))
const browserFiles={...common,'NOTICE.txt':notices(),'mobile-boot.js':read('shipping/mobile-boot.js'),'index.html':txt('public/index.html').replace('<script defer','<script defer src="./mobile-boot.js"></script>\n<script defer')}
function buildMobileAssets(){
 const mobileDir=path.join(root,'mobile','assets','campus')
 const reader=esbuild.buildSync({...configs,entryPoints:['mobile/web/academic-reader.mjs'],format:'iife',globalName:'DailyAcademic',minify:true,target:['chrome108','safari16']})
 fs.mkdirSync(mobileDir,{recursive:true})
 fs.writeFileSync(path.join(mobileDir,'../academic-reader.js'),reader.outputFiles[0].contents)
 const indexes=Object.fromEntries(JSON.parse(txt('public/data/campus.json')).feeds.map(x=>[x.id,x.url]))
 const bundle={...browserFiles,'siat-issuer.cer':new (require('node:crypto').X509Certificate)(require('../server/siat-chain.cjs').issuerPEM).raw,'source-list.json':JSON.stringify(indexes),'bus-stops.json':read('public/data/bus-stops.json'),'mobile-boot.js':"window.SUAT_NATIVE = true;window.SUAT_PWA = true;"}
 for(const [file,data] of Object.entries(bundle)){
   const dest=path.resolve(mobileDir,file)
   assert(dest.startsWith(mobileDir+path.sep))
   fs.mkdirSync(path.dirname(dest),{recursive:true})
   fs.writeFileSync(dest,data)
 }
 console.log('Mobile offline assets',Object.keys(bundle).length)
 return ['mobile/assets/academic-reader.js',...Object.keys(bundle).map(p=>'mobile/assets/campus/'+p)]
}
const assets=buildMobileAssets()
if(process.argv.includes('--assets'))process.exit(0)
const list=Object.keys(browserFiles).filter(p=>!p.endsWith('.txt')&&!p.endsWith('.md')).sort()
const swTemplate=txt('shipping/sw-base.js')
const stamp=hash(swTemplate+list.map(k=>k+':'+hash(browserFiles[k])).join('\n')).slice(0,20)
browserFiles['sw.js']=swTemplate.replace('__SUAT_REV__',JSON.stringify(stamp)).replace('__SUAT_FILES__',JSON.stringify(list))
for(const [p,v] of Object.entries(browserFiles))put(mobile+'/'+p,v)

function inline(doc,dir,bootstrap=''){
 const scripts=[]
 doc=doc.replace(/<link rel="stylesheet" href="\.\/([^"]+)">/g,(_,file)=>{
   const sheet=txt(dir+'/'+file).replace(/@import url\("\.\/([^"]+)"\);/g,(o,s)=>txt(dir+'/'+s))
   return '<style>'+sheet.replace(/<\/style/gi,'<\\/style')+'</style>'
 })
 doc=doc.replace(/<script defer src="\.\/([^"]+)"><\/script>/g,(_,file)=>{
   scripts.push('<script>'+txt(dir+'/'+file).replace(/<\/script/gi,'<\\/script')+'</script>');return ''
 })
 assert(scripts.length>0&&/<\/body>/i.test(doc))
 return doc.replace(/<\/body>/i,()=>bootstrap+scripts.join('\n')+'\n</body>')
}
const dataURI=(file,type)=>'data:'+type+';base64,'+Buffer.from(common[file]).toString('base64')
const world=inline(txt('public/world/index.html'),'public/world')
const images=Object.fromEntries(Object.keys(common).filter(k=>k.endsWith('.webp')).map(k=>[path.basename(k,'.webp'),dataURI(k,'image/webp')]))
const jsonSafe=obj=>JSON.stringify(obj).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029')
const boot='<script>window.SUAT_ASSETS='+jsonSafe(images)+';window.SUAT_WORLD='+jsonSafe(world)+';</script>\n'+
 '<script type="text/plain" id="third-party-notices">'+notices().replace(/<\/script/gi,'<\\/script')+'</script>\n'
const doc=inline(txt('public/index.html').replace(/<link rel="(?:manifest|apple-touch-icon)"[^>]*>/g,'')
 .replace('href="./assets/mark.svg"','href="'+dataURI('assets/mark.svg','image/svg+xml')+'"'),'public',boot)
assert(!/<(?:link|script)[^>]+(?:src|href)="\.\//.test(doc))
put(portable,doc)
console.log('Portable',Math.round(Buffer.byteLength(doc)/1024)+' KB, PWA revision',stamp)
if(process.platform!=='win32')throw Error('Build Windows bundle on Windows x64 with Node.js LTS')
assert(process.arch==='x64'&&Number(process.versions.node.split('.')[0])>=22)
const runtime=path.dirname(process.execPath)
const runtimePart='node_modules/playwright-core'
const pwFiles=fs.readdirSync(runtimePart,{recursive:true,withFileTypes:true}).filter(v=>v.isFile()).map(v=>path.relative(runtimePart,path.join(v.parentPath,v.name)).split(path.sep).join('/')).filter(p=>/^(?:index\.js|browsers\.json|package\.json|LICENSE|NOTICE|ThirdPartyNotices\.txt|lib\/.+)$/.test(p)&&!p.includes('..'))
const windowsFiles={
 ...Object.fromEntries(pwFiles.map(p=>['runtime/playwright-core/'+p,read(runtimePart+'/'+p)])),
 ...Object.fromEntries(Object.entries(common).map(([k,v])=>['public/'+k,v])),
 ...Object.fromEntries(fileList('public/data',/^(?:campus|clubs|papers|map|transit|accounts|mp-headlines|room-list|facilities|bus-stops)\.json$/).map(p=>[p,read(p)])),
 'NOTICE.txt':notices(true),
 'server/main.cjs':svr.outputFiles[0].contents,
 '启动深理日常.cmd':txt('shipping/launch.cmd').replace(/\r?\n/g,'\r\n'),
 'runtime/node.exe':read(process.execPath),
 'runtime/Node-LICENSE.txt':read(path.join(runtime,'LICENSE')),
 'runtime/wecom-cli.exe':read('node_modules/@wecom/cli-win32-x64/bin/wecom-cli.exe'),
 'runtime/WeCom-LICENSE.txt':read('node_modules/@wecom/cli-win32-x64/LICENSE')
}
const usage='docs/使用说明.md'
if(fs.existsSync(usage)){
 const help='\ufeff'+txt(usage).replace(/\r?\n/g,'\r\n')
 windowsFiles['请先阅读.txt']=help
 put('使用说明.txt',help)
}
for(const [p,v] of Object.entries(windowsFiles))put(windows+'/'+p,v)
const hubBundle=esbuild.buildSync({...configs,entryPoints:['server/hub.cjs'],platform:'node',format:'cjs',target:'node22',external:['playwright-core']})
collect(hubBundle.metafile,'node')
const hubFiles={
 ...Object.fromEntries(pwFiles.map(p=>['runtime/playwright-core/'+p,read(runtimePart+'/'+p)])),
 ...Object.fromEntries(Object.entries(browserFiles).map(([k,v])=>['web/'+k,v])),
 'server/hub.cjs':hubBundle.outputFiles[0].contents,
 'NOTICE.txt':notices(true),
 '移动服务部署.md':read('docs/移动服务部署.md')
}
for(const [p,v] of Object.entries(hubFiles))put(hubName+'/'+p,v)
if(!quick){
 assert(fs.existsSync(usage))
 archive(windows,windowsFiles,windows)
 archive(mobile,browserFiles)
 archive(hubName,hubFiles,hubName)
 const devFiles=[...files,...screenshots.map(name=>'docs/'+name),...sourcePaths(),...assets,'public/assets/icons.json',...fileList('public/data',/^(campus|clubs|papers|map|transit|accounts|mp-headlines|room-list|facilities|bus-stops)\.json$/),
 ...fileList('public/app',/\.mjs$/),...fileList('server',/\.(cjs|txt)$/),
 ...fileList('tests',/\.test\.cjs$/),...fileList('shipping',/\.(cmd|js)$/),
 ...fileList('tools',/^(?:build|package|release-files|browser-kit|academic-fixture|test-[a-z-]+|check-feed|check-stops|check-release|check-android|mobile-icons|snapshot|source-report|import-transit|import-directory|review-sources)\.cjs$/),
 ...fileList('docs',/\.(md|txt)$/),'package.json','package-lock.json','.gitignore','README.md','PRODUCT.md','DESIGN.md','三维校园接口交接.md']
 const dev=Object.fromEntries(devFiles.map(k=>[k,read(k)]))
 dev['NOTICE.txt']=notices(true)
 archive(source,dev,'SUAT-One')
 for(const name of ['公开来源核对表.md','移动服务部署.md','验收说明.md','2.0版本对照.md',...screenshots])put(name,read('docs/'+name))
 const android=process.argv.includes('--with-android')
 if(android)for(const [arch,name] of apks)put(name,read('mobile/build/app/outputs/flutter-apk/app-'+arch+'-release.apk'))
 const delivered=expected(android)
 put('SHA256SUMS.txt',delivered.map(k=>hash(read(path.join(output,k)))+'  '+k).join('\r\n')+'\r\n')
}

