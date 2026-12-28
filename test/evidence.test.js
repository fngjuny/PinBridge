'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {createHash}=require('node:crypto')
const {records}=require('../evidence/suite.json')
const {sample,root}=require('../src/sample')
const {verify}=require('../src/adapter')
const {constrain}=require('../src/model')
const {inspect,decide}=require('../src/core')
const expected={A:'DIRECT',B:'REWIRE',C:'ADAPTER',D:'BLOCK',E:'ASK',F:'REWIRE',G:'ADAPTER'}
for(const [id,action] of Object.entries(expected))test('replay saved agent evidence '+id,()=>{
 const r=records[id]
 assert.equal(r.mode,'eda')
 assert.equal(r.engine,'codex')
 assert.equal(r.model.model,records.A.model.model)
 assert.equal(r.model.cli,records.A.model.cli)
 assert(r.sourceChecks.every(x=>x.passed))
 const job=sample(({F:'E',G:'B'})[id]||id)
 if(id==='F')Object.assign(job.electrical,{allowed:[3,3.6],sinkBasis:'补充的模块规格'})
 if(id==='G')job.limits.adapter=true
 const nets=[job.a,job.b].map(({project},i)=>{
   const file=path.resolve(root,project)
   assert.equal(createHash('sha256').update(fs.readFileSync(file)).digest('hex'),r.hashes[i])
   return JSON.parse(fs.readFileSync(file.replace(/\.eprj3$/,'.enet')))
 })
 const f=inspect(job,nets)
 const d=decide(f,constrain(f,job,r.model.plan),r.model.plan.action)
 assert.equal(d.action,action)
 assert.equal(r.decision.action,action)
 assert.deepEqual(d.paths,r.decision.paths)
 if('DE'.includes(id)){
  assert(!r.decision.target&&!r.project&&!r.decision.route)
  if(id==='E')assert(r.model.plan.question.trim())
  if(id==='D')assert(r.decision.issues.some(x=>x.includes('5 V')))
 }else{
  assert.deepEqual(r.decision.target,id==='A'?[1,2,3,4]:[1,2,4,3])
  assert.deepEqual(r.decision.route,d.route)
  assert.equal(Boolean(r.project),action==='ADAPTER')
 }
 if(action==='ADAPTER')assert(r.check.ok&&r.check.drc&&r.check.paths.every(p=>p.ok))
})
test('independent EDA exports prove four valid paths and one specific fault',()=>{
 const result=require('../evidence/C/result.json')
 assert.deepEqual(result,records.C)
 for(const [file,check] of [['adapter',result.check],['broken',result.negative]]){
  const net=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../evidence/C/'+file+'.enet')))
  const v=verify(result.decision,net)
  assert.deepEqual(v.paths,check.paths)
  assert.deepEqual(v.issues,check.issues)
  assert.equal(v.ok,file==='adapter')
  assert.equal(check.drc,v.ok)
  if(!v.ok){
   assert.deepEqual(v.paths.filter(p=>!p.ok).map(p=>[p.role,p.output]),[['SDA',4]])
   assert(check.violations.some(x=>x.rule==='CHECKFLOATPIN'))
  }
 }
})
