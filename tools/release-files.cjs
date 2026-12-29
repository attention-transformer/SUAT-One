'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const hubName='深理日常-移动服务'
// Local scene previews can coexist with the app. Hash and distribute only this list.
const worldFiles=['index.html','app.js','bridge.js','styles.css','THREE-LICENSE.txt','NOTICES.txt'].map(x=>'public/world/'+x)
const apks=[
 ['arm64-v8a','深理日常-安卓-64位.apk'],
 ['armeabi-v7a','深理日常-安卓-32位.apk'],
 ['x86_64','深理日常-安卓-x86_64.apk']
]
const screenshots=[
 "实测截图/01-公开消息.png",
 "实测截图/02-正式站牌.png",
 "实测截图/03-教务登录.png",
 "实测截图/04-教室查询.png",
 "实测截图/05-连续自习.png",
 "实测截图/06-体育预约.png",
 "实测截图/07-食堂时间.png",
 "实测截图/08-桌面组件.png",
 "实测截图/09-来源检索.png",
 "实测截图/10-连接与同步.png",
 "实测截图/11-今日课表.png",
 "实测截图/12-表单保护.png",
 "实测截图/13-深色课表.png",
 "实测截图/14-书院空间.png",
 "实测截图/15-草稿确认.png"
]
const expected=android=>['深理日常-Windows.zip','深理日常-手机网页.zip','深理日常-离线版.html','深理日常-源码.zip',hubName+'.zip',
 ...(android?apks.map(([,name])=>name):[]),'使用说明.txt','公开来源核对表.md','验收说明.md','移动服务部署.md','2.0版本对照.md','Beta4优化记录.md',...screenshots]
// Explicit paths, including Gradle wrapper binaries, but never local SDK,
// IDE, signing, simulator, environment files or developer-generated Xcode files.
function sourcePaths(root=process.cwd()){
 const files=['.gitignore','analysis_options.yaml','pubspec.lock','pubspec.yaml','README.md',
  'android/.gitignore','android/build.gradle.kts','android/app/build.gradle.kts','android/settings.gradle.kts',
  'android/gradle.properties','android/gradlew','android/gradlew.bat','android/gradle/wrapper/gradle-wrapper.properties','android/gradle/wrapper/gradle-wrapper.jar',
  'ios/.gitignore','ios/Flutter/AppFrameworkInfo.plist','ios/Flutter/Debug.xcconfig','ios/Flutter/Release.xcconfig']
 const rules=[
  ['lib',/^[\w/-]+\.dart$/],['web',/^[\w/-]+\.mjs$/],['test',/^[\w/-]+\.dart$/],
  ['android/app/src',/^(?:(?:main|debug|profile)\/AndroidManifest\.xml|main\/(?:res\/[\w/.-]+\.(?:xml|png)|kotlin\/dev\/suatone\/daily\/[\w-]+\.kt))$/],
  ['ios/Runner',/^(?:AppDelegate\.swift|SceneDelegate\.swift|Info\.plist|PrivacyInfo\.xcprivacy|Runner-Bridging-Header\.h|Runner\.entitlements|Assets\.xcassets\/[\w@./-]+\.(?:json|png)|Base\.lproj\/[\w-]+\.storyboard)$/],
  ['ios/RunnerTests',/^RunnerTests\.swift$/],['ios/Schedule',/^(?:Widget\.swift|Info\.plist|Schedule\.entitlements|PrivacyInfo\.xcprivacy)$/],
  ...['ios/Runner.xcodeproj','ios/Runner.xcworkspace'].map(p=>[p,/^(?:project\.pbxproj|(?:project\.xcworkspace\/)?(?:contents\.xcworkspacedata|xcshareddata\/(?:IDEWorkspaceChecks\.plist|WorkspaceSettings\.xcsettings|xcschemes\/Runner\.xcscheme)))$/])
 ]
 for(const [dir,re] of rules){
  const full=path.resolve(root,'mobile',dir)
  for(const e of fs.readdirSync(full,{recursive:true,withFileTypes:true})){
   if(!e.isFile())continue
   const rel=path.relative(full,path.join(e.parentPath,e.name)).split(path.sep).join('/')
   if(re.test(rel))files.push(dir+'/'+rel)
  }
 }
 for(const file of files)assert(!file.includes('..')&&fs.lstatSync(path.resolve(root,'mobile',file)).isFile(),file)
 return files.map(p=>'mobile/'+p).sort()
}
module.exports={apks,expected,hubName,sourcePaths,screenshots,worldFiles}

