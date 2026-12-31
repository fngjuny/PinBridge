'use strict'
// Re-run only the two public samples. No endpoint, credentials or raw prompts in the output.
const {discover}=require('../src/scan')
const {prepare,generate}=require('../src/generate')
const fs=require('node:fs'),crypto=require('node:crypto'),cp=require('node:child_process')
const files=['mainboard','expansion'].map(n=>'examples/'+n+'/'+n+'.enet')
const goal='只找六针 SPI，核对片选和时钟'
async function run(){
 const engine=process.argv[2],live=process.argv.includes('--live')
 if(!['codex','api','rules'].includes(engine))throw Error('node tools/prove-agent.js codex|api|rules [--live]')
 const record={version:require('../package.json').version,date:new Date().toISOString(),engine,live,goal,
  mode:engine==='api'&&process.env.PB_FOCUS_ONLY==='1'?'connectorOnly':'full',
  expected:{pair:['P2','J9'],order:[2,1,4,3,6,5],conflict:'BLOCK'},
  samples:files.map(file=>({file,sha256:crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')}))}
 try{record.build=cp.execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()}catch{record.build=null}
 try{
  const r=await discover(files,engine,engine==='rules'?undefined:goal)
  const {model,cli,provider,plan}=r.model||{}
  Object.assign(record,{model,cli,provider})
  const focus=plan?.focus
  const pair=engine==='rules'?record.expected.pair:[focus?.left,focus?.right]
  record.pair=pair
  record.conflict=r.pairs.find(p=>p.left==='CN3'&&p.right==='P10')?.status
  if(pair[0]!=='P2'||pair[1]!=='J9')throw Error('目标未命中')
  const i=r.pairs.findIndex(p=>p.left===pair[0]&&p.right===pair[1])
  const q=live?await generate(r,i,true):prepare(r,i)
  record.order=q.plan.paths.map(p=>p.output)
  record.result={paths:q.check.paths.length,source:q.check.source,schematicDrc:q.check.drc,pcbDrc:q.board.drc,pads:q.board.pads,tracks:q.board.tracks}
  record.ok=String(record.order)===String(record.expected.order)&&record.conflict==='BLOCK'&&q.check.ok&&q.board.ok&&(!live||q.check.drc===true&&q.board.drc===true)
 }catch(e){
  record.ok=false
  record.failure=/完整信号/.test(e.message)?'protocol-mismatch':/超时/.test(e.message)?'timeout':/AI |JSON|模型动作/.test(e.message)?'invalid-output':'check-failed'
  console.error(e.message.slice(0,160))
 }
 console.log(JSON.stringify(record,null,2))
 if(!record.ok)process.exitCode=1
}
run().catch(e=>{console.error(e.message);process.exitCode=1})
