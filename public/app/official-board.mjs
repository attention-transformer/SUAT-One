const official=(link,domain)=>{
 try{const u=new URL(link);return u.protocol==='https:'&&u.hostname===domain&&!u.username&&!u.password&&!u.port}catch{return false}
}
const stamp=t=>new Date(t+8*3600000).toISOString().slice(11,16)
const ageLimit=41000
const compact=s=>String(s??'').replace(/\s+/g,'')
const routeName=line=>'深理工校园巴士'+line.id+'线（'+line.code+'/定制巴士'+line.number+'号）'
function urlFor(line,index){
 const link=line.links?.[index]
 return link?line.board.split('#')[0]+link:line.board
}
function matchesBoard(doc,line,index){
 return !!doc&&official(doc.url,doc.source==='jtzs'?'jtzsweb.jtys.sz.gov.cn':'web.chelaile.net.cn')&&compact(doc.title)===routeName(line)&&
  doc.active===index&&Array.isArray(doc.stops)&&doc.stops.length===line.stops.length&&
  doc.stops.every((v,i)=>compact(v)===(i+1)+'深理工'+line.stops[i])
}
function terminalSelected(doc,line,index){
 const last=line.stops.length-1
 return index===0&&line.stops[last]===line.stops[0]&&matchesBoard(doc,line,last)
}
function parseBoard(doc,line,index,at=Date.now()){
 if(!matchesBoard(doc,line,index))return null
 const lead=doc.source==='jtzs'?String(doc.body):String(doc.body).split('同站线路')[0].split('等事宜').at(-1)
 const text=lead.replace(/发车时间预测|到站时间预测/g,'').replace(/^[\s。·]+/,'').trim()
 if(text.length>320||/失败|网络异常|请稍后|验证码|正在加载|校验|下载APP/.test(text))return null
 const entries=text.split(/[\n\r]+/).map(compact).filter(Boolean)
 const last=entries.find(t=>/^上一班.{0,20}(?:过站|发车|驶离)$/.test(t))||''
 const useful=entries.filter(t=>!t.includes('上一班')&&!t.includes('票价')&&!t.includes('客服')&&!t.includes('班次')&&!t.includes('首班')&&(!t.includes('末班')||t.includes('末班已过'))&&!t.includes('建议')&&!t.includes('深理工校园巴士'))
 const clean=useful.join(' ')
 const row={line:line.id,index,station:line.stops[index],source:doc.source==='jtzs'?'jtzs':'chelaile',at,expires:at+ageLimit,state:'',message:'',previous:last}
 if(/暂停运营|暂停服务|停运|尚未运营|已收车|末班已过|已停驶|非运营时间|未发车|等待发车|暂无车辆|暂无实时|暂无到站|暂无发车|未到发车/.test(clean)){
  row.state=/等待发车|未发车|未到发车/.test(clean)?'waiting':/收车|停运|暂停|末班已过|非运营|停驶/.test(clean)?'closed':'empty'
  row.message=(useful.find(s=>/停运|收车|暂停|运营|末班|停驶|发车|暂无/.test(s))||'').replace(/[.。…]+$/,'').slice(0,42)
  return row
 }
 const snapshot=clean.replace(/\s+/g,'')
 const near=snapshot.match(/即将到站|车辆进站|正在进站|已到站|即将进站|正在本站/)
 const stops=snapshot.match(/(?:还有|距|剩|约)?(\d{1,2})站(?!台)/)
 const eta=snapshot.match(/(?:约|还有|剩余|预计|需)?([0-9]{1,3})(?:分钟|分)(?!前)/)
 const distance=snapshot.match(/(\d+(?:\.\d+)?)(公里|千米|米|km|m)(?![a-z])/i)
 const clock=snapshot.match(/(?:预计|约|将于|到站|^)([01]?\d|2[0-3]):([0-5]\d)(?:到站|到达|抵达)/)
 if((eta&&+eta[1]>180)||(stops&&+stops[1]>=line.stops.length))return null
 if(!near&&!stops&&!eta&&!clock&&!distance)return null
 row.state=near?'near':'arrival'
 row.message=near?.[0]||''
 if(stops)row.stops=Number(stops[1])
 if(eta)row.minutes=Number(eta[1])
 if(distance)row.distance=distance[1]+distance[2]
 if(clock)row.clock=clock[1].padStart(2,'0')+':'+clock[2]
 else if(eta){row.clock=stamp(at+row.minutes*60000);row.estimated=true}
 return row
}
export {parseBoard,matchesBoard,terminalSelected,routeName,urlFor,ageLimit}
// Arrival reminders never count down by themselves. A new, verified rider
// display must still report an imminent vehicle for the selected stop.
export function nearArrival(board,preference,now=Date.now()){
 if(!board||!['jtzs','chelaile'].includes(board.source)||!['near','arrival'].includes(board.state)||
    !Number.isFinite(board.at)||!Number.isFinite(board.expires)||board.at>now+2000||
    now-board.at>ageLimit||board.expires<=now||board.expires>board.at+ageLimit)return false
 if(!['1','3','5','stop'].includes(preference))return false
 if(board.state==='near')return true
 if(preference==='stop')return Number.isInteger(board.stops)&&board.stops>=0&&board.stops<=1
 return Number.isInteger(board.minutes)&&board.minutes>=0&&board.minutes<=Number(preference)
}
