const {analyze}=require('../src/run')
const {sample}=require('../src/sample')
const {exportProject}=require('../src/eda')
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {execFileSync}=require('node:child_process')
const argv=process.argv.slice(2)
const eng=argv.find(i=>['rules','api','codex'].includes(i))||'codex'
const native=argv.includes('--live')
const inputs=new Map()
const root=path.join('runs','suite-'+Date.now())
const expected={A:'DIRECT',B:'REWIRE',C:'ADAPTER',D:'BLOCK',E:'ASK',F:'REWIRE',G:'ADAPTER'}
async function main(){
 let build='local'
 try {build=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()}catch{}
 const records={}
 const tests=argv.filter(k=>Object.hasOwn(expected,k))
 for(const id of tests.length?tests:Object.keys(expected)){
   const job=sample(({F:'E',G:'B'})[id]||id)
   if(id==='F')Object.assign(job.electrical,{allowed:[3,3.6],sinkBasis:'补充的模块规格'})
   if(id==='G'){job.limits.adapter=true;job.prompt='请保留两块成品板。现有线缆的两端都已经灌胶了，不可以重排，用中间的小板处理。';if(eng==='rules')job.limits.rewire=false}
   console.log(id,eng,root)
   const r=await analyze({job,engine:eng,native,output:root,negative:id==='C',progress:console.log,loadNet:file=>{
      if(!inputs.has(file))inputs.set(file,native?exportProject(file):{net:JSON.parse(fs.readFileSync(file))})
      return inputs.get(file)
   }})
   const d=r.decision
   assert.equal(d.action,expected[id])
   if('BCFG'.includes(id))assert.deepEqual(d.target,[1,2,4,3])
   if(id==='C')assert(r.check.ok&&!r.negative.ok)
   if('DE'.includes(id))assert(!d.target&&!r.project)
   records[id]=r
   fs.writeFileSync(path.join(root,'suite.json'),JSON.stringify({build,engine:eng,native,records},null,2)+'\n')
   console.log(id,d.action,r.model.model||'')
 }
}
main().catch(e=>{console.error(e);process.exitCode=1})
