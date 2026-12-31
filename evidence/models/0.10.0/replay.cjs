'use strict'
// Run from the PinBridge source root. Sends only public examples to the local model.
// Use the same goal and follow-ups as the 0.10.0 Codex run. No expected answers go to the model.
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const {execFileSync} = require('node:child_process')
const load = file => require(path.resolve(file))
const {companion} = load('src/extension-agent')
const {baseline} = load('src/repair')
const {faults} = load('tools/repair-demo')
const example = load('evidence/agent100/decision.json')
const log = {version:load('package.json').version, date:new Date().toISOString(),
  engine:'api', mode:'full', goal:example.goal, samples:[], turns:[], ok:false}
const check = (value, message) => {if (!value) throw Error(message)}

async function run() {
  log.build = execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()
  check(process.env.PB_FOCUS_ONLY !== '1','不允许仅选候选')
  check(process.env.PB_MODEL && !process.env.PB_API_KEY,'只允许无密钥的本机模型')
  const url = new URL(process.env.PB_BASE_URL)
  check(url.protocol === 'http:' && url.hostname === '127.0.0.1','仅限回环地址')
  const inputs = ['mainboard','expansion'].map(n=>{
    const file = 'examples/'+n+'/'+n+'.enet'
    const data = fs.readFileSync(file)
    log.samples.push({file,sha256:crypto.createHash('sha256').update(data).digest('hex')})
    return {net:JSON.parse(data)}
  })
  const {server,secret} = companion()
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  async function call(payload) {
    const response = await fetch('http://127.0.0.1:'+server.address().port+'/v1/agent',{
      method:'POST', headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},
      body:JSON.stringify(payload),signal:AbortSignal.timeout(540000)
    })
    const data = await response.json()
    check(response.ok && !data.error, data.error || 'Agent HTTP '+response.status)
    return data
  }
  try {
    log.stage='scan'
    const {report,index,ticket,protocol} = await call({action:'scan',inputs,engine:'api',goal:log.goal,consent:true})
    const {model,plan} = report.model
    log.model=model
    log.protocol=protocol
    log.focus=plan.focus
    log.proposedConnectors=plan.connectors.map(c=>[c.board,c.ref])
    log.proposedPairs=plan.pairs.map(p=>[p.left,p.right])
    log.conflict=report.pairs.find(p=>p.left==='CN3' && p.right==='P10')?.status
    check(model===process.env.PB_MODEL && protocol===10,'模型标识或协议不符')
    check(plan.focus.left==='P2' && plan.focus.right==='J9' && index>=0,'未选中目标')
    check(log.conflict==='BLOCK','未拦截电压冲突')
    const state={index,ticket,left:plan.focus.left,right:plan.focus.right}
    for (const [i,{message}] of example.turns.entries()) {
      log.stage='decide-'+(i+1)
      const {turn,ticket:fresh}=await call({...state,action:'decide',message,consent:true,limits:{rewire:true,adapter:true}})
      log.turns.push({message,action:turn.action,limits:turn.limits,reason:turn.reason,source:turn.source,model:turn.model})
      check(turn.source==='api' && turn.model===model && turn.action===example.turns[i].action,'决策不符或未实际使用模型')
      check(turn.limits.rewire===example.turns[i].limits.rewire && turn.limits.adapter===example.turns[i].limits.adapter,'权限不符')
      state.ticket=fresh
    }
    check(log.turns.length===2,'缺少一轮对话')
    log.stage='build'
    const {result,zip}=await call({...state,action:'build'})
    log.order=result.plan.paths.map(p=>p.output)
    log.readback={source:result.check.source,paths:result.check.paths.filter(p=>p.ok).length,schematicDrc:result.check.drc,
      pcbDrc:result.board.drc,pads:result.board.pads,tracks:result.board.tracks}
    check(log.order.join(',')==='2,1,4,3,6,5' && log.readback.source==='eda' && log.readback.paths===6 &&
      result.check.drc && result.board.drc && result.board.ok && zip,'建板验收失败')
    log.stage='repair'
    const edits=faults(baseline(path.resolve('runs',result.id)))
    const out=await call({...state,action:'repair',boardId:result.plan.boardId,edits})
    const {before,after,accepted,changes}=out.log
    log.repair={before,after,accepted,changes:changes.map(({file,net,action})=>({file,net,action}))}
    check(before.paths===5 && before.schematicDrc===false && before.pcbDrc===false && before.copper===false &&
      after.paths===6 && after.copper && after.schematicDrc && after.pcbDrc && accepted && out.zip,'修复复验失败')
    log.stage='complete'
    log.ok=true
  } finally {server.close()}
}
run().catch(e=>{console.error(e.message);process.exitCode=1})
  .finally(()=>console.log(JSON.stringify(log,null,2)))
