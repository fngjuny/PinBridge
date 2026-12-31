// Local bridge. Inputs are always staged into disposable copies.
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {execFile} = require('node:child_process')
const {promisify} = require('node:util')
const run = promisify(execFile)
const exe = process.env.EDA_CLI || (process.platform === 'win32' ? 'lceda-pro.exe' : 'easyeda-pro')
async function command(...args) {
  let stdout
  try {
    const proc=await run(exe,args,{cwd:os.tmpdir(),windowsHide:true,timeout:160000,maxBuffer:64*1024*1024})
    stdout=proc.stdout
  } catch(error) {
    if(error.code==='ENOENT')throw Error('找不到嘉立创 EDA CLI，请在专业版中启用命令行，或配置 EDA_CLI')
    if(error.killed)throw Error('EDA '+args[0]+' 等待超时，请检查客户端状态')
    let failure
    for(const output of [error.stdout,error.stderr]){
      try{failure=JSON.parse(output.trim()).error?.message}catch{}
      if(failure)break
    }
    throw Error('EDA '+args[0]+' 失败 · '+String(failure||error.stderr?.trim()||error.code).slice(0,350))
  }
  let result
  try{result=JSON.parse(stdout.trim())}catch{throw Error('EDA 没有返回有效数据，请检查客户端及 CLI 版本')}
  if (!result.ok) throw Error(result.error?.message || 'EDA 命令失败')
  return result.value
}
const read = `const pause=ms=>new Promise(r=>setTimeout(r,ms))
if(eda.dmt_Project?.waitForReady)await eda.dmt_Project.waitForReady(undefined,15000)
let pages
for(let i=0;i<60;i++){
  try{pages=await eda.dmt_Schematic.getAllSchematicPagesInfo()}catch{}
  if(pages?.length)break
  await pause(500)
}
if(!pages?.length)throw Error("未能读取图页，请检查 .eprj3 和 sch 目录是否完整，以及客户端能否打开该工程")
const owners=new Set(pages.map(p=>p.parentSchematicUuid||p.schematicUuid||p.schematicId))
if(owners.size>1)throw Error('请提供单原理图工程')
for(const page of pages){
 const tab=await eda.dmt_EditorControl.openDocument(page.uuid)
 if(!tab || !(await eda.dmt_EditorControl.waitForDocumentReady(tab)))throw Error('打开图页失败')
}
const sync=await eda.sch_Document.waitForAllDocsConsistent({timeoutMs:30000})
if(!sync?.ok)throw Error('同步超时')
const violations=await eda.sch_Drc.check(true,false,true)
const passed=await eda.sch_Drc.check(true,false,false)
const net=await eda.sch_ManufactureData.getNetlistFile('PinBridge','JLCEDA')
if(!net)throw Error('导出网表失败')
let png
if(__CLI__.args.preview){
 const f=await eda.sch_ManufactureData.getPngFile('adapter')
 if(f){
  const bytes=new Uint8Array(await f.arrayBuffer())
  let s=''
  for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768))
  png=btoa(s)
 }
}
let board
if(__CLI__.args.board){
 const pcbs=await eda.dmt_Pcb.getAllPcbsInfo()
 if(pcbs?.length!==1)throw Error('没有唯一的转接 PCB')
 const tab=await eda.dmt_EditorControl.openDocument(pcbs[0].uuid)
 if(!tab||!await eda.dmt_EditorControl.waitForDocumentReady(tab)||!await eda.dmt_EditorControl.activateDocument(tab))throw Error('PCB 尚未就绪')
 const pads=[]
 for(const part of await eda.pcb_PrimitiveComponent.getAll()){
  const pins=await eda.pcb_PrimitiveComponent.getAllPinsByPrimitiveId(part.getState_PrimitiveId())
  for(const p of pins)pads.push([part.getState_Designator(),Number(p.getState_PadNumber()),p.getState_Net(),p.getState_X(),p.getState_Y()])
 }
 const lines=(await eda.pcb_PrimitiveLine.getAll()).map(l=>[l.getState_Net(),l.getState_Layer(),l.getState_StartX(),l.getState_StartY(),l.getState_EndX(),l.getState_EndY(),l.getState_LineWidth()])
 const vias=(await eda.pcb_PrimitiveVia.getAll()).map(v=>[v.getState_Net(),v.getState_X(),v.getState_Y(),v.getState_Diameter(),v.getState_HoleDiameter()])
 const drc=await eda.pcb_Drc.check(true,false,false)
 const issues=drc?[]:await eda.pcb_Drc.check(true,false,true)
 board={pads,lines,vias,drc,issues}
 if(__CLI__.args.gerber&&passed&&drc){
  const f=await eda.pcb_ManufactureData.getGerberFile('PinBridge',false,'mm')
  if(!f)throw Error('未能导出 Gerber')
  const bytes=new Uint8Array(await f.arrayBuffer())
  let raw=''
  for(let i=0;i<bytes.length;i+=32768)raw+=String.fromCharCode(...bytes.subarray(i,i+32768))
  board.gerber=btoa(raw)
 }
}
const data=JSON.parse(await net.text())
let footprints=[]
const portIds=()=>{
 const {inventory}=(()=>{const module={exports:{}}
 ${fs.readFileSync(path.join(__dirname,'discovery.js'),'utf8')}
 return module.exports})()
 return new Set(inventory(data).filter(c=>c.reason).map(c=>c.footprintId).filter(Boolean))
}
if(!board&&eda.sys_FileManager?.getDocumentFootprintSources){
 const ids=portIds()
 const raw=await eda.sys_FileManager.getDocumentFootprintSources().catch(()=>[])
 footprints=(raw||[]).filter(x=>ids.has(x.footprintUuid)).map(x=>({uuid:x.footprintUuid,source:x.documentSource}))
}
if(!board&&eda.lib_Footprint?.getDocumentSource){
 const ids=portIds()
 for(const uuid of ids){
  if(footprints.some(f=>f.uuid===uuid))continue
  const source=await eda.lib_Footprint.getDocumentSource(uuid,'project').catch(()=>null)
  if(source)footprints.push({uuid,source})
 }
}
return {net:data,passed,violations,png,pages:pages.length,board,footprints}`
// The Windows copy API can fail across a redirected user profile and TEMP.
// Copy only regular file contents to the new staging directory, never links.
function copyProjectEntry(src,dest){
 const stat=fs.lstatSync(src)
 if(stat.isSymbolicLink())throw Error('不读取符号链接')
 if(stat.isDirectory()){
  fs.mkdirSync(dest)
  for(const name of fs.readdirSync(src))copyProjectEntry(path.join(src,name),path.join(dest,name))
 }else if(stat.isFile()){
  try{fs.copyFileSync(src,dest,fs.constants.COPYFILE_EXCL)}
  catch(e){
   if(e.code!=='UNKNOWN')throw e
   fs.writeFileSync(dest,fs.readFileSync(src),{flag:'wx'})
  }
 }else throw Error('工程目录含非常规文件')
}
function stage(input,dir) {
  if(!input.endsWith('.eprj3') || !fs.lstatSync(input).isFile()) throw Error('请选择 .eprj3 文件')
  const project=JSON.parse(fs.readFileSync(input,'utf8').replace(/^\uFEFF/,''))
  if(Object.keys(project.profile?.schematics||{}).length!==1) throw Error('仅支持单原理图文件夹工程')
  const root=path.dirname(input)
  if(path.relative(root,dir).split(path.sep)[0]!=='..' && !path.isAbsolute(path.relative(root,dir))) throw Error('临时目录不能放在输入工程内')
  copyProjectEntry(input,path.join(dir,path.basename(input)))
  for(const name of ['sch','pcb','library','lib','resources','config']){
    const src=path.join(root,name)
    if(fs.existsSync(src))copyProjectEntry(src,path.join(dir,name))
  }
  // An archive may omit the empty PCB folder of a schematic-only project.
  fs.mkdirSync(path.join(dir,'pcb'),{recursive:true})
  return path.join(dir,path.basename(input)).replaceAll('\\','/')
}
async function exportProject(input,preview=false,board=false,gerber=false){
  const temp=fs.mkdtempSync(path.join(process.env.PINBRIDGE_TEMP||os.tmpdir(),'pinbridge-'))
  let win
  try {
    const file=stage(path.resolve(input),temp)
    const format=[]
    if(board)for(const f of ['pcb/PCB1.epcb2','sch/Schematic1/P1.esch2']){
      const validation=await command('format','validate','--file',path.join(temp,f),'--max-problems','4')
      if(!validation?.ok)throw Error(f+' 文件格式检查失败 '+JSON.stringify(validation?.problems).slice(0,350))
      format.push({file:f,...validation.summary})
    }
    win=await command('open','--path',file,'--headless','true','--mode','offline')
    if(!win.headless||!win.sessionId||path.resolve(win.path)!==path.resolve(file))throw Error('无法确认独立 EDA 窗口')
    const result=await command('invoke','--session',String(win.sessionId),'--timeout','125000','--args',JSON.stringify({preview,board,gerber}),'--code',read)
    if(!result.net?.components || !Array.isArray(result.violations))throw Error('网表或 DRC 结果不完整')
    if(board)result.format=format
    return result
  }finally{
    if(win?.headless && win.sessionId)await command('session','close','--session',String(win.sessionId),'--destroy','true')
    fs.rmSync(temp,{recursive:true,force:true})
  }
}
module.exports={command,exportProject}
