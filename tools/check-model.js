'use strict'
// Public fixture only. Never log a base URL, API key, raw completion or model-supplied text.
const {models,testConnection}=require('../src/llm-api')
const {discover}=require('../src/scan')
const {planFor}=require('../src/multipin')
const path=require('node:path')
async function probe(config){
 const result={list:'not-run',json:'not-run',scan:'not-run',focus:'not-run',mapping:'not-run',conflict:'not-run'}
 try{result.list=(await models(config)).includes(config.model)?'pass':'missing'}catch{result.list='failed'}
 try{await testConnection(config);result.json='pass'}catch{result.json='failed'}
 const files=['mainboard','expansion'].map(s=>path.join(__dirname,'../examples',s,s+'.enet'))
 let report
 try{
  report=await discover(files,'api','只找六针 SPI，核对片选和时钟',config)
  result.scan='pass'
 }catch(e){
  result.scan=/完整信号/.test(e.message)?'protocol-mismatch':/超时/.test(e.message)?'timeout':/AI |JSON|模型动作/.test(e.message)?'invalid-output':'failed'
  return result
 }
 const {left,right}=report.model.plan.focus
 result.focus=left==='P2'&&right==='J9'?'pass':'failed'
 const index=report.pairs.findIndex(p=>p.left==='P2'&&p.right==='J9')
 try{
  const plan=planFor(report,index)
  result.mapping=plan.paths.map(p=>p.output).join(',')==='2,1,4,3,6,5'?'pass':'failed'
 }catch{result.mapping='blocked'}
 const conflict=report.pairs.find(p=>p.left==='CN3'&&p.right==='P10')
 result.conflict=conflict?.status==='BLOCK'?'pass':'failed'
 return result
}
module.exports={probe}
if(require.main===module){
 const {PB_BASE_URL:base,PB_MODEL:model,PB_API_KEY:key}=process.env
 if(!base||!model)throw Error('请先设置 PB_BASE_URL 和 PB_MODEL，按需设置 PB_API_KEY。只使用公开示例。')
 probe({base,model,key,jsonMode:true}).then(result=>{
  console.log(JSON.stringify(result,null,2))
  if(['json','scan','focus','mapping','conflict'].some(k=>result[k]!=='pass'))process.exitCode=1
 }).catch(()=>{console.error('未完成检查，请核对配置。');process.exitCode=1})
}
