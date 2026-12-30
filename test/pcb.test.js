'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {prepare}=require('../src/generate')
const {verifyBoard,checkCopper}=require('../src/pcb')
const {points,evaluate,simulate}=require('../src/meter')
const {rows,stringify}=require('../src/schematic')
const sample=require('../evidence/scan.json')
const index=sample.pairs.findIndex(p=>p.left==='P2'&&p.right==='J9')
const {plan,graph,board}=prepare(sample,index)

test('PCB is linked to this project and catches missing or changed copper',()=>{
 assert.equal(board.pads,12)
 assert.equal(board.tracks,18)
 assert.equal(board.drc,null)
 assert.equal(Object.keys(JSON.parse(graph.marker).profile.pcbs)[0],plan.boardId)
 assert.throws(()=>verifyBoard(prepare(sample,index).plan,graph.pcb),/编号/)
 for(const [type,field,value,reason] of [
  ['PAD_NET','padNet','ERR',/焊盘/],['LINE','width',1,/走线/],
  ['COMPONENT','angle',0,/角度/],['PAD','plated',false,/孔径/]
 ]){
  const data=rows(graph.pcb)
  data.find(([h,v])=>h.type===type&&(type!=='LINE'||v.layerId===1))[1][field]=value
  assert.throws(()=>verifyBoard(plan,stringify(data)),reason)
 }
 const data=rows(graph.pcb)
 data.splice(data.findIndex(([h,v])=>h.type==='LINE'&&v.layerId===1),1)
 assert.throws(()=>verifyBoard(plan,stringify(data)),/走线 缺失/)
})

test('EDA sample copper matches generated pin mapping, missing tracks fail',()=>{
 for(const n of [6,8]){
  const dir='../evidence/pcb/'+n+'pin/'
  const routes=require(dir+'routes.json')
  const actual=require(dir+'pcb-readback.json')
  const res=require(dir+'result.json')
  assert.deepEqual(res.plan,routes)
  assert.equal(actual.drc,true)
  assert.equal(res.check.drc,true)
  assert.equal(checkCopper(routes,actual).pads,n*2)
  assert.throws(()=>checkCopper(routes,{...actual,lines:actual.lines.slice(1)}),/走线/)
 }
})

test('simulation covers every unordered pair including adjacent pads without certifying hardware',()=>{
 const all=points(plan)
 assert.equal(new Set(all.map(p=>p.key)).size,66)
 assert.equal(all.filter(p=>p.connected).length,6)
 assert.ok(all.some(p=>p.key==='J1.1 / J1.2'&&!p.connected))
 for(const fault of ['none','open','short']){
  const result=evaluate(plan,simulate(plan,fault))
  assert.equal(result.status,fault==='none'?'PASS':'FAIL')
  assert.equal(result.physical,'UNTESTED')
  assert.equal(result.issues.length,{none:0,open:1,short:4}[fault])
 }
})

test('manual reports must be complete and bound to the project, stale summaries ignored',()=>{
 const record={...simulate(plan),mode:'manual',summary:{status:'PASS'}}
 assert.equal(evaluate(plan,record).status,'INCOMPLETE')
 record.serial='fixture'
 assert.equal(evaluate(plan,record).status,'PASS')
 const key=points(plan)[0].key
 record.readings[key]=record.maxOhms+1
 assert.equal(evaluate(plan,record).status,'FAIL')
 delete record.readings[key]
 assert.equal(evaluate(plan,record).status,'INCOMPLETE')
 for(const change of [{boardId:'other'},{minOhms:1},{readings:{unknown:1}},{readings:{[key]:-1}},{readings:{[key]:null}}])
  assert.throws(()=>evaluate(plan,{...record,...change}))
})
