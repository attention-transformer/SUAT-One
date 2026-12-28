'use strict'
const {parseDocument,DomUtils:D}=require('htmlparser2')
const {norm,validDate}=require('./feeds.cjs')

// Event date comes from the directory. Only accept a time tied to the same full
// date in the public notice. Avoid the posting timestamp and meeting credentials.
function lectureDetails(item,html){
 if(!item.event||item.source!=='siatlecture'||!/^https:\/\/www\.siat\.ac\.cn\/yxsh\/jzxx\/20\d{4}\/t20\d{6}_\d+\.html$/.test(item.url))return {}
 const root=parseDocument(html)
 const fragments=D.findAll(e=>['p','h4','h3'].includes(e.name),root.children).map(p=>norm(D.textContent(p)))
 const full=norm(D.textContent(D.findOne(e=>e.name==='body',root.children)||root))
 const result={}
 const posted=full.match(/发布时间\s*:\s*(20\d\d)-(\d\d)-(\d\d)/)
 if(posted&&validDate(...posted.slice(1)))result.date=posted.slice(1).join('-')
 for(const s of fragments){
   const m=s.match(/(20\d\d)[年.-]\s*(\d{1,2})[月.-]\s*(\d{1,2})日?\s*(?:\([^)]{1,10}\))?\s*(?:上午|下午|晚上)?\s*(\d{1,2}):([0-5]\d)\s*[-–~—至]\s*(\d{1,2}):([0-5]\d)/)
   if(!m||validDate(...m.slice(1,4))!==item.event||/原定|延期|取消|改期/.test(s))continue
   const start=m[4].padStart(2,'0')+':'+m[5],end=m[6].padStart(2,'0')+':'+m[7]
   if(end<=start||end>'23:59'||/下午|晚上/.test(m[0])&&start<'12:00')continue
   result.time=start;result.end=end
   const tail=s.slice(m.index+m[0].length)
   const room=tail.match(/^\s*(?:在|于)\s*(?:深圳先进院\s*)?([a-z]\s*\d{1,4}(?:-\d{1,3})?|[一二三四五六七八九十\d]+楼)\s*(报告厅|会议室|教室)/i)
   if(room)result.location='深圳先进院 '+room[1]+' '+room[2]
   break
 }
 return result
}
module.exports={lectureDetails}
