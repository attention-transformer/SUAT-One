// 保留原有 ID，保证收藏与个人到访记录在升级后继续有效。
// 地点来源与场地存在依据可以不同。位置、人群和时段各自说明，不从地图推断开放情况。
const checked='2026-12-26'
const student={evidence:'student',checked}
const library='天玑 3 号楼 · 图书馆'
const sportsGuide='用学校账号登录体适能，在校内场馆列表核对可选场次、入场及取消规则。'
const sports={sports:true,guide:sportsGuide,checked,access:'以本校体适能页面或场馆当期通知为准'}
const exact='楼号据学生手册，出发前以预约回执为准。'
const main={campus:'光明主校区'}
const entrance='主要面向本校师生，入馆及借阅资格按图书馆规定核对'
const meeting='供短时会议、讨论和面试，个人自习请到阅览区'
const desk='主图服务台'
const phone='0755-88802100'
const borrowing={access:'限本校师生员工，活动负责人须是校内教职工并全程在场',guide:'活动至少提前 7 个工作日提交盖章申请。变更或取消至少提前 48 小时通知馆方。',checked,method:'按活动场地借用办法申请'}
export const aedPlaces=[
 ['天璇楼','1 楼前台','1 楼党群服务中心'],
 ['天枢 2 号楼','1 楼电梯口'],['天枢 3 号楼','2 楼电梯口'],['天枢 4 号楼','1 楼电梯口'],
 ['天枢 5 号楼','1 楼宿管值班室门口','1 楼食堂侧门'],
 ['曙光书院','1 楼宿管值班室门口','1 楼健身房'],
 ['袁庚书院','1 楼宿管值班室门口','1 楼食堂门口'],
 ['先行书院','1 楼宿管值班室门口','1 楼健身房'],
 ['天权 1 号楼 C 栋','2 楼靠书院一侧入口'],
 ['天权 2 号楼','154 教室门口','2 楼书院侧入口','2 楼两间阶梯教室之间'],
 ['七星大剧院','500 人报告厅门口'],['图书馆','2 楼大厅茶水间旁'],
 ['玉衡 2 号楼 C 栋','1 楼 2 号计算机机房门口'],
 ['玉衡 4 号楼','101 教室门口','201 教室门口']
]
const buildings=[
 ['开阳 1 号楼','配套服务 · 菜鸟驿站 1F-19'],['开阳 2 号楼','足球场看台'],
 ['开阳 3 号楼','体育馆南馆 · 羽毛球、网球、乒乓球'],['开阳 4 号楼','体育馆北馆 · 篮球、游泳'],
 ['玉衡 1 号楼','规划餐饮点，开放状态待核实'],['玉衡 2 号楼','学研楼 · C 座机房'],['玉衡 3 号楼','学研楼'],
 ['玉衡 4 号楼','学研楼 · 东侧快递柜'],['玉衡 5 号楼','奋斗者书院'],['玉衡 6 号楼','神舟书院'],
 ['玉衡 7 号楼','书院用房，当前用途请核对通知'],
 ['天权 1 号楼','学研楼 · 1A 快递柜、1C 网线领取'],['天权 2 号楼','学研楼 · 教室'],
 ['天权 3 号楼','曙光书院'],['天权 4 号楼','先行书院'],['天权 5 号楼','袁庚书院'],
 ['天枢 1 号楼','学研楼'],['天枢 2 号楼','学研楼'],['天枢 3 号楼','学研楼 · 东侧快递柜'],
 ['天枢 4 号楼','硕博公寓 · 心理咨询室'],['天枢 5 号楼','硕博公寓 · 医务室、八分饱、便利店'],
 ['瑶光 7、8、9 号楼','公寓用房，借用情况请核对通知'],['天璇楼','党群服务中心、快递柜'],
 ['天玑 1、2 号楼','国际交流中心'],['天玑 3 号楼','主校区图书馆']
]
export function extendFacilities(list,add){
 const update=(id,more)=>Object.assign(list.find(p=>p.id===id),more)
 const supplement=(id,suffix)=>update(id,{links:[...new Set([...(list.find(p=>p.id===id)?.links||[]),...suffix])]})
 update('mainlib',{area:library,access:entrance,method:'入馆阅览',hours:'08:30–22:30',checked,contact:desk,links:['l9','l27','l88','l30','book46','opac'],detail:'主馆 3 至 5 楼设阅览区与专藏区。常规时间按图书馆页面列示，周末与节假日照常开放，考试周等临时调整另查公告。'})
 update('rooms',{area:library+' 3–5 楼',access:meeting,checked,links:['l88']})
 update('xili',{method:'入馆阅览',access:entrance,links:['l9','l27','l88','l30','opac'],checked})
 update('xilirooms',{access:meeting+'。小组由一人代表预约，不能多人重复占用或长时间连用',checked})
 add('mingzhu','明珠图书馆','自习','明珠馆','','libProfile','馆方介绍列为暂时闭馆，藏书仍可通过馆际流通借阅。请先联系图书馆，确认取书时间与地点。',{campus:'明珠校区',checked,availability:'暂时闭馆',method:'查馆藏后向开放馆服务台咨询馆际流通',access:'按图书馆借阅权限办理',links:['l86','l9','opac'],keywords:'明珠馆 开放时间 闭馆 借书 还书 馆际流通',contact:desk,phone})
 update('borrow',{area:library+' 1–4 楼，每层 1 台',checked})
 update('return-xili',{area:'西丽图书馆 1 楼',checked})
 for(const id of ['borrow','return-xili'])update(id,{access:'本校师生凭学生卡或工卡使用，临时用户须先开通借阅权限',method:'在自助机上办理借还、查询或续借',keywords:'续借 到期 自助还书 借书 还书'})
 update('term',{method:'按书名或作者查询，记下馆藏地和索书号',access:'到馆读者',checked})
 for(const id of ['lib-roof','lib-event','lib-expo'])update(id,borrowing)
 add('lib-desk','主图服务台','办事',library+' 2 楼','library','l85','读者服务咨询。电话服务时间以馆方安排为准。',{phone,contact:desk,checked,method:'服务台或电话咨询',keywords:'咨询 人工 借书问题 联系方式'})
 add('lib-study','主图阅览区','自习',library+' 3–5 楼','library','l88','阅览与专藏分区，静音舱另行预约。馆内座位数不能说明当前余位。',{keywords:'自习座位 看书 学习 阅读 图书',links:['l85','l33'],checked,method:'依入馆规则使用'})
 for(const [id,name] of [['stage','演艺工作坊'],['media','传媒工作坊'],['art','艺术疗愈工作坊']])add('lib-'+id,name,'活动',library+' 1 楼','library','l88','由人文中心开展实践教学与文化活动。',{checked,access:'开放对象和时段以课程或活动通知为准',method:'按活动安排参加'})
 add('lib-museum','博物馆与典藏区','活动',library+' 6–7 楼','library','l88','图书馆介绍列明典藏功能，参观日期和准入要求请先问馆方。',{checked,phone,contact:desk,method:'向图书馆确认'})
 for(const [id,n,cat] of [['bar','水吧与休闲区','生活'],['study','西丽阅览区','自习'],['group','西丽研讨区','研讨']])add('xili-'+id,n,cat,'西丽校区图书馆','','l88','西丽馆空间介绍列出的分区。西丽馆节假日闭馆，临时开放安排请先查馆方公告。',{campus:'西丽校区',links:['l85','l9'],checked,method:'依馆内规则使用'})
 update('print',{method:'连校园网提交，刷卡确认',access:'需有校园网账号、校园卡和个人充值余额',links:['book20'],checked})
 update('lib-stage',{name:'六艺坊 · 演艺工作坊',keywords:'戏剧 钢琴排练 合唱 舞台'})
 update('lib-media',{name:'五典坊 · 传媒工作坊',keywords:'媒体制作 媒体设备 内容制作'})
 update('lib-art',{name:'九如坊 · 艺术疗愈工作坊',keywords:'陶艺 手工 手作'})
 add('lib-exhibit','主图二楼展陈区','活动',library+' 2 楼','library','l88','馆方介绍了校史照片展和书法展区。当期展览请查图书馆公告。',{checked,access:'到馆读者，参观安排以展览通知为准',method:'按当期展览安排到馆',keywords:'看展 展览 展厅 书画 书法 照片展 校史'})
 for(const id of ['lib-desk','lib-study','lib-museum','xili-bar','xili-study','xili-group']){
  update(id,{access:'到馆读者，专用区域请先核对馆方安排'})
 }
 for(const id of ['rooms','lib-desk','lib-study','lib-exhibit','lib-museum','lib-stage','lib-art','lib-media','borrow','return-xili','term','xilirooms','xili-bar','xili-study','xili-group']){
  const item=list.find(p=>p.id===id)
  const site=item.campus==='西丽校区'?'西丽馆通常 09:00–21:00，节假日闭馆':'主馆通常 08:30–22:30，周末和节假日照常开放'
  item.hostHours=site+'。具体服务时段请另行核对。'
  supplement(id,['l85','l9'])
 }
 add('dawn-music','曙光音乐房','活动','曙光书院','','campusVisit','学校报道提到书院音乐房和钢琴。房间位置、乐器借用和可用时段请向书院确认。',{checked,keywords:'琴房 钢琴 练琴 音乐坊',method:'联系书院核实使用办法'})
 for(const [id,name,spot] of [['college','各书院 1 楼',''],['postgrad','天枢 4 号楼 1 楼','dubhe-front']])add('print-'+id,id==='college'?'书院自助打印点':'硕博公寓打印点','办事',name,spot,'book20','学生手册列为打印点。现场机器可用性、收费和纸张规格需另行确认。',{...student,links:['l93'],method:'到终端按提示操作',keywords:'打印 复印 文印 硕博楼'})
 add('cable','宿舍网线领取','办事','天权 1C-1157','quay','book23','手册有免费领取网线的记录，现场供应和发放时间可能调整。',{...student,links:['book46'],method:'办事点核对',keywords:'校园网 有线网络 网线'})
 add('clinic','校医室','生活','天枢 5 号楼 1 楼东北侧','dubhe-front','book40','手册记载的工作日服务时间。出发前请再核对校方当天安排。',{...student,hours:'周一至周五 09:00–12:00、14:00–18:00',links:['book46'],method:'先按原指南核对接诊时间',keywords:'医务室 校医院 门诊 23栋 硕博公寓 医保'})
 for(const [id,area,spot] of [['main','天枢 4 号楼 120 室','dubhe-front'],['xili','D 栋 412 室','']])add('counsel-'+id,id==='main'?'光明心理咨询室':'西丽心理咨询室','生活',area,spot,'book43','公开手册的咨询地点，实际接待以预约通知为准。',{...student,...(id==='xili'?{campus:'西丽校区'}:{}),access:'在校学生',method:'按咨询系统预约',guide:'在「SUAT 拾光社」进入咨询预约，核对校区、时段与地点。',keywords:'心理咨询 心理支持 拾光社'})
 add('aed','AED 点位速查','生活','主校区多栋楼','','book40','记录截至 2026 年 5 月 12 日。设备可能迁移或停用，请以现场标识和工作人员确认为准。',{...student,links:['aedGuide'],points:aedPlaces,method:'现场核对',keywords:'急救 除颤器 AED 自动体外除颤器 '+aedPlaces.flat().join(' ')})
 add('buildings','楼栋用途速查','办事','光明主校区','','book46','按学生手册核对楼号，仅供找路。书院和借用楼宇的使用范围会调整。',{...student,method:'核对现场楼牌和门禁',points:buildings,keywords:'教学楼 楼栋分布 北斗七星 '+buildings.flat().join(' ')})
 for(const [id,n,area,spot,detail] of [['west','3 号门 · 西门','学校正门','gate','常用步行出入口。网约车上车点请核对司机定位。'],['two','2 号门','外卖柜旁','','机动车入口附近另有人行小门。'],['passage','风雨连廊','天枢区至玉衡区','','步行通道，按手册指引请勿骑行。']])add('gate-'+id,n,'生活',area,spot,'book46',detail,{...student,keywords:'出入口 校门 交通 步行',method:'依现场通行规定'})
 add('shop','同学很忙 · 校内便利店','生活','天枢 5 号楼 1 楼 · 八分饱','dining','book46','学生手册的参考营业时段，假期可能有变化。',{...student,hours:'约 07:30–22:30',links:['book42'],keywords:'超市 商店 零食 日用品 生活用品 水果 小卖部',method:'现场购买'})
 for(const p of list){
  if(p.id.startsWith('parcel-'))Object.assign(p,{checked,links:['book46'],method:'按取件通知前往',...(p.name.includes('快递柜')?{hours:'24 小时自助取件'}:{})})
  if(p.id.startsWith('eat-')||p.id==='dawn-书院餐厅')Object.assign(p,{method:'核对企业微信菜单或现场档口'})
  const no=p.id.startsWith('dawn-')?3:p.id.startsWith('pioneer-')?4:/^(yuan|yg)-/.test(p.id)?5:0
  if(no){
   p.access='所属书院管理，跨书院使用须先核实'
   p.area='天权 '+no+' 号楼 · '+p.area
   p.locationSource='book46'
   supplement(p.id,['book46'])
  }
 }
 update('parcel-菜鸟驿站',{area:'开阳 1 号楼 1F-19 · 5 号门对面',hours:'09:30–18:00',detail:'中大件及快递柜满柜转存的包裹可按取件通知到这里领取。'})
 for(const [id,area] of [['eat-dining','天枢 5 号楼 · 八分饱'],['eat-court17','天权 4 号楼 · 先行书院'],['eat-court18','天权 5 号楼 · 袁庚书院'],['dawn-书院餐厅','天权 3 号楼 · 曙光书院']]){
  update(id,{area,window:'手册中的早餐参考时段为 07:00–09:30，其他餐次另查菜单。',checked})
  supplement(id,['book46','book42'])
 }
 update('kaiyang',{...sports,area:'开阳 3 号楼南馆、4 号楼北馆',detail:'手册列出南北馆分区。具体项目见分馆条目。',links:['book46','sportsIndex']})
 update('badminton',{...sports,area:'开阳 3 号楼 · 南馆 1 楼',detail:'学校运动场地盘点列有羽毛球场。'+exact,source:'sportsIndex',evidence:'school',links:['book46','badminton'],keywords:'羽毛球场 体育馆 羽球'})
 update('swim',{...sports,name:'体育馆游泳馆',area:'开阳 4 号楼 · 北馆',detail:'手册将游泳馆标在北馆。学校介绍另提到 50 米恒温泳池，与露天泳池分开查询。',links:['book46','sportsIndex'],keywords:'游泳馆 游泳池 室内泳池 恒温泳池'})
 update('model-football',{...sports,area:'足球场 · 开阳 2 号楼为看台',links:['sportsIndex','footballNews','book46','campusReport'],detail:'学校新闻和场馆盘点均有记录。看台位置来自学生手册。'})
 add('track','400 米跑道','运动','田径场，入口待核','football','sportsIndex','校方简报列有标准跑道。使用时间与赛事安排请先核对。',{...sports,keywords:'运动场 跑步 操场 田径场'})
 for(const [id,name,area] of [['hall-basket','篮球馆','开阳 4 号楼 · 北馆'],['hall-tennis','网球馆','开阳 3 号楼 · 南馆'],['table-tennis','乒乓球馆','开阳 3 号楼 · 南馆']])add(id,name,'运动',area,'north-arch','book46','学生手册列出馆名与楼号。校方场地盘点也有这项运动。',{...student,...sports,links:['sportsIndex'],keywords:name+' 体育馆 室内'})
 for(const id of ['basket','tennis','pickleball','squash','infinity']){
  const p=list.find(p=>p.id==='sport-'+id)
  update(p.id,{...sports,source:'sportsIndex',evidence:'school',links:[...p.links,'campusReport'],detail:'校方场地盘点列有这个项目，入口、场地编号和是否可约需另行确认。'})
 }
 update('sport-infinity',{name:'70 米无边际泳池',keywords:'露天泳池 室外泳池 无边泳池 游泳池',window:'学生手册提到 15:00–21:00 和校园卡登记。开放受天气、季节和最新通知影响。',links:['book46','campusReport']})
 update('sport-pumptrack',sports)
 for(const p of list.filter(p=>p.sports))supplement(p.id,['book17','sportArticle'])
 const updated='2026-12-27'
 // The public guide labels these spaces explicitly. Keep the previous IDs
 // (including historical spelling) so saved bookmarks still point to them.
 const yuan={area:'天权 5 号楼 · 袁庚书院 18 栋',access:'由袁庚书院管理，跨书院使用请先核实',checked:updated,locationSource:'ygArrival'}
 for(const p of list.filter(p=>/^(yuan|yg)-/.test(p.id))){
  update(p.id,yuan)
  supplement(p.id,['ygArrival'])
 }
 update('yg-水贝书屋',{name:'水贝书屋 · 自习室',category:'自习',window:'入住指南标为 24 小时自习室，门禁与假期安排另核。',keywords:'自习 研习 阅读 通宵 24小时 水贝 袁庚',detail:'学习区需保持安静。临时离席请留条，注明离开和预计返回时间。用餐段（7–9、11–13、17–19 时）离席上限为 2 小时，其他时段为 1 小时。',method:'按书院门禁和自习室现场规则使用'})
 supplement('yg-水贝书屋',['ygQuiet'])
 update('yg-雅文艺舍',{name:'雅文奕舍 · 活动室',keywords:'雅文艺舍 雅文奕舍 书院活动 艺术'})
 update('yg-四海书吧',{category:'自习',keywords:'读书室 阅读 书吧 袁庚 自习'})
 update('yuan-共享厨房',{name:'元羹堂 · 共享厨房',method:'多人使用请先核对申请规则',keywords:'共享厨房 元羹堂 做饭 烘焙',guide:'超过 3 人一起使用时，先通过门口二维码或书院公众号申请功能房。使用后清理台面与设备。'})
 supplement('yuan-共享厨房',['ygCook','yuanGuide'])
 update('yuan-宿管值班室',{phone:'0755-88802391',contact:'18 栋值班室',detail:'18 栋值班电话见袁庚书院入住指南。其他楼栋请找本楼值班室。',method:'宿舍报修与入住问题可向值班室咨询'})
 supplement('yuan-宿管值班室',['dormRules'])
 add('yg-laundry','沙河 · 洗衣房','生活',yuan.area,'court18','ygLaundry','洗衣或烘干前，取下机器对应的号码牌夹在自己的桶或盆上。取衣后将号码牌挂回原位。书院建议结束后 30 分钟内取走衣物。',{...yuan,keywords:'袁庚 洗衣机 洗鞋机 烘干机 饮水机 洗衣牌',links:['yuanGuide','ygArrival'],method:'按设备说明操作，可设置取衣提醒'})
 add('yg-gym','袁庚书院健身房','运动',yuan.area,'court18','yuanGuide','入住指南列出健身房并附实景。具体房号和可用时段请在书院确认。',{...yuan,keywords:'健身器械 袁庚 健身室',method:'向书院核对准入方式',links:['ygArrival']})
 add('yg-music','袁韵艺澜 · 音乐坊','活动',yuan.area,'court18','yuanGuide','入住指南列出配有乐器的音乐坊。预约与借用规则请先向书院确认。',{...yuan,keywords:'音乐室 袁庚 琴房 乐器',links:['ygArrival']})
 add('yg-comfort','平安 · 舒心坊','生活',yuan.area,'court18','yuanGuide','入住指南列出的书院空间。心理咨询预约请另按校方指引办理。',{...yuan,keywords:'舒心坊 袁庚 心理咨询室',links:['ygArrival']})
 for(const p of list.filter(p=>p.id.startsWith('yg-')))supplement(p.id,['book46'])
 // A room name, a guide's regular schedule and an active reservation are
 // different facts. Conflicting dates or hours are shown side by side.
 for(const [id,number] of [['eat-dining',23],['dawn-书院餐厅',16],['eat-court17',17],['eat-court18',18]]){
  const p=list.find(v=>v.id===id),breakfast=number===23||number===17
  update(id,{area:p.area+' · '+number+' 栋 1 楼',evidence:'school',source:'ygFood',checked:updated,
   window:(breakfast?'早餐 07:00–09:00，':'')+'午餐 11:00–13:00，晚餐 17:00–19:00',
   detail:'2026 年 5 月入住指南按食堂列出时段。'+(breakfast?'学生手册给出的早餐结束时间为 09:30，两个来源有差异。':'入住指南中书院早餐只标了先行书院，其他书院早餐请另行核实。')+'假期和档口调整请查当天菜单。',menu:breakfast?'three':'two'})
  supplement(id,['book46','book42'])
 }
 update('eat-merak',{area:'天璇楼 1 楼后侧',source:'ygFood',evidence:'school',window:'周一至周六 09:00–18:00',checked:updated,detail:'入住指南中的常规时段。营业与临时调整请核对现场公告。'})
 supplement('eat-merak',['book42'])
 update('shop',{checked:updated,detail:'入住指南列出 23 栋 1 楼便利店，营业时段与学生手册一致。门店名称来自学生手册。'})
 supplement('shop',['ygFood'])
 update('clinic',{checked:updated,detail:'学生手册列出分段接诊时间。2026 年 5 月入住指南列出工作日 09:00–18:00，没有说明午休。接诊时间请先核对校方最新公告。'})
 supplement('clinic',['ygFood'])
 update('parcel-菜鸟驿站',{checked:updated,detail:'取件以物流通知的具体网点为准。手册列出的菜鸟驿站与入住指南提到的天璇楼快递收发点位置不同，请勿混用。'})
 supplement('parcel-菜鸟驿站',['ygFood'])
}
