'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const root=path.resolve(__dirname,'..')
process.chdir(root)
const snapshot=JSON.parse(fs.readFileSync('work/test-public/headlines.json','utf8'))
const {bookBase}=require('../server/feeds.cjs')
const plain=x=>String(x||'').replace(/[|\n\r\[\]]/g,' ').trim()
const link=(s,url)=>{
 const u=new URL(url);assert(['https:','http:'].includes(u.protocol))
 return '['+plain(s)+'](<'+u.href+'>)'
}
function accountTable(campus,reader){
 const ac=require('../public/data/accounts.json')
 const picked=require('../public/data/mp-headlines.json').items
 const all=reader.accountArticles(campus.news,picked)
 const refs=new Set([...campus.news.filter(reader.isOriginal),...picked].map(r=>reader.publicKey(r.url)))
 const byId=ac.map(item=>({...item,items:all.filter(a=>a.account===item.id)}))
 assert.equal(ac.length,11);assert.equal(new Set(ac.map(a=>a.bookId)).size,11)
 return [
  '## 公众号与微信原文','',
  '按'+link('万事通团队公开的采集名单','https://github.com/kale2222/suat-handbook/blob/main/scripts/briefing/sources.json')+'配置 '+ac.length+' 个公众号。表中只统计随包资料。微信读书的账号连接需本人在原站登录并授权。检查结果显示在本机，不随软件分发。','',
  '将学校栏目和学生团队简报合并，按原文链接去重后共 '+refs.size+' 条。其中 '+all.length+' 条能对应名单中的 '+byId.filter(a=>a.items.length).length+' 个号。其余只标注网页来源。没有样本的账号仍在检查范围内。','',
  '| 公众号 | 微信读书公开编号 | 随包样本 | 原文示例 |','| --- | --- | ---: | --- |',
  ...byId.map(a=>'| '+plain(a.name)+' | '+a.bookId+' | '+a.items.length+' | '+(a.items.length?link(a.items[0].title,a.items[0].url):'暂无样本')+' |'),'',
  '发布时间以原文为准。收录日用于整理没有明确发布日期的记录。原文可能需要在微信内打开。该统计不证明账号历史完整。',''
 ]
}
function campusRoutes(busLines){
 const file='work/check-stops-default.json'
 const checks=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):[]
 const labels={waiting:'等待发车',closed:'停运或收车',arrival:'有到站信息',near:'临近',empty:'未返回可用预计'}
 const log=[]
 for(const line of busLines){
  for(const [i,station] of line.stops.slice(0,-1).entries()){
   const source=line.preferred?.[i]||'jtzs'
   const rec=checks.find(b=>b.line===line.id&&b.station===station&&b.no===i+1&&b.source===source)
   const test=rec?new Date(rec.at+28800000).toISOString().slice(0,19).replace('T',' ')+'　'+(labels[rec.status]||'未通过'):'未随本轮核验'
   const stopURL=line.board.split('#')[0]+line.links[i]
   log.push('| '+line.id+' · '+(i+1)+' | '+station+' → '+line.stops[i+1]+' | '+(source==='jtzs'?'交通在手':'车来了')+' | '+link('市交通运输局线路',line.city)+'、'+link('车来了站牌',stopURL)+' | '+test+' |')
  }
 }
 assert.equal(log.length,18)
 return [
  '## 校内环线的正式站牌','',
  '线路和方向以站名、顺序、当前选中站共同核对。交通在手链接进入整条线路，需要点选上车站。两线第 10 站均为终点，不重复算作上车站。B 线的瑶光区优先用车来了，避免同名终点被选中。','',
  '时间为北京时间。实测只保留检查时的状态类别，不用于推算其他日期的班次。应用只在站牌页可见时轮询，不采集乘客位置。','',
  '| 线路与站序 | 上车站 → 下一站 | 默认来源 | 原站 | 检查样本 |','| --- | --- | --- | --- | --- |',...log,''
 ]
}
function teachingRooms(){
 const d=require('../public/data/room-list.json')
 const map=new Map()
 for(const item of d.rooms){
  const key=item.campus+' · '+item.building
  if(!map.has(key))map.set(key,[])
  map.get(key).push(item.room)
 }
 return [
  '## 教室与校历','',
  '地点来自 '+d.date+' 的全校开课查询导出，共 '+d.rooms.length+' 处教学地点，包含专用房、报告厅等。只保留地点。可在学校'+link('教务系统','https://jw.suat-sz.edu.cn/')+'复核。当前占用需要同学期排课表，不能按这份往期目录推断。','',
  '| 校区与楼栋 | 房号或场地名 |','| --- | --- |',
  ...[...map].map(([k,v])=>'| '+plain(k)+' | '+v.map(plain).join('、')+' |'),'',
  '教务日期对照只用于学期相符的开课页，缺失或冲突的对应关系会跳过。导出表使用本人核对的校历。只读到部分页面、没有排课、跨学期或存在临时借用时，都无法证明教室空闲。',''
 ]
}
async function main(){
 const {refs,evidence,places,campus,services,transit,busLines}=await import('../public/app/data.mjs')
 const reader=await import('../public/app/mp-issues.mjs')
 const stamp=new Date(snapshot.checked+8*3600000).toISOString().slice(0,16).replace('T',' ')
 const registered=[...campus.feeds,{id:'book',title:'深理工简报和周报',group:'简报',url:bookBase+'/briefing'}]
 const reports=registered.map(src=>{
   const hit=snapshot.reports.find(r=>r.id===src.id&&r.url===src.url)
   return {...src,count:hit?.count||0,reason:hit?hit.reason:'本次未核验'}
 })
 const usable=reports.filter(r=>r.count>0)
 const verified=places.filter(p=>p.evidence!=='model')
 const clues=places.filter(p=>p.evidence==='model')
 assert.equal(verified.length+clues.length,places.length)
 assert(verified.every(p=>['school','press','student'].includes(p.evidence)&&refs[p.source]))
 const reference=id=>{const ref=refs[id];assert(ref?.url,'Missing reference '+id);return link(ref.title||ref.name||'查看出处',ref.url)}
 const lines=[
  '# 深理日常 · 公开来源核对表','',
  '检查时间为北京时间 '+stamp+'。本轮有 '+usable.length+' / '+reports.length+' 个栏目返回条目。各栏目合计 '+reports.reduce((s,r)=>s+r.count,0)+' 条，本次更新文件中有 '+snapshot.news.length+' 条，随包内置 '+campus.news.length+' 条。多个栏目可能转载同一消息。更新文件也可能保留上次记录。','',
  '计数只反映抓取时公开列表中解析成功的条目。院内群、企业微信、个人邮件、校内系统和公众号历史文章没有纳入全量核验。报名、资助、考试及场地安排请核对发布单位原文。','',
  ...accountTable(campus,reader),
  '## 定时更新的公开栏目','',
  '| 序号 | 栏目与原站 | 类型 | 返回条数 | 结果 |','| ---: | --- | --- | ---: | --- |',
  ...reports.map((r,i)=>'| '+(i+1)+' | '+link(r.title,r.url)+' | '+plain(r.group)+' | '+r.count+' | '+plain(r.reason||'已取到条目')+' |'),
  '',...campusRoutes(busLines),...teachingRooms(),
  '## 设施和位置依据','',
  '应用共收录 '+places.length+' 条设施和服务资料。其中，校方资料 '+verified.filter(p=>p.evidence==='school').length+' 项，公开报道 '+verified.filter(p=>p.evidence==='press').length+' 项，学生手册 '+verified.filter(p=>p.evidence==='student').length+' 项，另有 '+clues.length+' 项仅为模型线索。条目可能描述同一建筑的不同用途。','',
  '来源说明某处设施或服务曾被记录。开放时间、临时封闭和当日余量需要另查。体育场馆请在体适能 App 确认。','',
  '以下 '+verified.length+' 条含位置、服务和同一场地的不同用途。'+verified.filter(p=>p.hours).length+' 条有常规时段，'+verified.filter(p=>p.window).length+' 条有条件性时段参考，'+verified.filter(p=>p.hostHours).length+' 条仅有所属馆舍时间。来源说明中的书院楼号另据手册。','',
  '| 校区与位置 | 名称 | 时间与限制 | 使用条件或方式 | 依据与核对日 | 资料链接 |','| --- | --- | --- | --- | --- | --- |',
  ...verified.map(p=>'| '+[plain(p.campus)+' · '+plain(p.area),plain(p.name)+'（'+plain(p.category)+'）',plain(p.availability||p.hours||p.window||p.hostHours||'未核实具体时段'),plain([p.access,p.method||p.guide].filter(Boolean).join('。')||'向管理单位核实'),evidence[p.evidence]+' · '+(p.checked||(p.evidence==='student'?campus.checked:campus.reviewed)),[...new Set([p.source,...p.links||[],p.booking].filter(Boolean))].map(reference).join('、')].join(' | ')+' |'),
  '','### 仅有模型线索','',
  '下列名称只用于解释模型中的位置，未获单独的场地证据，不应据此判断现场存在、开放或可预约。','',
  ...clues.map(p=>'- '+plain(p.name)),'',
  '## 日常办事入口','',
  '入口包含学校系统、校外服务、学生手册和公开指南。部分页面需要校园网或个人登录。','',
  '| 业务 | 类别 | 参考页面 |','| --- | --- | --- |',
  ...services.map(s=>'| '+plain(s.name)+' | '+plain(s.category)+' | '+s.links.map(reference).join('、')+' |'),
  '','## 市内公交资料','',
  '按'+link('深圳市交通运输局公示',transit.brief)+'所附的'+link('2026 年 11 月公交线路表',transit.file)+'整理。序号指公示表第一列。往返各按对应方向核对，站点记录包含同名站。','',
  '| 线路 | 表内序号 | 公示方向 | 站点记录 | 始发首末班参考 | 班次与票价来源 |','| --- | ---: | --- | ---: | --- | --- |',
  ...Object.values(transit.routes).flatMap(r=>r.trips.map(t=>'| '+r.code+' | '+r.row+' | '+plain(t.stops[0])+' → '+plain(t.stops.at(-1))+' | '+t.stops.length+' | '+t.first+' – '+t.last+' | '+reference(r.code)+' |')),
  '','M176 在往前海大厦方向列出深理工西丽校区站。反向公示没有同名站。B929 的公示站序和查询平台展示的部分站名存在差异。票价和首末班为查询时的参考信息，实时情况请以运营方和当天站牌为准。','',
  '另附第三方静态线路参考 '+reference('cheA')+'、'+reference('cheB')+'。静态页面会省略站点，校内方向请看上方完整站序和站牌。','',
  '## 手册目录','',
  '手册由万事通团队维护。此处保留原文入口，更新频率由原站决定。','',
  '| 类别 | 主题 |','| --- | --- |',
  ...campus.handbook.map(r=>'| '+plain(r.category)+' | '+link(r.title,r.url)+' |'),''
 ]
 fs.mkdirSync('docs',{recursive:true})
 fs.writeFileSync('docs/公开来源核对表.md',lines.join('\n'))
 console.log(stamp,usable.length,'listings',verified.length,'locations',services.length,'services',campus.handbook.length,'guides')
}
main().catch(e=>{console.error(e.message);process.exitCode=1})

