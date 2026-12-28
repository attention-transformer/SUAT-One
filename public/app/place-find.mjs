import {places,placeById,evidence,flat} from './data.mjs'
import {today,validDate,offset} from './domain.mjs'
const library=p=>/图书馆|主图|西丽馆/.test(p.area+p.name)
export function facilityNotices(p,feed,day=today()){
 if(!p||p.evidence==='model')return []
 return feed.filter(n=>{
  if(!validDate(n.date)||offset(day,n.date)<0||offset(day,n.date)>45||!/开放时间|开馆|闭馆|闭园|维修|暂停|延长|停业|恢复|调整|停水|临时|入馆|场地预约/.test(n.title))return false
  if(library(p)){
   if(n.source!=='l9'&&!/图书馆|主图|西丽馆|明珠馆/.test(n.title))return false
   const main=/主校区|主图|主馆|光明校区/.test(n.title),xili=/西丽/.test(n.title),mingzhu=/明珠/.test(n.title)
   if(!main&&!xili&&!mingzhu)return !p.availability
   return p.campus==='西丽校区'?xili:p.campus==='明珠校区'?mingzhu:main
  }
  if(p.sports)return /体适能|体育场|运动场地|体育馆|泳池|球馆|球场|田径场/.test(n.title)
  if(p.category==='餐饮')return /食堂|餐饮|餐厅/.test(n.title)
  return n.title.includes(p.name)
 }).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,3)
}
const key=s=>flat(s).replace(/号楼|号馆|座|栋|·/g,'')
const aliasRules=[
 [/明珠(?:校区)?(?:图书馆|馆|讨论间|阅览室)|图书馆.*明珠|明珠.*借书/,'mingzhu'],
 [/袁庚.*(?:洗衣|烘干|洗鞋)|沙河洗衣/,'yg-laundry'],[/袁庚.*健身/,'yg-gym'],
 [/袁庚.*(?:自习|水贝)|水贝书屋|(?:通宵|24小时|24h).*自习/i,'yg-水贝书屋'],
 [/元羹堂|袁庚.*(?:厨房|做饭)/,'yuan-共享厨房'],[/袁庚.*(?:音乐|琴房)|袁韵艺澜/,'yg-music'],
 [/袁庚.*(?:宿管|值班室)|18栋值班/,'yuan-宿管值班室'],[/袁庚.*舒心坊/,'yg-comfort'],
 [/曙光.*(?:练琴|音乐|琴房)|(?:钢琴|练琴|音乐房).*曙光/,'dawn-music'],
 [/六艺坊|演艺工作坊/,'lib-stage'],[/五典坊|传媒工作坊/,'lib-media'],[/九如坊|陶艺|艺术疗愈工作坊/,'lib-art'],
 [/西丽.*(?:讨论间|讨论室|研讨间|静音舱)/,'xilirooms'],[/西丽.*(?:借书|还书|借还书)/,'return-xili'],[/西丽馆|西丽(?:校区)?图书馆/,'xili'],
 [/aed|体外除颤|除颤仪/i,'aed'],[/医务室|校医室|校医院在哪/,'clinic'],[/心理咨询|拾光社/,'counsel-main'],
 [/超市|小卖部|同学很忙|便利店/,'shop'],[/网线/,'cable'],[/菜鸟|驿站/,'parcel-菜鸟驿站'],
 [/外卖柜|外卖桌/,'parcel-外卖柜和取餐桌'],[/羽毛球|羽球/,'badminton'],[/乒乓球/,'table-tennis'],
 [/网球馆|室内网球/,'hall-tennis'],[/篮球馆|室内篮球/,'hall-basket'],[/篮球场/,'sport-basket'],
 [/无边|露天泳|室外泳/,'sport-infinity'],[/游泳馆|恒温泳|室内泳/,'swim'],[/匹克球/,'sport-pickleball'],[/壁球/,'sport-squash'],
 [/跑道|田径场|跑步/,'track'],[/足球场/,'model-football'],[/风雨连廊/,'gate-passage'],
 [/硕博.*打印|天枢4.*打印/,'print-postgrad'],[/书院.*打印|宿舍.*打印/,'print-college'],
 [/主图服务台|图书馆.{0,4}电话/,'lib-desk'],[/八分饱/,'eat-dining'],[/天璇.*咖啡/,'eat-merak'],
 [/曙光.*咖啡/,'eat-dawn'],[/先行.*食堂/,'eat-court17'],[/袁庚.*食堂/,'eat-court18'],[/曙光.*(?:食堂|餐厅)/,'dawn-书院餐厅']
]
export function directPlace(q){
 const text=key(q)
 let id=aliasRules.find(([regex])=>regex.test(text))?.[1]
 if(id==='counsel-main'&&/西丽/.test(text))id='counsel-xili'
 const p=placeById[id]
 if(p?.campus==='光明主校区'&&/西丽|明珠/.test(text))return null
 if(p?.id==='yg-水贝书屋'&&/曙光|神舟|先行|奋斗者/.test(text))return null
 if(p)return p
 return places.filter(f=>f.evidence!=='model'&&key(f.name).length>=4&&text.includes(key(f.name))&&(!text.includes('西丽')||f.campus==='西丽校区')&&(!text.includes('明珠')||f.campus==='明珠校区')).sort((a,b)=>b.name.length-a.name.length)[0]
}
export const placeMode=(p,kind)=>{
 if(kind==='hours')return !!(p.hours||p.window)
 if(kind==='book')return !!(p.sports||p.booking||p.id==='xilirooms')
 if(kind==='phone')return !!p.phone
 return true
}
export function scorePlace(q,p,direct=directPlace(q)){
 if(!q?.trim())return 1
 const name=key(p.name),where=key(p.area),words=key([p.name,p.area,p.campus,p.keywords,p.detail,p.category,p.guide,p.access,p.hours,p.window,p.availability,p.method,p.points?.flat().join(' '),evidence[p.evidence]].join(' '))
 const query=q.trim().replace(/(?:请问|在哪里|怎么走|在哪儿|哪里有|怎么去|几号楼|几点开门|几点关门|几点开|几点关|什么时候开|怎么样|开放时间|怎么预约|如何预约|在哪|[？?])/g,'')
 const parts=query.split(/\s+/).map(key).filter(Boolean)
 if(direct?.id===p.id&&!/\s/.test(q.trim()))return 12
 if(!parts.length||!parts.every(s=>words.includes(s)))return 0
 return parts.reduce((n,s)=>n+(name===s?10:name.includes(s)?7:where.includes(s)?5:p.points?1:3),0)
}
