import {extendFacilities} from './facility-index.mjs'
import campus from '../data/campus.json' with {type:'json'}
import map from '../data/map.json' with {type:'json'}
import bibliography from '../data/papers.json' with {type:'json'}
import clubs from '../data/clubs.json' with {type:'json'}
import busLines from '../data/bus-stops.json' with {type:'json'}
import transit from '../data/transit.json' with {type:'json'}
export {campus,map,bibliography,clubs,transit}
export const refs=Object.fromEntries([...campus.resources,...campus.handbook].map(r=>[r.id,r]))
Object.assign(refs,{
 sportsIndex:{title:'深圳理工运动场地盘点（校方 2026 年 9 月 20 日）',url:'https://www.suat-sz.edu.cn/xwzx/zhxw/31.htm'},
 aedGuide:{title:'深理工 AED 指南（学生手册列出的原文）',url:'https://mp.weixin.qq.com/s/tJZYZqo5z_oquw3XIWHewA'},
 portal:{title:'学校服务平台',url:'https://i.suat-sz.edu.cn/'},
 email:{title:'学校邮箱系统',url:'https://mail.suat-sz.edu.cn/'},
 opac:{title:'图书馆馆藏检索',url:'https://lib-lspopac.suat-sz.edu.cn/'},
 libProfile:{title:'校图书馆三馆简介',url:'https://lib.suat-sz.edu.cn/gk/bgjj.htm'},
 campusVisit:{title:'校方报道 · 曙光音乐房与校园参观',url:'https://suat-sz.edu.cn/info/1046/5892.htm'},
 libBooking:{title:'主图讨论间预约',url:'https://lib-booking.suat-sz.edu.cn/'},
 vpn:{title:'校外访问客户端',url:'https://vpn.suat-sz.edu.cn/portal/#/down_client_new'},
 sports:{title:'体适能官网',url:'https://www.bjtsn.com/'},
 helper:{title:'SUAT Helper 项目页',url:'https://suathelper.yanqs.me/'},
 handbook:{title:'深理工手册',url:'https://suat-handbook.netlify.app/'},
 daily:{title:'万事通日报',url:'https://suat-handbook.netlify.app/briefing/tags/daily'},
 weekly:{title:'万事通周报',url:'https://suat-handbook.netlify.app/briefing/tags/weekly'},
 ygArrival:{title:'袁庚书院入住指南（2026 年 5 月）',url:'https://ygcollege.suat-sz.edu.cn/syfw/zszn.htm'},
 ygFood:{title:'袁庚书院入住指南 · 食堂与配套，手册第 7 页',url:'https://ygcollege.suat-sz.edu.cn/__local/9/FA/38/6F680207751C1B453A0B2E4CE68_DCF2DB60_9AE712.pdf#page=6'},
 ygNetwork:{title:'袁庚书院入住指南 · 校园网与一卡通',url:'https://ygcollege.suat-sz.edu.cn/__local/9/FA/38/6F680207751C1B453A0B2E4CE68_DCF2DB60_9AE712.pdf#page=11'},
 ygLaundry:{title:'袁庚书院洗衣房管理规定',url:'https://ygcollege.suat-sz.edu.cn/info/1029/1311.htm'},
 ygQuiet:{title:'袁庚书院自习室管理规定',url:'https://ygcollege.suat-sz.edu.cn/info/1029/1312.htm'},
 ygCook:{title:'袁庚书院共享厨房管理规定',url:'https://ygcollege.suat-sz.edu.cn/info/1029/1313.htm'},
 dormRules:{title:'深圳理工大学学生宿舍管理规定 · 先行书院发布',url:'https://suat-sz.edu.cn/xxsy/info/1031/1131.htm'},
 dormService:{title:'书院官网所列宿舍管理入口',url:'https://education.suat-sz.edu.cn/'},
 sportArticle:{title:'深圳理工运动场地盘点，附使用指南 · 微信原文',url:'https://mp.weixin.qq.com/s/sV8Jf0BH_Qr8TuP5Vl3_Fw'},
 yuanGuide:{title:'袁庚书院指南第 4 页',url:'https://ygcollege.suat-sz.edu.cn/__local/9/FA/38/6F680207751C1B453A0B2E4CE68_DCF2DB60_9AE712.pdf#page=4'},
 footballNews:{title:'校方足球场启用消息',url:'https://mp.weixin.qq.com/s/RgRPLx6esr-TX4k8vPeyEw'},
 footballIndex:{title:'校方新闻目录（2024 年 9 月）',url:'https://www.suat-sz.edu.cn/xwzx/slyw/10.htm'},
 campusReport:{title:'21 财经校园报道（2026 年 6 月）',url:'https://m.21jingji.com/article/20260626/herald/ac4843ff2b2888aa53b74247455cb0ab.html'},
 pickleballReport:{title:'南方+ 校园报道（2025 年 12 月）',url:'https://static.nfnews.com/content/202512/25/c12024696.html?enterColumnId=74'},
 kaiyang:{title:'中国教育在线校园报道',url:'https://www.eol.cn/guangdong/gdgd/202507/t20250704_2679006.shtml'},
 swim:{title:'深圳新闻网校园报道',url:'https://www.sznews.com/news/content/mb/2024-06/06/content_30999283.htm'},
 badminton:{title:'教育之窗活动报道',url:'https://www.jyzc.com/article/detail/1758510811147?id=18699&type=benke%2Fyw'},
 wecom:{title:'企业微信官方命令行说明',url:'https://github.com/WecomTeam/wecom-cli/blob/main/docs/cli-reference.md'},
 weather:{title:'Open-Meteo',url:'https://open-meteo.com/'},
 meteo:{title:'深圳市气象局',url:'https://weather.sz.gov.cn/'},
 cityList:{title:'深圳市交通运输局 11 月线路公示',url:transit.brief},
 B929:{title:'车来了 B929',url:'https://cdn.www.chelaile.net.cn/routes/shenzhen/b-929'},
 M176:{title:'车来了 M176',url:'https://cdn.www.chelaile.net.cn/routes/shenzhen/m-176'},
 cheA:{title:'车来了 A 线',url:'https://cdn.www.chelaile.net.cn/routes/shenzhen/shenligongxiaoyuanbashi-a-xian-rs-50-dingzhibashi-7050-hao'},
 cheB:{title:'车来了 B 线',url:'https://cdn.www.chelaile.net.cn/routes/shenzhen/shenligongxiaoyuanbashi-b-xian-rs-55-dingzhibashi-7055-hao'}
})
for(const line of busLines){
 refs['board'+line.id]={title:'车来了实时站牌 · '+line.id+' 线',url:line.board}
 refs['city'+line.id]={title:'交通在手电子站牌 · '+line.id+' 线',url:line.city}
}
export const spotById=Object.fromEntries(map.spots.map(p=>[p.id,p]))
export const photoIds=['panorama','library','willow','gate','football','inlet-air','megrez-sky','dining','lib-roof','dubhe-air','gallery-west','court18','north-arch','mizar']
export const landmarks=[
 ['gate','主校门','校门 西门 主入口 校门口','gate'],['merak','天璇楼','天璇 天旋 补卡 综合服务中心','gate'],['dubhe-front','天枢楼','天枢 天枢区 19A栋 19A楼','dubhe-air'],['quay','天权楼','天权 学研楼','megrez-sky'],['alioth-porch','玉衡楼','玉衡 学研楼','gallery-west'],['library','图书馆','主校区图书馆 主图 讨论间 自习 阅览室 还书 打印','library'],['centre','国际交流中心','交流中心 会议中心','panorama'],['court17','先行书院','先行书院 先行食堂 先行 17栋','court18'],['court18','袁庚书院','袁庚 袁庚食堂 18栋','court18'],['dawn','曙光书院','曙光 曙光食堂 墨子演讲厅 墨子厅 长征会议室','megrez-sky'],['dining','八分饱堂','八分饱 八分饱食堂 八分饱餐厅','dining'],['north-arch','开阳体育馆','开阳 羽毛球 体育馆 菜鸟驿站 开阳1号馆','north-arch'],['terrace-edge','开阳 2 号馆','开阳2号馆 开阳二号馆','mizar'],['football','足球场','足球场 田径场 操场 看台 跑道','football'],['basket','篮球场','篮球场','football'],['pool','泳池','无边泳池 游泳池','gallery-west'],['pickleball','匹克球场','匹克球','football'],['net-mouth','山侧网场','网球场','football'],['willow','湖心曲桥','曲桥 湖心 中央湖','willow'],['stone','图书馆侧桥','小桥 白桥','lib-roof'],['panorama','校园全景','航拍 全景','panorama']
].map(([id,name,aliases,image])=>({id,name,aliases,image}))
export const flat=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[\s•·\-_—（）()]/g,'')
export function matcher(q){
 const parts=String(q||'').trim().split(/\s+/).map(flat)
 const han=parts.length===1&&/^[\u4e00-\u9fff]+$/.test(parts[0])&&parts[0]
 return (...words)=>{
  // An exact match of ordinary Han ideographs survives NFKC, case folding
  // and separator removal. A miss must still cover the full joined fields.
  if(han){
   for(const word of words)if(typeof word==='string'&&word.includes(han))return true
  }else if(parts.length===1&&flat(words[0]).includes(parts[0]))return true
  const text=flat(words.join(' '))
  return parts.every(part=>text.includes(part))
 }
}
export function matches(q,...words){
 const text=flat(words.join(' '))
 return String(q||'').trim().split(/\s+/).every(s=>text.includes(flat(s)))
}
export function guessSpot(s){
 if(!s||/(?:西丽|明珠|先进院|校外|异地|线上|腾讯会议|校区外|校本部以外)/.test(s))return ''
 const t=flat(s)
 if(spotById[s])return s
 if(/玉衡区书院|天权区书院|天枢区硕博|天枢硕博/.test(t))return ''
 const a=landmarks.flatMap(p=>[p.name,...p.aliases.split(' ')].map(v=>[flat(v),p.id])).sort((a,b)=>b[0].length-a[0].length)
 return a.find(([name])=>t.includes(name))?.[1]||map.spots.find(p=>flat(p.label)===t)?.id||''
}
export const building=id=>landmarks.find(p=>p.id===id)?.name||spotById[id]?.label||''
export const evidence={school:'校方资料',student:'学生手册',press:'公开报道',model:'仅有模型线索',plan:'建设信息'}
export const places=[]
function place(id,name,category,area,spot,source,detail,extra={}){
 places.push({id,name,category,area,spot,source,detail,evidence:'school',campus:'光明主校区',...extra})
}
place('mainlib','主校区图书馆','自习','图书馆','library','l85','周末及节假日常规开放。考试周、闭馆维护等临时变动请先核对图书馆公告。',{hours:'08:30–22:30',links:['l9','l27','opac'],phone:'0755-88802100',keywords:'自习 座位 借书 还书 阅览'})
place('rooms','主图讨论间','研讨','图书馆','library','l3136','需先认证。可提前 1 天，每次最长 2 小时。开始前 10 分钟起可在门外刷卡签到，迟到超过 15 分钟会自动取消并记录违规。更改行程请及时在个人中心取消。',{booking:'libBooking',guide:'图书馆公众号或服务号 → 资源 → 主图讨论间预约。也可到现场扫码预约。具体房号和余量以系统为准。',keywords:'静音舱 面试 讨论室 空间 研讨间 自习室'})
place('xili','西丽图书馆','自习','西丽图书馆','','l85','周末正常开放，节假日闭馆。临时变更请查当日公告。',{hours:'09:00–21:00',campus:'西丽校区',links:['l9','l27','opac']})
place('xilirooms','西丽讨论间','研讨','西丽图书馆','','l3137','可提前 2 天，每人每天至多两个 1 小时时段。提前 8 分钟可在服务台取钥匙。迟到超过 10 分钟会取消，变更至少提前 1 小时办理。',{campus:'西丽校区',guide:'打开图书馆指南中的静音舱二维码，用邮箱注册后预约。',keywords:'西丽 静音舱 面试'})
for(const [id,n,t] of [['expo','一楼展览区','展览、展示活动'],['event','一楼活动区','展览及符合管理规定的比赛'],['roof','八楼天台区','小型文化沙龙，天气可能影响使用']])place('lib-'+id,n,'活动','图书馆','library','l3138',t+'。须按图书馆借用规定提交申请并审批。',{guide:'先查申请资格、用途与时间限制，获批后再安排活动。'})
place('borrow','自助借还书机','自习','图书馆','library','l91','主图一至四楼分设终端，可查询在借图书、到期时间并办理续借。',{links:['l86','opac']})
place('return-xili','西丽自助借还书机','自习','西丽图书馆','','l91','西丽馆一楼提供自助借还。',{campus:'西丽校区',links:['l86','opac']})
place('term','馆藏检索机','自习','图书馆','library','l92','按书名、作者检索馆藏，记录在架状态、楼层和索书号。',{links:['opac','l33']})
place('print','自助文印','办事','图书馆','library','l93','连接校园网 suat，按图书馆指引提交打印任务，再到文印终端刷卡确认。生活补贴不能用于打印，需个人充值。',{guide:'打印地址仅在校内网络使用，请从原指南核对后访问。',keywords:'打印 复印 扫描 云打印'})
for(const [n,cat] of [['长征会议室','研讨'],['墨子演讲厅','活动'],['天宫健心室','生活'],['天河共享伙房','餐饮'],['羲和辅导师办公室','办事'],['星河共享空间','活动'],['蛟龙健身室','运动'],['书院餐厅','餐饮'],['玉兔洗衣房','生活']])
 place('dawn-'+n,n,cat,'曙光书院','dawn','w2848','曙光书院的设施介绍中列有此处。开放对象与时段请向书院确认。',{phone:'0755-88802425',keywords:n==='书院餐厅'?'食堂 吃饭 曙光餐厅':''})
