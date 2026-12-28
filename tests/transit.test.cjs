const {test}=require('node:test'),assert=require('node:assert/strict')
const transit=require('../public/data/transit.json')
test('B929 往返站序独立，途经同名站保留公示次序',()=>{
 const {B929}=transit.routes,[out,back]=B929.trips
 assert.equal(B929.row,'118')
 assert.equal(out.stops.length,14);assert.equal(back.stops.length,9)
 assert.equal(out.stops[0],'深理工西门');assert.equal(back.stops[0],'深理工明珠校区')
 assert.equal(out.stops.at(-1),back.stops[0]);assert.equal(back.stops.at(-1),out.stops[0])
 assert.equal(out.stops.filter(x=>x==='卫光生命科学园').length,2)
})
test('M176 仅往前海大厦方向明确记录西丽校区，首末班按始发方向区分',()=>{
 const {M176}=transit.routes,[out,back]=M176.trips
 assert.equal(M176.row,'160')
 assert.equal(out.stops[1],'深理工西丽校区')
 assert(out.stops.indexOf('西丽湖地铁站')>1)
 assert(!back.stops.includes('深理工西丽校区'))
 assert.deepEqual([out.last,back.last],['21:00','22:00'])
 assert.equal(new URL(transit.brief).hostname,'jtys.sz.gov.cn')
})
