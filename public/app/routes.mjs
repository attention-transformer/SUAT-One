import {map,spotById,building,landmarks,flat,guessSpot,matches} from './data.mjs'
const {scale,lines,spots}=map
const d2=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])*scale
const d3=(a,b)=>Math.hypot(d2(a,b),a[2]-b[2])
let compiled
function network(){
 if(compiled)return compiled
 const nodes=[],adj=[],buckets=new Map(),nameMap=new Map()
 const link=(a,b,join=false)=>{
   const distance=d3(nodes[a].p,nodes[b].p)
   if(!Number.isFinite(distance))return
   adj[a].push([b,distance,join]);adj[b].push([a,distance,join])
 }
 // Connect only near-coincident trail samples at compatible elevations.
 // Avoid joining parallel floors, inferring indoor doors, or bridging separate model islands.
 for(const l of lines){
  let prev=null
  const covered=/连廊|外廊|架空|廊下|木廊|白棚|弧廊|玻璃廊/.test(l.title)
  const stairs=/阶|侧梯|上后排|斜梯|西梯/.test(l.title)
  for(const p of l.points){
    if(prev!==null&&d3(p,nodes[prev].p)<.015)continue
    const i=nodes.length
    nodes.push({p,l,covered,stairs});adj.push([])
    if(prev!==null&&d3(p,nodes[prev].p)<15)link(i,prev)
    const x=Math.floor(p[0]*scale/3),y=Math.floor(p[1]*scale/3)
    for(let a=x-1;a<=x+1;a++)for(let b=y-1;b<=y+1;b++){
      for(const j of buckets.get(a+','+b)||[]){
        const n=nodes[j]
        if(n.l===l||Math.abs(p[2]-n.p[2])>.85)continue
        if(d2(p,n.p)<=1.6)link(i,j,true)
      }
    }
    const cell=x+','+y
    if(!buckets.has(cell))buckets.set(cell,[])
    buckets.get(cell).push(i);prev=i
  }
 }
 function nearest(s){
   if(!s)return
   if(nameMap.has(s.id))return nameMap.get(s.id)
   let distance=Infinity,index=-1
   for(let i=0;i<nodes.length;i++){
    const n=nodes[i],d=d2(s.xy,n.p)+(s.view===n.l.id?0:.35)
    if(d<distance){distance=d;index=i}
   }
   const result={index,meters:d2(s.xy,nodes[index].p)}
   nameMap.set(s.id,result)
   return result
 }
 compiled={nodes,adj,nearest}
 return compiled
}
class Heap{
 values=[]
 push(c,i){
  let n=this.values.length
  const v=this.values;v.push([c,i])
  while(n>0){const p=(n-1)>>1;if(v[p][0]<=c)break;v[n]=v[p];n=p}
  v[n]=[c,i]
 }
 pop(){
  const v=this.values,head=v[0],last=v.pop()
  if(v.length){
   let p=0
   while(p*2+1<v.length){
     let n=p*2+1
     if(n+1<v.length&&v[n+1][0]<v[n][0])n++
     if(last[0]<=v[n][0])break
     v[p]=v[n];p=n
   }
   v[p]=last
  }
  return head
 }
}
const cache=new Map()
export function plan(from,to,mode='short'){
 const source=spotById[from],target=spotById[to]
 if(!source||!target)return {error:'请从地点列表选择起点与终点。'}
 if(from===to)return {error:'起点与终点相同，请换一个地点。'}
 const key=[from,to,mode].join('|')
 if(cache.has(key))return cache.get(key)
 const {nodes,adj,nearest}=network()
 const start=nearest(source),end=nearest(target)
 if(start.meters>8||end.meters>8)return {error:'所选视点离已建步道较远。请改选附近的门前或路口。'}
 const heap=new Heap(),cost=new Float64Array(nodes.length).fill(Infinity),prev=new Int32Array(nodes.length).fill(-1)
 cost[start.index]=0;heap.push(0,start.index)
 while(heap.values.length){
  const [current,i]=heap.pop()
  if(current>cost[i])continue
  if(i===end.index)break
  for(const [j,length,join] of adj[i]){
    const penalty=mode==='rain'&&!nodes[j].covered?1.72:mode==='steps'&&nodes[j].stairs?3.4:1
    const next=current+length*penalty+(join?.25:0)
    if(next<cost[j]){
      cost[j]=next;prev[j]=i;heap.push(next,j)
    }
  }
 }
 if(!Number.isFinite(cost[end.index]))return {error:'这两个位置之间还没有连续的模型步道。可分别进入三维查看，不补画未经核对的通路。'}
 const path=[]
 for(let j=end.index;j>=0;j=prev[j])path.push(nodes[j])
 path.reverse()
 const segments=[]
 let length=0,links=0
 for(let k=1;k<path.length;k++){
  const a=path[k-1],b=path[k],dist=d3(a.p,b.p)
  length+=dist
  if(a.l!==b.l)links++
  if(!segments.length||segments.at(-1).line!==b.l.id)segments.push({line:b.l.id,title:b.l.title,metres:0,covered:b.covered,stairs:b.stairs,xy:b.p})
  segments.at(-1).metres+=dist
 }
 const steps=segments.filter(s=>s.metres>=3).map(s=>{
    const ordered=spots.filter(p=>p.view===s.line).map(p=>[p,d2(s.xy,p.xy)]).sort((a,b)=>a[1]-b[1])
    return {...s,stop:ordered[0]?.[1]<55?ordered[0][0].id:''}
 })
 const result={points:path.map(n=>n.p.slice(0,2)),length:Math.round(length),steps,links,offset:Math.round(start.meters+end.meters)}
 if(cache.size>40)cache.clear()
 cache.set(key,result)
 return result
}
export function closestSpot(xy,max=Infinity){
 let best=null
 for(const s of spots){const d=d2(s.xy,xy);if(d<max){max=d;best=s}}
 return best
}
export function near(sp,r=85){
 return landmarks.map(l=>({...l,dist:Math.round(d2(spotById[l.id].xy,sp.xy))})).filter(t=>t.id!==sp.id&&t.id!=='panorama'&&t.dist<=r).sort((a,b)=>a.dist-b.dist)
}
export function findSpots(q='',group=0){
 const pattern=flat(q),initial=guessSpot(q)
 const choices=new Set(landmarks.filter(s=>matches(q,s.name,s.aliases)).map(s=>s.id))
 const results=spots.filter(s=>(!group||group===s.group)&&(!pattern||choices.has(s.id)||s.id===initial||matches(q,s.label,s.stop,s.short,s.id,map.categories[s.group])))
 const score=s=>s.id===initial?-5:choices.has(s.id)?-3:s.main?-1:0
 return results.sort((a,b)=>score(a)-score(b))
}
