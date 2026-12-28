const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {sample,root}=require('../src/sample')
const {inspect,decide}=require('../src/core')
const {analyze}=require('../src/run')
function setup(){
 const j=sample('A')
 const nets=[j.a,j.b].map(e=>JSON.parse(fs.readFileSync(path.join(root,e.project.replace('.eprj3','.enet')))))
 const pins=Object.values(nets[1].components).find(c=>c.props.Designator==='J2').pinInfoMap
 return {j,pins,check:()=>decide(inspect(j,nets),j.limits)}
}
test('two missing networks ask for evidence without claiming a short',()=>{
 const {pins,check}=setup()
 pins[3].net='';delete pins[4].net
 const d=check()
 assert.equal(d.action,'ASK')
 assert(!d.issues.length&&!d.route)
 assert.match(d.missing.join(),/J2.3、J2.4/)
})
test('a known shared network identifies both affected pins',()=>{
 const {pins,check}=setup()
 pins[4].net=pins[3].net
 const d=check()
 assert.equal(d.action,'BLOCK')
 assert.match(d.issues.join(),/J2.3、J2.4 共享网络/)
 assert(!d.route)
})
test('conflicting citations do not depend on insertion order',()=>{
 const {j,check}=setup()
 j.a.sources.push({...j.a.sources[0],pins:{43:'SCL'},citation:'conflicting pinout'})
 for(let i=0;i<2;i++){
  const d=check()
  assert.equal(d.action,'ASK')
  assert.equal(d.ends[0].links[2].evidence.length,2)
  assert(!d.target)
  j.a.sources.reverse()
 }
})
test('blank citations cannot establish pin or electrical evidence',()=>{
 const {j,check}=setup()
 j.a.sources[0].citation='  '
 j.electrical.sinkBasis='\t'
 const d=check()
 assert.equal(d.action,'ASK')
 assert(d.missing.length>=2)
})
test('validation runs before EDA or model calls',async()=>{
 const job=sample('A')
 job.cable=[1,2,3,3]
 await assert.rejects(analyze({job,native:true,loadNet:()=>assert.fail('should not read')}),/每个针号/)
 job.cable=[1,2,3,4];job.a.project='does-not-exist.eprj3'
 await assert.rejects(analyze({job}),/缺少网表/)
})
