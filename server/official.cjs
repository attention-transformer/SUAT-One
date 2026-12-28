'use strict'
// Windows-only, separate browser profiles. The app never reads credentials, cookies,
// storageState or authentication headers. Login, verification and logout are performed on the official site.
const path=require('node:path'),fs=require('node:fs')
const academicPages={courses:'https://jw.suat-sz.edu.cn/student/for-std/course-table',exams:'https://jw.suat-sz.edu.cn/student/for-std/exam-arrange',grades:'https://jw.suat-sz.edu.cn/student/for-std/grade/sheet'}
const homes={education:'https://jw.suat-sz.edu.cn/student/for-std/course-table',reader:'https://weread.qq.com/'}
const browserFiles=()=>[
 ...[process.env.SUAT_BROWSER,...(process.platform==='linux'?['/usr/bin/chromium','/usr/bin/google-chrome','/usr/bin/chromium-browser']:[])].filter(f=>f&&path.isAbsolute(f)).map(f=>[path.dirname(f),path.basename(f)]),
 [process.env.PROGRAMFILES,'Google/Chrome/Application/chrome.exe'],
 [process.env['PROGRAMFILES(X86)'],'Microsoft/Edge/Application/msedge.exe'],
 [process.env.PROGRAMFILES,'Microsoft/Edge/Application/msedge.exe'],
 [process.env.LOCALAPPDATA,'Google/Chrome/Application/chrome.exe']
].filter(([base])=>base).map(([base,app])=>path.join(base,app))
function engine(){
 const dll=path.resolve(__dirname,'../runtime/playwright-core')
 return fs.existsSync(path.join(dll,'index.js'))?require(dll).chromium:require('playwright-core').chromium
}
const official=(link,domain)=>{
 try{const u=new URL(link);return u.protocol==='https:'&&u.hostname===domain&&!u.username&&!u.password&&!u.port}catch{return false}
}
function officialWindow({name,base,home=homes[name],onClose=()=>{},onPage=()=>{},driver}){
 if(!homes[name])throw Error('未知服务')
 let context,opening,interactive=false
 const dir=path.join(base,'sign-in-'+name)
 const start=async visible=>{
  const program=browserFiles().find(f=>fs.existsSync(f))
  if(!program&&!driver)throw Error('本机需要 Chrome 或 Edge。')
  const c=await (driver||engine()).launchPersistentContext(dir,{
    executablePath:program,headless:!visible,locale:'zh-CN',timezoneId:'Asia/Shanghai',viewport:null,
    acceptDownloads:false,permissions:[],chromiumSandbox:true,
    args:['--disable-background-networking','--disable-sync','--no-default-browser-check','--no-first-run']
  })
  context=c;interactive=visible
  c.setDefaultTimeout(9000)
  c.on('close',()=>{if(context===c){context=null;interactive=false;onClose()}})
  const observe=p=>{if(!p.isClosed())onPage(p)}
  c.on('page',observe)
  c.pages().forEach(observe)
  const p=c.pages()[0]||await c.newPage()
  await p.goto(home,{waitUntil:'commit',timeout:17000}).catch(()=>{})
  return p
 }
 const close=async()=>{
  if(opening)await opening.catch(()=>{})
  const c=context
  if(c)await c.close().catch(()=>{})
  if(c===context){context=null;interactive=false}
 }
 async function open(visible=true){
   if(opening){await opening.catch(()=>{})}
   if(context&&visible&&!interactive)await close()
   if(context){
     const list=context.pages().filter(p=>!p.isClosed())
     const page=list.at(-1)
     if(page){if(visible)await page.bringToFront();return page}
     await close()
   }
   opening=start(visible)
   try{return await opening}finally{opening=null}
 }
 async function openAcademic(mode){
  if(name!=='education'||!context||!interactive||!Object.hasOwn(academicPages,mode))return null
  const p=await context.newPage()
  await p.goto(academicPages[mode],{waitUntil:'domcontentloaded',timeout:17000})
  return p
 }
 return {open,close,openAcademic,visible:()=>!!context&&interactive,active:()=>!!context,pages:()=>context?.pages().filter(p=>!p.isClosed())||[]}
}
module.exports={officialWindow,official,browserFiles,engine,homes,academicPages}

