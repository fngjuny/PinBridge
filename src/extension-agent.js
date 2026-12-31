'use strict'
// Companion for the editor extension. Only loopback, no file paths or commands from clients.
const http=require('node:http')
const crypto=require('node:crypto')
const path=require('node:path')
const {discover}=require('./scan')
const {planFor}=require('./multipin')
const {generate}=require('./generate')
const {profiles}=require('./model-profiles')
const {projectZip}=require('./archive')
const {baseline,repair}=require('./repair')
const {decide}=require('./decision')

function selectPair(report){
 const focus=report.model?.plan?.focus
 if(!focus)return 0
 if(!focus.left||!focus.right)return -1
 return report.pairs.findIndex(p=>p.left===focus.left&&p.right===focus.right||
  report.boards.length===1&&p.left===focus.right&&p.right===focus.left)
}

function companion({scan=discover,build=generate,settings=profiles(),ask,restore=repair}={}){
 const secret=crypto.randomBytes(16).toString('hex')
 let busy=false,last
 async function action(data){
  if(typeof data?.action==='string'&&data.action.startsWith('profile-'))return settings.handle(data)
  if(data?.action==='scan'||data?.action==='scan-profile'){
   last=undefined
   const {engine,inputs,goal,consent}=data
   if(!['rules','codex','api'].includes(engine))throw Error('不支持的引擎')
   if(!Array.isArray(inputs)||![1,2].includes(inputs.length)||inputs.some(x=>!x?.net?.components||
    typeof x.net.components!=='object'||Array.isArray(x.net.components)||
    (x.drc!==undefined&&typeof x.drc!=='boolean')))throw Error('只能提交一至两份 JLCEDA 网表')
   if(engine!=='rules'&&(consent!==true||typeof goal!=='string'||!goal.trim()||goal.length>500))throw Error('请填写目标并确认发送摘要')
   const snapshots=inputs.map((x,i)=>({name:'AB'[i],net:x.net,drc:x.drc,violations:x.violations,footprints:x.footprints,native:x.native===true}))
   const saved=data.action==='scan-profile'
   if(saved&&engine!=='api')throw Error('保存的配置仅用于 API 模式')
   const config=saved?settings.resolve(data.profileId):undefined
   const report=await scan(snapshots,engine,engine==='rules'?undefined:goal,config)
   const ticket=crypto.randomUUID()
   last={ticket,report,engine,goal,profile:saved?data.profileId:undefined,turns:[],until:Date.now()+15*60*1000}
   return {protocol:10,report,index:selectPair(report),ticket}
  }
  if(!['decide','build','repair'].includes(data?.action)||!last||last.ticket!==data.ticket||Date.now()>last.until)throw Error('本次扫描已失效，请重新分析')
  const {report}=last
  if(data.action==='decide'){
   const pair=report.pairs[data.index]
   if(!pair||data.left!==pair.left||data.right!==pair.right)throw Error('目标不符')
   if(last.engine!=='rules'&&data.consent!==true)throw Error('请确认发送补充需求')
   const session=last
   // Retire the old authorization even if a later model request fails.
   session.base=undefined
   session.pending=true
   const config=session.profile?settings.resolve(session.profile):undefined
   const turn=await decide(session,data.index,data.message,data.limits,config,ask)
   session.turns.push(turn)
   session.pending=false
   session.ticket=crypto.randomUUID()
   session.until=Date.now()+15*60*1000
   return {ticket:session.ticket,turns:session.turns,turn}
  }
  const current=last.turns.at(-1)
  if(last.pending||current&&(current.action!=='ADAPTER'||current.index!==data.index))throw Error('当前决策不允许生成，请重新规划')
  const plan=planFor(report,data.index)
  if(data.left!==plan.left||data.right!==plan.right)throw Error('接口已变更，请重新确认')
  if(data.action==='repair'){
   if(!last.base||data.index!==last.index||data.boardId!==last.base.plan.boardId)throw Error('请先生成同一块转接板')
   const {log,candidate}=await restore(last.base,data.edits)
   return {log,zip:projectZip(candidate).toString('base64')}
  }
  last.base=undefined
  const result=await build(report,data.index,true)
  if(!result.check.ok||!result.check.drc||result.check.source!=='eda')throw Error('转接原理图复核未通过')
  if(!result.board?.ok||result.board.drc!==true)throw Error('PCB 回读或 DRC 未通过')
  const root=path.resolve('runs',result.id)
  last.base=baseline(root)
  last.index=data.index
  last.until=Date.now()+15*60*1000
  const zip=projectZip(root).toString('base64')
  return {result,zip}
 }
 const server=http.createServer(async(req,res)=>{
  const send=(code,data)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data))}
  if(req.headers.host!=='127.0.0.1:'+server.address().port||req.url!=='/v1/agent')return send(404,{error:'地址错误'})
  // A cross-origin EDA iframe may preflight. All actual calls require the per-launch secret.
  res.setHeader('Access-Control-Allow-Origin','*')
  if(req.method==='OPTIONS'){
   res.setHeader('Access-Control-Allow-Methods','POST')
   res.setHeader('Access-Control-Allow-Headers','content-type, authorization')
   return send(204,{})
  }
  if(req.method!=='POST'||req.headers.authorization!=='Bearer '+secret)return send(403,{error:'配对码有误，请重新粘贴'})
  if(busy)return send(409,{error:'上一次任务尚未完成'})
  busy=true
  try{
   let size=0
   const chunks=[]
   for await(const part of req){
    size+=part.length
    if(size>20*1024*1024)return send(413,{error:'网表合计不能超过 20 MB'})
    chunks.push(part)
   }
   const body=JSON.parse(Buffer.concat(chunks).toString())
   send(200,await action(body))
  }catch(e){send(400,{error:e instanceof SyntaxError?'请求或模型 JSON 无效':e.message})}
  finally{busy=false}
 })
 return {server,secret}
}
module.exports={companion,selectPair}
if(require.main===module){
 const {server,secret}=companion()
 server.listen(0,'127.0.0.1',()=>{
  console.log('PinBridge 对针  /  EDA 本机 Agent 0.10.0 · 多轮决策与断线修复')
  console.log('将下方配对码粘贴到 EDA 扩展中，仅本次启动有效。请勿分享。')
  console.log('\n'+server.address().port+'-'+secret+'\n')
  console.log('只监听本机。AI 分析会将需求和器件引脚摘要发送给所选模型。按 Ctrl+C 退出。')
 })
}
