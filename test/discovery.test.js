'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {inventory,project,match}=require('../src/discovery')
const {discover}=require('../src/scan')
const {handleScan}=require('../src/scan-server')
const {Readable}=require('node:stream')
const files=['mainboard','expansion'].map(s=>path.resolve(__dirname,'../examples',s,s+'.enet'))
const recorded=require('../evidence/scan.json')
function part(ref,nets,label='socket'){
 return {props:{Designator:ref,Name:label},pinInfoMap:Object.fromEntries(nets.map((net,i)=>[String(i+1),{net,name:'P'+(i+1)}]))}
}
const list=(...components)=>inventory({components})
const board=(...components)=>project(list(...components))
test('all six connectors in exported whole schematics and complete permutations',async()=>{
 const r=await discover(files,'rules')
 assert.deepEqual(r.boards.map(b=>b.connectors.map(c=>c.ref)),[['J1','P2','CN3'],['CN8','J9','P10']])
 assert.equal(r.pairs.length,9)
 assert.deepEqual(r.pairs[0].rows.map(p=>p.to),['1','2','4','3','6','5','8','7'])
 assert.deepEqual(r.pairs[1].rows.map(p=>p.to),['2','1','4','3','6','5'])
 assert.deepEqual(r.pairs.filter(p=>p.status==='CANDIDATE').map(p=>p.right),['CN8','J9'])
 assert.equal(r.pairs.find(p=>p.left==='CN3'&&p.right==='P10').status,'BLOCK')
 assert.equal(r.boards[0].connectors[0].pins[2].peers[0].name,'SDA')
 assert(recorded.boards.every(b=>b.drc&&b.pages===1))
 assert.deepEqual(recorded.pairs.map(p=>p.rows),r.pairs.map(p=>p.rows))
})
test('one project does not pair with itself or count both directions',async()=>{
 const r=await discover([files[0]],'rules')
 assert.equal(r.pairs.length,3)
 assert(r.pairs.every(p=>p.left!==p.right))
})
test('no forced assignment for duplicated grounds, unknowns or NCs',()=>{
 const a=board(part('J1',['GND','GND','TX','IO_A','NC']))
 const b=board(part('J2',['GND','GND','RX','NC']))
 const p=match([a,b])[0]
 assert.deepEqual(p.rows.map(x=>x.to),[null,null,'3',null,null])
 assert.equal(p.status,'PARTIAL')
 assert.deepEqual(p.unmatched,['1','2'])
})
test('ambiguous pairs are retained as alternatives, not allocated twice',()=>{
 const r=match([board(part('J1',['SDA','SCL'])),board(part('J2',['SCL','SDA']),part('J3',['SDA','SCL']))])
 assert.equal(r.length,2)
 assert(r.every(p=>p.status==='REVIEW'&&p.issues.some(i=>i.includes('同分'))))
})
test('model may identify unknown connectors but cannot invent pins or override nets',()=>{
 const b=project(list(part('ZZ1',['SDA','IO_Q'],'unknown'),part('X1',['GND'],'CRYSTAL')),{
  connectors:[{ref:'ZZ1',reason:'端口'},{ref:'ZZ2',reason:'假设'},{ref:'X1',reason:'错误'}],
  pins:[{ref:'ZZ1',pin:'1',role:'GND'},{ref:'ZZ1',pin:'2',role:'TX'},{ref:'ZZ1',pin:'99',role:'RX'}]
 })
 assert.equal(b.connectors.length,1)
 assert.equal(b.warnings.length,3)
 assert.equal(b.connectors[0].pins[0].role,null)
 assert.equal(b.connectors[0].pins[1].source,'AI 推断')
 assert.equal(b.connectors[0].pins.length,2)
})
test('20-pin headers and alphanumeric pins are scanned without permutations',()=>{
 const c=part('CN7',Array.from({length:20},(_,i)=>'GPIO'+i))
 c.pinInfoMap.A1={name:'SDA',net:'IO_A'};delete c.pinInfoMap[1]
 const r=match([board(c),board(part('P1',['SDA']))])[0]
 assert.equal(r.rows.length,20)
 assert.equal(r.rows.find(x=>x.from==='A1').to,'1')
})
test('do not accept arbitrary local paths in browser scan requests',async()=>{
 const req=Readable.from([JSON.stringify({mode:'net',engine:'rules',inputs:[files[0]]})])
 await assert.rejects(handleScan(req),/来源/)
})
test('saved AI output can be replayed from both parsed design inventories',()=>{
 const plan=recorded.model.plan
 for(let i=0;i<2;i++){
  const advice=Object.fromEntries(['connectors','pins'].map(k=>[k,plan[k].filter(p=>p.board==='AB'[i])]))
  const r=project(inventory(JSON.parse(fs.readFileSync(files[i],'utf8'))),advice)
  // Replay the original snapshot schema. New field values are checked against the input.
  assert.deepEqual(r.connectors.map(({kind,footprintId,...rest})=>rest),recorded.boards[i].connectors)
  for(const c of r.connectors){
   assert.ok(c.kind)
   assert.equal(c.footprintId,inventory(JSON.parse(fs.readFileSync(files[i],'utf8'))).find(p=>p.ref===c.ref).footprintId)
  }
 }
})
