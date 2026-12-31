'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {discover}=require('../src/scan')
const {decide,options}=require('../src/decision')
const limits={rewire:true,adapter:true}
async function setup(){
 const report=await discover(['examples/mainboard/mainboard.enet','examples/expansion/expansion.enet'],'rules')
 return {report,engine:'codex',goal:'SPI',turns:[],i:report.pairs.findIndex(p=>p.left==='P2'&&p.right==='J9')}
}
const reply=(action,extra={})=>async()=>({model:'mock',plan:{...limits,reason:'按约束',action,...extra}})
test('follow-up planning sends intent and constraints without schematic, locks restrictions',async()=>{
 const s=await setup()
 const turn=await decide(s,s.i,'灌胶',limits,null,async input=>{
  assert.deepEqual(input.options,['REWIRE','ADAPTER'])
  assert.doesNotMatch(JSON.stringify(input),/components|footprint|pinInfoMap|J9/)
  return reply('ADAPTER',{rewire:false})()
 })
 s.turns.push(turn)
 const next=await decide(s,s.i,'保持',limits,null,reply('REWIRE'))
 assert.equal(next.action,'STOP')
 assert.equal(next.rejected,'REWIRE')
 assert.equal(next.limits.rewire,false)
 await assert.rejects(decide(s,0,'换目标',limits),/更换目标/)
 s.turns=Array(10).fill(turn)
 await assert.rejects(decide(s,s.i,'继续',limits),/10 轮/)
})
test('blocks incompatible pairs and exhausted permissions before contacting a model',async()=>{
 const s=await setup(),never=()=>assert.fail('model call')
 const blocked=s.report.pairs.findIndex(p=>p.status==='BLOCK')
 assert.equal((await decide(s,blocked,'',limits,null,never)).action,'BLOCK')
 assert.equal((await decide(s,s.i,'',{rewire:false,adapter:false},null,never)).action,'STOP')
 const direct={paths:[{input:1,output:1}]}
 assert.deepEqual(options(direct,limits),['DIRECT'])
 assert.deepEqual(options({...direct,testOnly:true},limits),['ADAPTER'])
})
test('rejects invalid permissions, offline text, malformed decisions and unsafe direct connection',async()=>{
 const s=await setup()
 await assert.rejects(decide(s,s.i,'',{}),/明确/)
 await assert.rejects(decide({...s,engine:'rules'},s.i,'a',limits),/复选框/)
 await assert.rejects(decide(s,s.i,'',limits,null,reply('EXPORT')),/格式/)
 assert.equal((await decide(s,s.i,'',limits,null,reply('DIRECT'))).action,'STOP')
 assert.equal((await decide(s,s.i,'',limits,null,reply('ASK'))).action,'ASK')
})
