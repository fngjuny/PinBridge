'use strict'
const fs=require('node:fs'),path=require('node:path')
const crypto=require('node:crypto')
const {gunzipSync}=require('node:zlib')
const {exportProject}=require('./eda')
const multi=require('./multipin')
function template(n){
 const base64=require('../examples/headers.json')[n]
 return JSON.parse(gunzipSync(Buffer.from(base64,'base64')))
}
function prepare(report,index){
 const plan=multi.planFor(report,index)
 return {plan,...multi.compose(plan,template(plan.size),()=>crypto.randomBytes(8).toString('hex'))}
}
async function generate(report,index,live=false){
 const {plan,graph,check}=prepare(report,index)
 const id=Date.now()+'-'+crypto.randomBytes(5).toString('hex')
 const dir=path.resolve('runs',id)
 fs.mkdirSync(path.join(dir,'adapter/sch/Schematic1'),{recursive:true})
 for(const [name,content] of Object.entries(multi.files(plan,graph))){
  fs.writeFileSync(path.join(dir,name),content,{flag:'wx'})
 }
 const result={id,plan,check:{...check,source:'template'},project:'adapter/PinBridge.eprj3'}
 if(live){
  const real=await exportProject(path.join(dir,result.project),true)
  fs.writeFileSync(path.join(dir,'adapter.enet'),JSON.stringify(real.net,null,2)+'\n')
  if(real.png){
   fs.writeFileSync(path.join(dir,'preview.png'),Buffer.from(real.png,'base64'))
   result.preview=true
  }
  const measured=multi.verify(plan,real.net)
  result.check={...measured,source:'eda',drc:real.passed,violations:real.violations,ok:measured.ok&&real.passed}
 }
 fs.writeFileSync(path.join(dir,'result.json'),JSON.stringify(result,null,2)+'\n')
 if(!result.check.ok)throw Error('转接图回读失败 '+result.check.issues.join('；')+' 请检查 runs/'+id+'/result.json')
 return result
}
module.exports={generate,prepare,template}
if(require.main===module)(async()=>{
 const [file,left,right,...flags]=process.argv.slice(2)
 if(!file||!left||!right)throw Error('node src/generate.js scan.json J1 CN8 [--live]')
 const report=JSON.parse(fs.readFileSync(file,'utf8'))
 const index=report.pairs.findIndex(p=>p.left===left&&p.right===right)
 const r=await generate(report,index,flags.includes('--live'))
 console.log(left,'→',right,r.check.source,r.check.paths.length,'条路径通过',r.id)
})().catch(e=>{console.error(e.message);process.exitCode=1})
