'use strict'
const fs=require('node:fs'),path=require('node:path')
const {validate}=require('../src/multipin')
const {verifyBoard}=require('../src/pcb')
const {simulate,evaluate}=require('../src/meter')
try{
 const [file,source,fault='none']=process.argv.slice(2)
 if(!file||!source)throw Error('node tools/check-board.js routes.json [--simulate none|open|short 或 记录.json]')
 const plan=JSON.parse(fs.readFileSync(file,'utf8'))
 validate(plan)
 const pcb=fs.readFileSync(path.join(path.dirname(file),'adapter/pcb/PCB1.epcb2'),'utf8')
 const design=verifyBoard(plan,pcb)
 if(source==='--simulate'&&!['none','open','short'].includes(fault))throw Error('未知模拟类型')
 const record=source==='--simulate'?simulate(plan,fault):JSON.parse(fs.readFileSync(source,'utf8'))
 const report=evaluate(plan,record)
 console.log(JSON.stringify({boardId:plan.boardId,design,report},null,2))
 if(report.status!=='PASS')process.exitCode=2
}catch(e){console.error(e.message);process.exitCode=1}
