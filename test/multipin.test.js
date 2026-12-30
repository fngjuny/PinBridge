'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {inventory,project,match}=require('../src/discovery')
const {prepare}=require('../src/generate')
const {planFor,verify,templateNet,describe}=require('../src/multipin')
const sample=require('../evidence/scan.json')
function synth(n){
 const labels=Array.from({length:n},(_,i)=>'DATA'+i)
 const boards=['A','B'].map((name,i)=>{
  const nets=i?[...labels].reverse():labels
  const pinInfoMap=Object.fromEntries(nets.map((net,j)=>[j+1,{net,name:'P'+(j+1)}]))
  return {name,...project(inventory({components:{port:{props:{Designator:'J'+(i+1),Name:'HEADER'},pinInfoMap}}}))}
 })
 return {boards,pairs:match(boards)}
}
test('all 39 header sizes reverse each pin in natural order, with independent schematics',()=>{
 for(let n=2;n<=40;n++){
  const report=synth(n)
  const {plan,graph,check}=prepare(report,0)
  assert.equal(check.ok,true)
  assert.equal(plan.size,n)
  assert.deepEqual(plan.paths.map(p=>p.output),Array.from({length:n},(_,i)=>n-i))
  const {verifyBoard}=require('../src/pcb')
  const board=verifyBoard(plan,graph.pcb)
  assert.equal(board.pads,2*n)
  assert.equal(board.vias,n===2?0:2*n)
  assert.notEqual(graph.marker,prepare(report,0).graph.marker)
  assert.equal(verify(plan,templateNet(graph.page,n)).ok,true)
 }
 assert.throws(()=>prepare(synth(41),0),/2–40/)
})
test('EDA readback matches both example boards and synthetic reverse headers',()=>{
 for(const n of [2,6,8,20,40]){
  const dir=path.join(__dirname,'../evidence/multi',n+'pin')
  const read=file=>JSON.parse(fs.readFileSync(path.join(dir,file),'utf8'))
  const report=[6,8].includes(n)?sample:synth(n)
  const plan=planFor(report,report.pairs.findIndex(p=>p.count===n&&p.status==='CANDIDATE'))
  assert.equal(read('result.json').check.drc,true)
  assert.deepEqual(verify(plan,read('adapter.enet')).issues,[])
  if(n===8)assert.deepEqual(plan.paths.map(p=>p.output),[1,2,4,3,6,5,8,7])
  if(n===6)assert.deepEqual(plan.paths.map(p=>p.output),[2,1,4,3,6,5])
 }
})
test('no generation from uncertain, changed or unsafe mapping',()=>{
 for(const change of [
  r=>r.boards[0].drc=false,
  r=>r.pairs[0].rows[0].to='1',
  r=>r.pairs[0].status='REVIEW',
  r=>r.boards[0].connectors[0].pins.pop(),
  r=>r.boards[1].connectors[0].pins[0].role='NC',
  r=>r.boards[0].connectors[0].pins[0].net='DATA1',
  r=>r.boards[1].connectors[0].pins[0].source='AI 推断',
  r=>r.boards[0].connectors[0].pins[0].role='DATA1',
  r=>r.boards.forEach((b,i)=>Object.assign(b.connectors[0].pins[0],{role:'POWER',voltage:i?3.3:5}))
 ]){
  const r=synth(8)
  change(r)
  assert.throws(()=>prepare(r,0))
  assert.ok(describe(r).pairs[0].build.reason)
 }
})
test('alpha pads retain original references in natural order',()=>{
 const r=synth(3)
 r.boards[0].connectors[0].pins.forEach((p,i)=>p.num=['A10','A2','A1'][i])
 r.pairs=match(r.boards)
 const {plan}=prepare(r,0)
 assert.deepEqual(plan.paths.map(p=>[p.from,p.input,p.output]),[['A1',1,1],['A2',2,2],['A10',3,3]])
})
test('readback fails on open pin, short, swaps, extra parts and duplicate outputs',()=>{
 const {plan,graph}=prepare(synth(6),0)
 for(const change of [pins=>delete pins[2],pins=>pins[1].net=pins[2].net,
  pins=>{[pins[1],pins[2]]=[pins[2],pins[1]]},(_,net)=>net.components.J3={props:{Designator:'J3'},pinInfoMap:{}}]){
  const net=templateNet(graph.page,6)
  change(net.components.J2.pinInfoMap,net)
  assert.equal(verify(plan,net).ok,false)
 }
 plan.paths[0].output=plan.paths[1].output
 assert.throws(()=>verify(plan,templateNet(graph.page,6)),/映射/)
})