for(const [n,cat] of [['稳健健身房','运动'],['艺卉多功能厅','活动'],['云天瑜伽室','运动'],['农科共享厨房','餐饮'],['雅昌艺术空间','活动'],['华为会议室','研讨'],['平安谈心辅导室','生活'],['合和棋文化室','活动']])
 place('pioneer-'+n,n,cat,'先行书院','court17','w307',n==='华为会议室'?'按书院官网名称收录。旧目录中的“鸿蒙会议室”与此处是否相同仍待书院确认。':'先行书院官网列有此空间。借用范围、开放时段请向书院确认。',{phone:'0755-88802476'})
for(const n of ['门厅休闲区','宿管值班室','餐厅休闲区','共享厨房'])place('yuan-'+n,n,/餐|厨/.test(n)?'餐饮':'生活','袁庚书院','court18','w2926','书院环境页可查看实景与介绍。请遵守书院使用规定。')
for(const n of ['光华会议室','雅文艺舍','水贝书屋','四海书吧'])place('yg-'+n,n,/会议/.test(n)?'研讨':/书/.test(n)?'自习':'活动','袁庚书院','court18','yuanGuide','书院指南中有记录，当前开放与借用资格需再核对。',{guide:'在微信搜索“深圳理工大学袁庚书院”，回复“功能房”，按书院当期指引登记。',checked:'2026-12-02'})
const sportsGuide='打开体适能 App → 用本校学号登录 → 选择场馆、日期和时段 → 提交并查看结果。具体能预约的项目以 App 内学校页面为准。'
place('kaiyang','开阳体育场馆','运动','开阳','north-arch','kaiyang','公开报道可核对体育馆和运动场。地点跳到开阳片区，具体馆号请看预约记录。',{evidence:'press',sports:true,guide:sportsGuide})
place('badminton','开阳羽毛球馆','运动','开阳','north-arch','badminton','公开活动报道明确提到开阳羽毛球馆，暂未核到具体场地编号和营业表。',{evidence:'press',sports:true,guide:sportsGuide})
place('swim','体育馆泳池','运动','体育馆','','swim','媒体曾报道体育馆内泳池。与场景内的湖畔泳池不能直接对应，开放资格须以学校通知为准。',{evidence:'press',sports:true,guide:sportsGuide,keywords:'游泳馆 游泳池'})
place('model-football','足球场','运动','足球场周边','football','footballIndex','学校新闻目录列有 2024 年 9 月 21 日足球场启用消息。模型标记供辨认区域，当前是否开放请另行核对。',{sports:true,guide:sportsGuide,checked:'2026-12-26',links:['footballNews','campusReport'],keywords:'跑道 田径场 踢球'})
for(const [id,n] of [['basket','篮球场'],['pickleball','匹克球场'],['tennis','网球场'],['squash','壁球馆'],['pumptrack','滑板泵道'],['infinity','无边泳池']])
 place('sport-'+id,n,'运动','具体场地待核','','campusReport','公开校园报道中列有这类设施。未找到能确认具体场地、开放资格和时段的预约目录。',{evidence:'press',campus:'校区待核',sports:true,guide:sportsGuide,checked:'2026-12-26',links:id==='pickleball'?['pickleballReport']:[]})
