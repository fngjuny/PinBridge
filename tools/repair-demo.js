'use strict'
// Inject two known faults into copies. Only for regression and demonstrations.
const {rows,stringify}=require('../src/schematic')
const {repair,diagnose}=require('../src/repair')
function faults(base){
 const page=rows(base.graph.page),board=rows(base.graph.pcb)
 const wire=page.find(([h,v])=>h.type==='LINE'&&v?.lineGroup&&v.endX===1350&&v.startY===490)
 if(!wire)throw Error('未找到目标引线')
 wire[1].endX-=80
 const net=base.plan.paths[0].net
 const i=board.findIndex(([h,v])=>h.type==='LINE'&&v.netName===net&&v.layerId===1)
 if(i<0)throw Error('没有样例走线')
 board.splice(i,1)
 return {page:stringify(page),pcb:stringify(board)}
}
module.exports={faults}
if(require.main===module)(async()=>{
 const {discover}=require('../src/scan')
 const {prepare}=require('../src/generate')
 const r=await discover(['examples/mainboard/mainboard.enet','examples/expansion/expansion.enet'],'rules')
 const base=prepare(r,r.pairs.findIndex(p=>p.left==='P2'&&p.right==='J9'))
 const edits=faults(base)
 if(!process.argv.includes('--live'))return console.log('模拟注入，仅诊断',diagnose(base,edits).changes)
 const {candidate,log}=await repair(base,edits)
 console.log('故障注入副本',candidate,JSON.stringify(log,null,2))
})().catch(e=>{console.error(e.message);process.exitCode=1})
