'use strict'
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const src=n=>require(path.resolve('src',n))
const read=n=>fs.readFileSync(path.join(__dirname,n),'utf8')
const {inventory,project,match}=src('discovery')
const {prepare}=src('generate')
const parts=src('footprints').extract(read('Pads.epcb2'))
const net=JSON.parse(read('Demo.enet'))
const {warnings,errors}=JSON.parse(read('DRC.json'))
function run(violations,left='J1'){
 const boards=[{...project(inventory(net)),native:true,footprints:parts,drc:violations?false:undefined,violations}]
 const pairs=match(boards)
 const index=pairs.findIndex(p=>p.left===left&&p.right===(left==='J1'?'J2':'FPC1'))
 assert.equal(pairs.length,6)
 return prepare({boards,pairs},index)
}
const {board,plan}=run()
assert.deepEqual(plan.paths.map(p=>p.output),[4,3,2,1])
assert.deepEqual([board.pads,board.tracks,board.vias],[8,28,8])
assert.deepEqual(plan.footprints.map(p=>p.pads[0].hole),[40,32])
assert.throws(()=>run(undefined,'J3'),/非单排/)
assert.throws(()=>run(errors),/DRC/)
assert.equal(run(warnings).plan.testOnly,true)
console.log('PASS · 四针换序、原封装复用、非单排拦截、错误拦截、属性警告限复核 · 仅本地模板检查')
