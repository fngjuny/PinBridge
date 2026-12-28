const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {sample,root}=require('../src/sample')
const {inspect,decide,candidates}=require('../src/core')
const inputs=j=>[j.a,j.b].map(e=>JSON.parse(fs.readFileSync(path.join(root,e.project.replace('.eprj3','.enet')))))
for(const [id,out] of Object.entries({A:'DIRECT',B:'REWIRE',C:'ADAPTER',D:'BLOCK',E:'ASK'})){
 test('case '+id,()=>{
  const j=sample(id),d=decide(inspect(j,inputs(j)),j.limits)
  assert.equal(d.action,out)
  if('BC'.includes(id))assert.deepEqual(d.target,[1,2,4,3])
  if('DE'.includes(id))assert(!d.target&&!d.route)
 })
}
test('all 24 permutations, including power and ground',()=>{
 const j=sample('A'),[a,b]=inputs(j),p=Object.values(b.components).find(c=>c.props.Designator==='J2').pinInfoMap
 const start=structuredClone(p)
 let direct=0
 for(const order of candidates){
  order.forEach((num,i)=>{p[i+1].net=start[num].net})
  const d=decide(inspect(j,[a,b]),j.limits)
  assert.deepEqual(d.target,[1,2,3,4].map(n=>order.indexOf(n)+1))
  if(d.action==='DIRECT')direct++
 }
 assert.equal(direct,1)
})
test('asymmetric cable is composed in the correct direction',()=>{
 const j=sample('C');j.cable=[3,1,4,2]
 const d=decide(inspect(j,inputs(j)),j.limits)
 assert.deepEqual(d.adapter,[2,3,1,4])
})
test('missing evidence can be completed',()=>{
 const j=sample('E');j.electrical.allowed=[3.1,3.5];j.electrical.sinkBasis='module spec'
 assert.equal(decide(inspect(j,inputs(j)),j.limits).action,'REWIRE')
})
test('inconsistent part name must not be trusted',()=>{
 const j=sample('A');j.b.sources[0].part='unknown'
 assert.equal(decide(inspect(j,inputs(j)),j.limits).action,'ASK')
})
test('electrical and action guards',()=>{
 const j=sample('A');j.electrical.pullup=5
 assert.throws(()=>decide(inspect(j,inputs(j)),j.limits,'DIRECT'))
 j.cable=[1,2,2,4];assert.throws(()=>inspect(j,inputs(j)))
})