'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {prepare}=require('../src/generate')
const {discover}=require('../src/scan')
const {diagnose,repair}=require('../src/repair')
const {rows,stringify}=require('../src/schematic')
const {faults}=require('../tools/repair-demo')
async function sample(){
 const r=await discover(['examples/mainboard/mainboard.enet','examples/expansion/expansion.enet'],'rules')
 return prepare(r,r.pairs.findIndex(p=>p.left==='P2'&&p.right==='J9'))
}
function readback({plan,graph}){
 const net=require('../src/multipin').templateNet(graph.page,plan.size)
 return {net,passed:true,violations:[],board:{...require('../src/pcb').layout(plan),issues:[],drc:true}}
}
function tmp(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'pb-repair-'))
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 return root
}
test('restores only original conductors on a copy, validates a missing via and bounds edits',async()=>{
 const base=await sample(),edits=faults(base),original=JSON.stringify(base)
 const {changes,fixed}=diagnose(base,edits)
 assert.deepEqual(changes.map(c=>c.action),['EXTEND_LINE','RESTORE_LINE'])
 assert.deepEqual(rows(fixed.page),rows(base.graph.page))
 assert.equal(JSON.stringify(base),original)
 const {inventory,project,match}=require('../src/discovery')
 const input=k=>fs.readFileSync('examples/demo090/'+k,'utf8')
 const boards=[{...project(inventory(JSON.parse(input('Demo.enet')))),native:true,footprints:require('../src/footprints').extract(input('Pads.epcb2'))}]
 const pairs=match(boards)
 const native=prepare({boards,pairs},pairs.findIndex(p=>p.left==='J1'&&p.right==='J2'))
 const pcb=rows(native.graph.pcb)
 const missing=pcb.findIndex(([h])=>h.type==='VIA')
 assert.ok(missing>=0)
 pcb.splice(missing,1)
 assert.equal(diagnose(native,{pcb:stringify(pcb)}).changes[0].action,'RESTORE_VIA')
 let n=0
 const many=pcb.filter(([h,v])=>h.type!=='LINE'||!v.netName||n++>=9)
 assert.throws(()=>diagnose(native,{pcb:stringify(many)}),/8 处/)
})
test('rejects moved copper, edited net names, unexpected files and unchanged boards',async()=>{
 const base=await sample()
 for(const edit of [{netName:'INJECTED'},{startX:1e6},{locked:true}]){
  const pcb=rows(base.graph.pcb)
  Object.assign(pcb.find(([h,v])=>h.type==='LINE'&&v.netName)[1],edit)
  assert.throws(()=>diagnose(base,{pcb:stringify(pcb)}),/基准外/)
 }
 assert.throws(()=>diagnose(base,{root:'evil'}),/只接受/)
 assert.throws(()=>diagnose(base,{pcb:base.graph.pcb}),/一致/)
})
test('repair needs a confirmed defect and a second passing read, writes evidence on failure',async t=>{
 const base=await sample(),edits=faults(base),root=tmp(t),good=readback(base)
 const bad={...good,passed:false,board:{...good.board,drc:false,issues:[{}]}}
 await assert.rejects(repair(base,edits,{root,read:async()=>good}),/未确认/)
 await assert.rejects(repair(base,edits,{root,read:async()=>bad}),/禁止导出/)
 for(const d of fs.readdirSync(root))assert.equal(JSON.parse(fs.readFileSync(path.join(root,d,'repair.json'))).accepted,false)
 const calls=[]
 const out=await repair(base,edits,{root,read:async file=>{calls.push(file);return calls.length===1?bad:good}})
 assert.notEqual(calls[0],calls[1])
 assert.equal(out.log.accepted,true)
 assert.deepEqual(out.log.before.rules,['PCB_DRC'])
 assert.ok(fs.existsSync(path.join(out.candidate,'repair.json')))
})