for(const [id,n] of [['basket','篮球场模型点'],['pool','湖畔泳池模型点'],['pickleball','匹克球场模型点'],['net-mouth','山侧网场模型点']])
 place('model-'+id,n,'运动','校园模型',id,'','这是模型中的位置。没有足够证据把这里与公开报道里的某一处场地对应起来。',{evidence:'model'})
for(const [n,id,area] of [['八分饱食堂','dining','八分饱堂'],['先行食堂','court17','先行书院'],['袁庚食堂','court18','袁庚书院'],['天璇楼咖啡','merak','天璇楼'],['曙光咖啡厅','dawn','曙光书院']])place('eat-'+id,n,'餐饮',area,id,'book42','来自同学整理的餐饮指南。菜单、价格和开门时间请核对企业微信本周菜单或现场公告。',{evidence:'student',keywords:'吃饭 早饭 午餐 晚餐 干饭'})
for(const [n,a,s] of [['天璇快递柜','天璇楼一楼东侧','merak'],['天权快递柜','天权 1A 座一楼东侧',''],['玉衡快递柜','玉衡 4 一楼东侧',''],['天枢快递柜','天枢 3 一楼东侧',''],['菜鸟驿站','开阳 1 号楼','north-arch'],['外卖柜和取餐桌','2 号门','']])place('parcel-'+n,n,'生活',a,s,'book22','以取件通知上的地点为准。'+(n==='菜鸟驿站'?'手册记录人工服务时间为 09:30–18:00，大件和满柜转存注意营业时间。':n.includes('快递')?'手册记录为自助取件，点位可能调整。':'送达后先确认具体柜号或取餐桌。'),{evidence:'student',keywords:'驿站 菜鸟 外卖 取件 取餐 快递'})
places.find(p=>p.id==='eat-dining').links=['campusReport']
place('card','自助补卡机','办事','天璇楼 9 号门综合服务中心','merak','book21','先在微信小程序“深圳理工大学服务平台”的一卡通中挂失，再按现场提示补卡。设备位置与收费以现场为准。',{evidence:'student',keywords:'校园卡 饭卡 补办 证件'})
for(const id of ['mainlib','rooms','xili','xilirooms','borrow','term','print'])places.find(p=>p.id===id).checked='2026-12-25'
extendFacilities(places,place)
export const placeById=Object.fromEntries(places.map(p=>[p.id,p]))
export const services=[]
function service(id,name,category,icon,body,links,extra={}){services.push({id,name,category,icon,body,links,...extra})}
service('card','校园卡与挂失','校园生活','CreditCard','微信搜索“深圳理工大学服务平台”。进入一卡通可充值、查账单、挂失解挂。丢卡先挂失，再去综合服务中心核对补办手续。',['book21','book18','book24','ygNetwork'],{place:'card'})
service('power','宿舍水电与热水','校园生活','Zap','微信小程序“深圳理工大学服务平台”提供生活缴费，选择宿舍并核对房间和金额。洗澡热水充值请再向本楼宿管确认。',['book25','book18','book38','dormRules','ygNetwork'],{action:'ledger'})
service('fix','宿舍与网络报修','校园生活','Wrench','网络故障可在微信小程序“深圳理工大学服务平台”的服务中心提交 IT 类故障。宿舍维修先联系本楼宿管，记录故障、位置和工单编号。',['book23','book24','book38','dormRules','dormService'],{action:'repair'})
service('parcel','快递与外卖','校园生活','Package','先看取件消息。小件常进自提柜，满柜或大件可能转到开阳 1 号楼。外卖请核对 2 号门柜号。',['book22'],{place:'parcel-菜鸟驿站',action:'pickup'})
service('meals','吃饭与咖啡','校园生活','Utensils','按地点找餐厅。周菜单在企业微信核对，可记录偏好、花费与评分。',['book42'],{action:'eat'})
service('sport','体育场馆预约','校园生活','Dumbbell',sportsGuide,['book17','sports'],{action:'sport'})
service('campus','学校办事入口','校园生活','Building2','学校服务平台和微信同名小程序的入口可能不同。校园码、门禁和生活缴费可先查小程序，网页办理按学校统一身份认证登录。',['portal','book24','book18'])
service('wifi','校园网与 eduroam','网络与文印','Wifi','主校区校园网为 suat。接入与漫游认证请按学校网络指南操作，账号问题可在小程序报修。',['book23','book24'])
service('vpn','校外访问与 VPN','网络与文印','Globe','查文献可先试机构登录。访问校内教务等服务时，可从图书馆指南下载学校零信任客户端，接入地址以原文为准。',['l90','l89','vpn','book26'])
service('print','打印、复印与扫描','网络与文印','Printer','先接入校园网 suat，从学校图书馆的自助文印指南打开打印页面。上传并设置选项，到文印机刷卡确认。',['l93','book20'],{place:'print'})
service('lib','图书借阅与续借','学习支持','BookOpen','普通读者通常可借 5 本，借期 1 个月，可续借 1 次。实际还书日期请以“我的图书馆”为准，临时读者规则另计。',['opac','l86','l91','l33'],{place:'mainlib',action:'returnBook'})
service('study','讨论间与活动场地','学习支持','Presentation','开会或面试可预约讨论间。长期自习请使用阅览区。举办活动先核对审批范围。',['l3136','libBooking','l3137','l3138'],{place:'rooms'})
service('resources','论文、查重与文献传递','学习支持','Files','先查学校订购的数据库。全文不可得时，可按图书馆指南申请文献传递、馆际互借或共享资源。',['l2','l17','l16','l15','l6','l7','l34'])
service('courses','选课、成绩与学籍','学习支持','GraduationCap','通过学校统一入口查教务业务。导出的课程和考试安排可导入本机，成绩只用于个人复核。正式成绩单和学籍变动由学校办理。',['portal','w39','w1315','w1418','book31'],{action:'study'})
service('aid','奖助、收费与资助','办事与发展','Wallet','本科奖助政策、信息公开事项和收费公示分开查阅。申请期间以当年通知和辅导员要求为准。',['w3213','g24','g20','w3212','g25'])
service('career','实习、就业与交流','办事与发展','BriefcaseBusiness','从课题组招聘、学院生涯活动和国际合作项目寻找机会，按实际学历和截止时间筛选。',['w2916','w1419','w1526','w1222','siati','w44','camp','w332','w333'])
service('clubs','社团、院队与志愿服务','办事与发展','Users','查社团介绍与书院通知，招新时间和参加资格以本学期公告为准。',['book44','w287','w2910','w2914'],{action:'clubs'})
service('care','校医院与医保指南','健康与支持','HeartPulse','校内就诊和总医院门诊是不同入口。学生手册供查找校园流程，医保和门诊安排请以医院及主管部门说明为准。',['book40','w211','w212','w213','w216','w221'])
service('mental','心理支持与书院辅导','健康与支持','HeartHandshake','从手册查找校内支持渠道，也可以联系本书院辅导师。预约时间与接待方式请向学校确认。',['book43','w2848','w307','w299'])
service('travel','校区交通与地铁','出行','BusFront','校内 A、B 线为环线。往市区可在深理工站换乘地铁 6 号线支线。去明珠校区可查 B929，西丽校区可查 M176 的停靠方向。校区班车另按当期通知乘坐。',['book41','szmetro','cityList','cheA','cheB','helper'],{action:'bus'})
service('new','新生报到与军训','办事与发展','Backpack','先核对本届入学通知、报到时间与证件要求，再整理行李、住宿和校园账号。',['book35','book34','book33','book38','w328'],{action:'fresh'})
service('mail','企业微信与学校邮箱','网络与文印','Mail','学校邮箱可从网页版访问。本机服务支持单独扫码授权和文件导入。',['email','wecom'],{action:'mail'})
export {busLines}
export const checklist=['查本届报到日期与校区','按录取材料核对证件和缴费','确认书院、楼栋和床位','领取并测试校园卡','开通学校服务平台和邮箱','接入校园网，核对 VPN 使用方式','熟悉校门、宿舍、食堂和教室','核对军训和体检安排','导入课表，确认选课与考试时间','查看图书馆和社团介绍']
export const gradePoints={'A+':4.3,A:4,'A-':3.7,'B+':3.4,B:3,'B-':2.7,'C+':2.4,C:2,'D+':1.7,D:1,F:0,P:null,'PF-F':null,'待出分':null,'自填':null}
export const periods=[['08:30','09:10'],['09:15','09:55'],['10:15','10:55'],['11:00','11:40'],['13:30','14:10'],['14:15','14:55'],['15:15','15:55'],['16:00','16:40'],['18:30','19:10'],['19:15','19:55'],['20:00','20:40'],['20:45','21:25']]
export const colors={'课程':'jade','考试':'red','作业':'gold','讲座':'blue','活动':'blue','预约':'iris','出行':'blue','待办':'gold','生活':'jade','还书':'gold','科研':'iris','其他':'slate'}
export const kinds=Object.keys(colors)
