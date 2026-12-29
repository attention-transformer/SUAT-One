'use strict'
// For maintainers. Parse source as syntax only, without starting the app,
// the school browser, the mail service or any registered action.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {parse}=require('acorn')
const root=path.join(__dirname,'..')
process.chdir(root)
const rows=[],seen=new Set(),unused=[]
const names=['点击与命令','表单提交','输入','选项变化']
const special=new Set(['map.mjs','routes.mjs'])
const dir='public/app'
const files=fs.readdirSync(dir).filter(n=>n.endsWith('.mjs')).sort()
for(const file of files){
 const tree=parse(fs.readFileSync(path.join(dir,file),'utf8'),{sourceType:'module',ecmaVersion:'latest',locations:true})
 const imported=[],used=new Set(),locals=new Map()
 for(const item of tree.body){
  const decl=item.declaration||item
  if(decl.type==='VariableDeclaration')for(const {id,init} of decl.declarations)locals.set(id.name,init)
 }
 function entries(prop){
  if(prop.type!=='SpreadElement')return [prop]
  const node=locals.get(prop.argument.name)
  if(node?.type==='ObjectExpression')return node.properties
  // e.g. timelineActions maps the keys of the local taskActions table.
  const map=node?.arguments?.[0],source=map?.callee?.object
  if(node?.callee?.property?.name==='fromEntries'&&map?.callee?.property?.name==='map'&&source?.callee?.property?.name==='entries'){
   const obj=locals.get(source.arguments[0].name)
   if(obj?.type==='ObjectExpression')return obj.properties
  }
  throw Error('Cannot list spread registry in '+file)
 }
 function visit(node,parent,k){
  if(!node?.type)return
  if(node.type==='ImportDeclaration'){
   for(const item of node.specifiers)imported.push(item.local.name)
   return
  }
  if(node.type==='Identifier'&&!(k==='property'&&!parent.computed)&&!(k==='key'&&!parent.computed&&!parent.shorthand))used.add(node.name)
  if(node.type==='CallExpression'&&node.callee.name==='register'){
   node.arguments.forEach((obj,i)=>{
    assert.equal(obj.type,'ObjectExpression','Use a literal registry in '+file)
    for(const prop of obj.properties.flatMap(entries)){
     const name=prop.key?.name||prop.key?.value
     assert(name&&!prop.computed&&names[i],'Add an explicit registry key in '+file)
     const key=i+'/'+name
     assert(!seen.has(key),'Duplicate handler '+key)
     seen.add(key)
     rows.push({name,i,file,line:prop.loc.start.line})
    }
   })
  }
  for(const [key,v] of Object.entries(node)){
   if(Array.isArray(v))for(const child of v)visit(child,node,key)
   else if(v?.type)visit(v,node,key)
  }
 }
 visit(tree)
 if(!special.has(file))for(const name of imported)if(!used.has(name))unused.push(file+' '+name)
}
assert.deepEqual(unused,[],'Remove unused imports but retain side effects. Map sources are maintained separately.')
const sort=(a,b)=>a.name===b.name?0:a.name<b.name?-1:1
const counts=names.map((label,i)=>[label,rows.filter(r=>r.i===i).sort(sort)])
const md=['# 交互入口索引','','用浏览器查找动作名，或在项目中搜索表单名。下表按界面注册表生成，链接指向注册行。跨模块的数据流、存储和服务见[维护手册](维护手册.md)。',
 '','运行 `npm run index` 更新此文件。运行 `npm run check:project` 可发现遗漏、重复注册和未使用的静态导入。静态检查只判断标识符是否出现，不能代替运行测试。',
 '',files.length+' 个网页模块，'+counts.map(([n,items])=>items.length+' 个'+n).join('，')+'。原生按钮和直接绑定的事件不计入。','']
for(const [title,items] of counts){
 md.push('## '+title,'','| 名称 | 注册位置 |','| --- | --- |')
 for(const {name,file,line} of items)md.push('| `'+name+'` | ['+file+' · L'+line+'](../public/app/'+file+'#L'+line+') |')
 md.push('')
}
const dest='docs/交互索引.md',output=md.join('\n')
if(process.argv.includes('--check')){
 const pkg=require('../package.json'),lock=require('../package-lock.json')
 assert.equal(lock.version,pkg.version)
 assert.equal(lock.packages[''].version,pkg.version)
 const manifest=fs.readFileSync('mobile/pubspec.yaml','utf8')
 const mobile=manifest.match(/^version:\s*([^+\s]+)\+(\d+)\s*$/m)
 assert.equal(mobile?.[1],pkg.version,'Flutter package version differs')
 const ios=fs.readFileSync('mobile/ios/Runner.xcodeproj/project.pbxproj','utf8')
 const widget=ios.split('buildSettings = {').filter(v=>v.split('};')[0].includes('Schedule/Info.plist'))
 assert.equal(widget.length,3,'Check the three iOS widget build configurations')
 for(const target of widget)assert.equal(target.match(/CURRENT_PROJECT_VERSION = (\d+);/)?.[1],mobile[2],'Widget build differs')
 const live=fs.existsSync(dest)&&fs.readFileSync(dest,'utf8')===output
 assert(live,'Update the handler list with npm run index')
 const stamp=require('./build.cjs').marker
 assert(fs.readFileSync('public/one.js','utf8').startsWith(stamp),'Run npm run build')
 assert(fs.readFileSync('mobile/assets/campus/one.js').equals(fs.readFileSync('public/one.js')),'Mobile bundle differs')
 const campus=JSON.parse(fs.readFileSync('public/data/campus.json','utf8'))
 console.log(stamp,'data:',campus.reviewed||campus.checked)
}else fs.writeFileSync(dest,output)
console.log(md[6])
