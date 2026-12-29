'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {createHash}=require('node:crypto'),{execFileSync}=require('node:child_process')
const {unzipSync}=require('fflate')
const {apks}=require('./release-files.cjs')
const root=path.resolve(__dirname,'..')
const build=process.argv.includes('--build')
const disk=path.resolve(root,process.argv.includes('--candidate')?'work/candidate':'交付-2.0')
const sdk=process.env.ANDROID_SDK_ROOT||process.env.ANDROID_HOME
assert(sdk,'Set ANDROID_HOME to the local Android SDK')
const versions=fs.readdirSync(path.join(sdk,'build-tools')).filter(n=>/^\d+\.\d+\.\d+$/.test(n)).sort((a,b)=>b.localeCompare(a,'en',{numeric:true}))
const tools=path.join(sdk,'build-tools',versions[0])
const aapt=path.join(tools,process.platform==='win32'?'aapt2.exe':'aapt2')
const digest=b=>createHash('sha256').update(b).digest('hex')
const run=(cmd,args)=>execFileSync(cmd,args,{encoding:'utf8',windowsHide:true,timeout:45000,maxBuffer:4096*1024})
const expectedId='dev.suatone.daily'
const assets='assets/flutter_assets/assets/'
// Public certificate fingerprint of the three Beta 3 APKs. A different
// developer key is fine for local builds, but cannot update existing installs.
const previousCertificate='91ee70bf802262dffb19a751b3dae0932ec301f5288aef83ffa2088b6d5b20a5'
const upgrade=process.argv.includes('--upgrade')||process.env.SUAT_CHECK_UPGRADE==='1'
let signer
for(const [arch,name] of apks){
 const built=path.join(root,'mobile/build/app/outputs/flutter-apk','app-'+arch+'-release.apk')
 const file=build?built:path.join(disk,name)
 const data=fs.readFileSync(file)
 if(!build)assert.equal(digest(data),digest(fs.readFileSync(built)))
 const verification=run('java',['-jar',path.join(tools,'lib/apksigner.jar'),'verify','--verbose','--print-certs',file])
 const signature=verification.match(/certificate SHA-256 digest:\s*([0-9a-f]{64})/i)?.[1]
 assert(signature&&/Verified using v[23].*:\s*true/i.test(verification),'Missing verified Android signature')
 signer??=signature
 assert.equal(signature,signer)
 if(upgrade)assert.equal(signature,previousCertificate,'Different signing certificate: these files cannot upgrade Beta 3')
 const info=run(aapt,['dump','badging',file])
 const pkg=info.split('\n')[0]
 assert(pkg.includes("name='"+expectedId+"'"),pkg)
 const version=require('../package.json').version
 assert(pkg.includes("versionName='"+version+"'"),'APK has a different version from the source')
 const minimum=info.match(/(?:^|\n)(?:minSdkVersion|sdkVersion):'(\d+)'/)?.[1]
 const target=info.match(/targetSdkVersion:'(\d+)'/)?.[1]
 assert.equal(minimum,'24')
 assert.equal(target,'36')
 assert(!/application-debuggable/.test(info))
 const permissions=[...info.matchAll(/uses-permission(?:-sdk-\d+)?: name='([^']+)'/g)].map(m=>m[1])
 for(const key of ['INTERNET','SCHEDULE_EXACT_ALARM','POST_NOTIFICATIONS','RECEIVE_BOOT_COMPLETED'])assert(permissions.includes('android.permission.'+key),key)
 for(const p of permissions)assert(!/\b(?:ACCESS_(?:COARSE|FINE|BACKGROUND)_LOCATION|READ_CONTACTS|READ_SMS|READ_CALENDAR|WRITE_CALENDAR|CAMERA|RECORD_AUDIO|MANAGE_EXTERNAL_STORAGE|READ_EXTERNAL_STORAGE|WRITE_EXTERNAL_STORAGE|QUERY_ALL_PACKAGES)$/.test(p),p)
 const raw=run(aapt,['dump','xmltree','--file','AndroidManifest.xml',file])
 for(const component of ['MainActivity','Schedule','android.intent.action.BOOT_COMPLETED','android.appwidget.action.APPWIDGET_UPDATE'])assert(raw.includes(component),component)
 const keys=[]
 const selected=unzipSync(data,{filter:({name})=>{
  keys.push(name)
  return name.startsWith(assets)
 }})
 assert(keys.includes('lib/'+arch+'/libapp.so')&&keys.includes('lib/'+arch+'/libflutter.so'))
 assert(keys.every(k=>!k.startsWith('lib/')||k.startsWith('lib/'+arch+'/')))
 assert(!keys.some(k=>/(?:^|\/)(?:\.git|\.env|work|\.dart_tool|node_modules|Cookies|local\.properties|key\.properties|headlines\.json)(?:$|\/)|\.(?:p12|keystore|jks|sqlite|eml|enc|log|pem|pfx|mobileprovision)$/i.test(k)))
 const required=['academic-reader.js','campus/one.js','campus/bus-stops.json','campus/source-list.json','campus/siat-issuer.cer','campus/mobile-boot.js','campus/index.html','campus/NOTICE.txt']
 for(const name of required)assert(selected[assets+name],name)
 assert.equal(Object.keys(selected).length,54,'Every native asset is required')
 for(const [k,v] of Object.entries(selected)){
  const relative=k.slice(assets.length)
  assert(!relative.includes('..'))
  assert.equal(digest(v),digest(fs.readFileSync(path.join(root,'mobile/assets',relative))),k)
 }
 assert(Buffer.from(selected[assets+'campus/mobile-boot.js']).toString().includes('SUAT_NATIVE'))
 console.log(arch,(data.length/1048576).toFixed(1)+' MiB',Object.keys(selected).length+' verified local assets',pkg.split(' platform')[0],{minimum,target})
 console.log(permissions.join(' '))
}
console.log('PASS verified APKs with one signer',signer)

