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
async function generate(report,index,live=false,gerber=false){
 const {plan,graph,check,board}=prepare(report,index)
 if(gerber&&plan.testOnly)throw Error('仅限复核的工程禁止导出 Gerber')
 const id=Date.now()+'-'+crypto.randomBytes(5).toString('hex')
 const dir=path.resolve('runs',id)
 fs.mkdirSync(path.join(dir,'adapter/pcb'),{recursive:true})
 fs.mkdirSync(path.join(dir,'adapter/sch/Schematic1'),{recursive:true})
 for(const [name,content] of Object.entries(multi.files(plan,graph))){
  fs.writeFileSync(path.join(dir,name),content,{flag:'wx'})
 }
 const pcbSvg=require('./meter').draw({...require('./pcb').layout(plan),testOnly:plan.testOnly})
 const result={id,plan,board,pcbSvg,check:{...check,source:'template'},project:'adapter/PinBridge.eprj3'}
 if(live){
  const real=await exportProject(path.join(dir,result.project),true,true,gerber)
  fs.writeFileSync(path.join(dir,'adapter.enet'),JSON.stringify(real.net,null,2)+'\n')
  if(real.png){
   fs.writeFileSync(path.join(dir,'preview.png'),Buffer.from(real.png,'base64'))
   result.preview=true
  }
  const measured=multi.verify(plan,real.net)
  const {gerber:archive,...readback}=real.board
  fs.writeFileSync(path.join(dir,'pcb-readback.json'),JSON.stringify(readback,null,2)+'\n')
  const checked=require('./pcb').checkCopper(plan,readback)
  result.board={...checked,ok:readback.drc===true,source:'eda',drc:readback.drc,issues:readback.issues,format:real.format}
  if(gerber&&!archive&&result.board.ok&&measured.ok&&real.passed)throw Error('EDA 未返回 Gerber 文件')
  if(archive&&result.board.ok&&measured.ok&&real.passed){
   const bytes=Buffer.from(archive,'base64')
   if(bytes.readUInt32LE(0)!==0x04034b50)throw Error('Gerber 归档无效')
   fs.writeFileSync(path.join(dir,'Gerber.zip'),bytes,{flag:'wx'})
   result.board.gerber='Gerber.zip'
  }
  result.check={...measured,source:'eda',drc:real.passed,violations:real.violations,ok:measured.ok&&real.passed}
 }
 fs.writeFileSync(path.join(dir,'result.json'),JSON.stringify(result,null,2)+'\n')
 if(!result.board.ok)throw Error('PCB DRC 未通过，请检查 runs/'+id+'/pcb-readback.json')
 if(!result.check.ok)throw Error('转接图回读失败 '+result.check.issues.join('；')+' 请检查 runs/'+id+'/result.json')
 return result
}
module.exports={generate,prepare,template}
if(require.main===module)(async()=>{
 const [file,left,right,...flags]=process.argv.slice(2)
 if(!file||!left||!right)throw Error('node src/generate.js scan.json J1 CN8 [--live] [--gerber]')
 const report=JSON.parse(fs.readFileSync(file,'utf8'))
 const index=report.pairs.findIndex(p=>p.left===left&&p.right===right)
 const r=await generate(report,index,flags.includes('--live')||flags.includes('--gerber'),flags.includes('--gerber'))
 console.log(left,'→',right,r.check.source,r.check.paths.length,'条路径通过',r.id,'PCB',r.board.pads,'个焊盘',r.board.tracks,'段走线',r.board.drc?'PCB DRC 通过':'未运行 PCB DRC',r.board.gerber||'')
})().catch(e=>{console.error(e.message);process.exitCode=1})
