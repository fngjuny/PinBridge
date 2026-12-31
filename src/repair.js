'use strict'
// Only recover conductors from an approved PinBridge design. Never infer a new net.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {isDeepStrictEqual:equal}=require('node:util')
const {rows,stringify}=require('./schematic')
const multi=require('./multipin'),pcb=require('./pcb')
const {exportProject}=require('./eda')
const names={page:'adapter/sch/Schematic1/P1.esch2',pcb:'adapter/pcb/PCB1.epcb2',
 marker:'adapter/PinBridge.eprj3',cfg:'adapter/sch/Schematic1/Schematic1.ecfg',vars:'adapter/sch/Schematic1/Schematic1.evar'}
const hash=text=>crypto.createHash('sha256').update(text).digest('hex')
function baseline(root){
 function read(file){
  const f=path.join(root,file),s=fs.lstatSync(f)
  if(!s.isFile()||s.size>8*1024*1024||fs.realpathSync(f)!==path.join(fs.realpathSync(root),file))throw Error('基准文件异常')
  return fs.readFileSync(f,'utf8')
 }
 const plan=JSON.parse(read('routes.json'))
 const graph=Object.fromEntries(Object.entries(names).map(([k,v])=>[k,read(v)]))
 validate(plan,graph)
 return {plan,graph}
}
function validate(plan,graph){
 multi.validate(plan)
 if(!Object.hasOwn(JSON.parse(graph.marker).profile.pcbs,plan.boardId))throw Error('板号不一致')
 pcb.verifyBoard(plan,graph.pcb)
 if(!multi.verify(plan,multi.templateNet(graph.page,plan.size)).ok)throw Error('基准引脚映射不符')
}
function shortened(a,b){
 const dx=a.endX-a.startX,dy=a.endY-a.startY
 const t=(x,y)=>((x-a.startX)*dx+(y-a.startY)*dy)/(dx*dx+dy*dy)
 const on=(x,y)=>Number.isFinite(x)&&Number.isFinite(y)&&Math.abs((x-a.startX)*dy-(y-a.startY)*dx)<1e-6
 if(!on(b.startX,b.startY)||!on(b.endX,b.endY))return false
 const lo=t(b.startX,b.startY),hi=t(b.endX,b.endY)
 return lo>=0&&hi<=1&&lo<hi&&(lo>0||hi<1)
}
function patch(kind,original,edited,changes){
 if(typeof edited!=='string'||!edited||Buffer.byteLength(edited)>8*1024*1024)throw Error('图页无效或过大')
 const src=rows(original),dst=rows(edited.replace(/^\uFEFF/,''))
 const doc=kind==='page'?'SCH_PAGE':'PCB'
 const at=src.findIndex(([h,v])=>h.type==='DOCHEAD'&&v.docType===doc)
 if(at<0)throw Error('找不到原始文档')
 const label=new Map(src.slice(at).filter(([h,v])=>h.type==='ATTR'&&v?.key==='NET').map(([,v])=>[v.parentId,v.value]))
 let j=0
 const output=[]
 const unsupported=()=>{throw Error('发现基准外变更，请人工复核。只允许恢复缺失或缩短的原线段与缺失过孔')}
 const header=h=>({...h,ticket:0})
 for(const [i,[h,p]] of src.entries()){
  const [k,q]=dst[j]||[]
  const same=!!k&&equal(header(h),header(k))
  if(same&&equal(p,q)){output.push(dst[j++]);continue}
  const net=kind==='page'?label.get(p?.lineGroup):p?.netName
  const via=kind==='pcb'&&h.type==='VIA'
  if(i<=at||!h.id||p?.locked||(!via&&h.type!=='LINE')||!net||
     (kind==='pcb'&&!via&&![1,2].includes(p.layerId)))unsupported()
  const coordinates=['startX','startY','endX','endY']
  if(same){
   if(via||!q||!shortened(p,q))unsupported()
   const restored={...q}
   for(const key of coordinates)restored[key]=p[key]
   if(!equal(restored,p))unsupported()
   output.push([k,restored]);j++
  }else output.push([h,p])
  changes.push({file:kind,id:h.id,net,action:via?'RESTORE_VIA':same?'EXTEND_LINE':'RESTORE_LINE',
   layer:p.layerId,from:same?coordinates.map(k=>q[k]):null,to:via?[p.centerX,p.centerY]:coordinates.map(k=>p[k])})
  if(changes.length>8)throw Error('超过单次 8 处修复限制')
 }
 if(j!==dst.length)unsupported()
 return stringify(output)
}
function diagnose(base,edits){
 const {plan,graph}=base
 validate(plan,graph)
 if(!edits||!Object.keys(edits).length||Object.keys(edits).some(k=>!['page','pcb'].includes(k)))throw Error('只接受本板 .esch2 或 .epcb2')
 const changes=[],fixed={...graph}
 for(const k of Object.keys(edits))fixed[k]=patch(k,graph[k],edits[k],changes)
 if(!changes.length)throw Error('与基准一致，没有待修复的走线')
 if(changes.some(c=>!plan.paths.some(p=>p.net===c.net)))throw Error('待修复网络不在目标清单')
 validate(plan,fixed)
 return {changes,fixed}
}
function snapshot(dir,plan,graph){
 fs.mkdirSync(dir,{recursive:false})
 for(const [name,data] of Object.entries(multi.files(plan,graph))){
  const f=path.join(dir,name)
  fs.mkdirSync(path.dirname(f),{recursive:true})
  fs.writeFileSync(f,data,{flag:'wx'})
 }
}
function inspect(plan,read){
 const check=multi.verify(plan,read.net)
 let copper=true
 try{pcb.checkCopper(plan,read.board)}catch{copper=false}
 return {ok:check.ok&&copper&&read.passed===true&&read.board.drc===true,
  paths:check.paths.filter(p=>p.ok).length,total:plan.size,issues:check.issues,copper,
  schematicDrc:read.passed,pcbDrc:read.board.drc,
  rules:[...new Set([...read.violations.map(v=>v?.rule||"SCH_DRC"),...read.board.issues.map(v=>v?.rule||v?.type||"PCB_DRC")])]}
}
async function repair(base,edits,{read=exportProject,root=path.resolve('runs')}={}){
 const {plan,graph}=base,{changes,fixed}=diagnose(base,edits)
 const id='repair-'+crypto.randomUUID(),dir=path.join(root,id)
 fs.mkdirSync(root,{recursive:true})
 fs.mkdirSync(dir)
 const log={boardId:plan.boardId,testOnly:!!plan.testOnly,changes,attempts:0,accepted:false,
  inputs:Object.fromEntries(Object.entries(edits).map(([k,v])=>[k,hash(v)]))}
 const audit=()=>fs.writeFileSync(path.join(dir,'repair.json'),JSON.stringify(log,null,2))
 audit()
 try{
  const before=path.join(dir,'before')
  snapshot(before,plan,{...graph,...edits})
  log.before=inspect(plan,await read(path.join(before,names.marker),false,true,false))
  if(log.before.ok)throw Error('EDA 未确认故障，不执行修复')
  if(changes.some(c=>c.file==='page')&&log.before.paths===plan.size&&log.before.schematicDrc)throw Error('原理图缺陷未获确认')
  if(changes.some(c=>c.file==='pcb')&&log.before.copper&&log.before.pcbDrc)throw Error('PCB 缺陷未获确认')
  log.attempts=1
  const candidate=path.join(dir,'candidate')
  snapshot(candidate,plan,fixed)
  const post=await read(path.join(candidate,names.marker),false,true,false)
  log.after=inspect(plan,post)
  if(!log.after.ok)throw Error('修复后连接或 DRC 仍有异常，禁止导出')
  log.accepted=true
  fs.writeFileSync(path.join(candidate,'repair.json'),JSON.stringify(log,null,2))
  return {id,log,candidate}
 }catch(e){log.accepted=false;log.error=e.message;throw e}
 finally{audit()}
}
module.exports={baseline,diagnose,repair,inspect,names}
