'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {inventory,project,match,connectorKind,assess}=require('../src/discovery')
const {generate,template,prepare}=require('../src/generate')
const {rows,stringify}=require('../src/schematic')
const {planFor,preview}=require('../src/multipin')
const {verifyBoard}=require('../src/pcb')
const fp=require('../src/footprints')
const warn={type:'warn',rule:'ATTRMATCHCODE',primitives:[{designator:'J1'}]}
function fixture(names=['GND','IO7','IO9','VCC']){
 const f=fp.extract(template(4).pcb)[0]
 const g={uuid:'abcdef0000000000',source:f.source.replaceAll(f.uuid,'abcdef0000000000')}
 const parts=rows(g.source)
 for(const [h,v] of parts)if(h.type==='PAD'){
  v.centerX=150+v.centerY
  v.centerY=0
  v.hole.width=v.hole.height=34
 }
 g.source=stringify(parts)
 const component=(ref,names,f,kind)=>({props:{Designator:ref,Footprint:f.uuid,FootprintName:kind},
  pinInfoMap:Object.fromEntries(names.map((net,i)=>[String(i+1),{net}]))})
 const net={components:{a:component('J1',names,f,'HDR-F'),b:component('J2',[...names].reverse(),g,'POGO')}}
 const boards=[{...project(inventory(net)),native:true,drc:false,violations:[warn],footprints:[f,g]}]
 return {boards,pairs:match(boards)}
}
test('connector families and exact GPIO aliases preserve unrelated prefixes',()=>{
 assert.deepEqual(['HDR-TH_6P-F','HEADER','POGO','FFC'].map(connectorKind),['排母','排针','磁吸','FPC / FFC'])
 const c=fixture(['IO7','GPIO_7','SUB_GPIO7','GPIO17']).boards[0].connectors[0]
 assert.deepEqual(c.pins.map(p=>p.role),['GPIO7','GPIO7',null,'GPIO17'])
})
test('source diagnostics distinguish target warnings and blocking electrical errors',()=>{
 const b=fixture().boards[0],check=()=>assess([b],...b.connectors)
 assert.match(check().details[0].scope,/J1/)
 assert.equal(check().blocked,false)
 for(const v of [[],undefined,[{...warn,type:'error'}],[{...warn,rule:'GLOBALNETSHORTED'}],[{}]]){
  b.violations=v
  assert.ok(check().blocked)
 }
})
test('native geometry, rotation, routing, previews and review-only export gate',async()=>{
 const r=fixture(),{plan,graph,board}=prepare(r,0)
 assert.ok(plan.testOnly&&board.ok)
 assert.deepEqual(plan.footprints.map(f=>f.pads[0].hole),[40,34])
 assert.equal(plan.footprints[1].angle,270)
 for(const text of [graph.pcb,graph.page])assert.deepEqual(fp.extract(text).map(f=>f.uuid),plan.footprints.map(f=>f.uuid))
 assert.match(fp.preview(plan.footprints[0]),/<ellipse/)
 assert.match(preview(plan),/TEST ONLY/)
 assert.doesNotMatch(preview(plan,2),/#ff9c61/)
 assert.notEqual(preview(plan,1),preview(plan,1,plan.paths[0].net))
 assert.throws(()=>verifyBoard(plan,graph.pcb.replace('"width":34','"width":31')))
 await assert.rejects(generate(r,0,false,true),/Gerber/)
})
test('unknown supply never crosses boards or bypasses missing diagnostics',()=>{
 const r=fixture(),b=r.boards[0]
 b.drc=undefined
 assert.throws(()=>planFor(r,0))
 b.drc=true
 r.boards.push(structuredClone(b))
 assert.throws(()=>planFor(r,0))
})
test('missing library, conflicting IDs and extra FPC tab cannot silently use headers',()=>{
 const r=fixture(),b=r.boards[0],parts=b.footprints
 b.footprints=[]
 assert.throws(()=>planFor(r,0),/封装/)
 b.footprints=parts.slice(0,1)
 assert.throws(()=>planFor(r,0),/另一端/)
 b.footprints=[...parts,{...parts[0],source:'other'}]
 assert.throws(()=>planFor(r,0),/不同版本/)
 b.footprints=parts
 const src=rows(parts[1].source)
 src.push(src.find(([h])=>h.type==='PAD'))
 parts[1].source=stringify(src)
 assert.throws(()=>planFor(r,0),/附加/)
})
test('straight single-row top SMD lands retain layer and no drill',()=>{
 const r=fixture(),b=r.boards[0],f=b.footprints[1]
 b.connectors[1].kind='FPC / FFC'
 const src=rows(f.source)
 for(const [h,p] of src)if(h.type==='PAD'){p.layerId=1;p.hole=null}
 f.source=stringify(src)
 const {plan,board}=prepare(r,0)
 assert.ok(board.ok)
 assert.ok(plan.footprints[1].pads.every(p=>p.layer===1&&!p.hole))
})
