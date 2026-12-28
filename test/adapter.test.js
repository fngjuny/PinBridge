const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {sample,root}=require('../src/sample')
const {inspect,decide,candidates}=require('../src/core')
const {generate,verify,offline,brokenCopy}=require('../src/adapter')
const {constrain}=require('../src/model')
const {analyze}=require('../src/run')
const job=sample('C')
const load=j=>[j.a,j.b].map(e=>JSON.parse(fs.readFileSync(path.join(root,e.project.replace('.eprj3','.enet')))))
const inputs=load(job)
const scratch=t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pb-test-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 return dir
}
test('round trip all cable permutations, even when power swaps',t=>{
 const base=scratch(t)
 for(const cable of candidates){
  const j={...job,cable},d=decide(inspect(j,inputs),j.limits)
  if(d.action==='DIRECT'){assert.deepEqual(cable,[1,2,4,3]);continue}
  const sub=path.join(base,cable.join(''))
  generate(d,sub)
  assert(verify(d,offline(sub)).ok)
  const bad=sub+'-bad'
  brokenCopy(sub,bad)
  assert(!verify(d,offline(bad)).ok)
  assert(verify(d,offline(sub)).ok)
  assert.throws(()=>generate(d,sub))
 }
})
test('a short circuit is never reported as four verified paths',t=>{
 const folder=path.join(scratch(t),'bridge')
 const d=decide(inspect(job,inputs),job.limits)
 generate(d,folder)
 const net=offline(folder)
 for(const c of Object.values(net.components))for(const p of Object.values(c.pinInfoMap))p.net='SAME'
 assert(!verify(d,net).ok)
})
test('policy cannot be relaxed by a model',()=>{
 const f=inspect(job,inputs)
 const p={action:'REWIRE',rewire:true,adapter:true,reason:'',question:''}
 assert.throws(()=>constrain(f,job,p))
 assert.throws(()=>constrain(f,job,{...p,rewire:'true'}))
 assert.throws(()=>constrain(f,job,{...p,action:'IGNORE'}))
})
test('uncertain voltage cannot trigger generation',()=>{
 const j=sample('E')
 assert.throws(()=>constrain(inspect(j,inputs),j,{action:'ADAPTER',rewire:false,adapter:true,reason:'',question:''}))
})
test('detect missing ground, combined signals, rail direction and contradictions',()=>{
 const nets=structuredClone(inputs)
 const j=sample('B')
 const p=Object.values(nets[1].components).find(c=>c.props.Designator==='J2').pinInfoMap
 p[1].net=''
 assert.equal(decide(inspect(j,nets),j.limits).action,'ASK')
 p[1].net='GND';p[4].net=p[3].net
 assert.equal(decide(inspect(j,nets),j.limits).action,'BLOCK')
 j.electrical.bMode='source'
 assert.equal(decide(inspect(j,inputs),j.limits).action,'BLOCK')
})
test('a failed input DRC triggers review',async t=>{
 const r=await analyze({job,engine:'rules',output:scratch(t),loadNet:f=>({net:JSON.parse(fs.readFileSync(f)),passed:false})})
 assert.equal(r.decision.action,'ASK')
 assert(!r.project)
})
test('rule suite retains originals and explicitly labels snapshot mode',async t=>{
 const base=scratch(t)
 const r=await analyze({job,engine:'rules',output:base,negative:true})
 assert.equal(r.mode,'snapshot')
 assert.equal(r.check.source,'template')
 assert(r.check.ok&&!r.negative.ok)
 assert(r.negative.issues[0].includes('J2.4'))
})
test('model may narrow the action set when both options are available',()=>{
 const j=sample('B');j.limits.adapter=true
 const f=inspect(j,inputs)
 const limits=constrain(f,j,{action:'ADAPTER',adapter:true,rewire:false,reason:'灌胶',question:''})
 assert.equal(decide(f,limits).action,'ADAPTER')
})