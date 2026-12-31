const el=id=>document.getElementById(id)
const value=id=>el(id).value
const isCurrent=()=>['active','cross'].includes(value('source'))
const isAI=()=>['codex','api','env'].includes(value('engine'))
const host=()=>{
 if(typeof eda==='undefined')throw Error('请在嘉立创 EDA 扩展内打开此面板')
 return eda
}
let report,ticket,inputs,artifact,busy=false,selectedProfile
let turns=[],fixed,planDirty=false
const zipBlob=data=>new Blob([Uint8Array.from(atob(data),s=>s.charCodeAt(0))],{type:'application/zip'})
function note(text,bad=false){
 el('status').textContent=text
 el('status').toggleAttribute('data-bad',bad)
}
function reset(){
 report=ticket=artifact=inputs=fixed=undefined
 turns=[];planDirty=false
 el('message').value=''
 el('dialogue').replaceChildren()
 el('rewire').checked=el('adapter').checked=true
 el('autoBuild').checked=false
 el('result').hidden=true
 el('empty').hidden=false
 el('upload').hidden=!['files','cross'].includes(value('source'))
 el('bridge').hidden=value('engine')==='offline'
 el('ai').hidden=!isAI()
 el('apiControls').hidden=value('engine')!=='api'
 el('scan').textContent=isAI()?'发送摘要并分析':'读取并分析'
 note('等待分析 · '+el('source').selectedOptions[0].text)
}
el('settings').addEventListener('input',event=>{
 if(event.target!==el('agree'))el('agree').checked=false
 reset()
})
async function run(action){
 if(busy)return
 busy=true
 const controls=document.querySelectorAll('button,select,input,textarea')
 controls.forEach(c=>c.disabled=true)
 try{await action()}catch(e){if(!artifact)el('check').textContent='';note(e.message||String(e),true)}
 finally{
  controls.forEach(c=>c.disabled=false)
  for(const k of ['rewire','adapter'])el(k).disabled=turns.at(-1)?.limits[k]===false
  busy=false
 }
}
async function bridge(payload){
 const match=/^(\d{1,5})-([0-9a-f]{32})$/.exec(value('code').trim())
 if(!match||Number(match[1])>65535)throw Error('请从本机 Agent 启动窗口复制完整配对码')
 let response
 try{
  response=await host().sys_ClientUrl.request('http://127.0.0.1:'+match[1]+'/v1/agent','POST',JSON.stringify(payload),
   {headers:{'Content-Type':'application/json',Authorization:'Bearer '+match[2]}})
 }catch{throw Error('无法连接本机服务。请检查 Agent 是否运行、配对码和扩展外部交互权限。')}
 const body=await response.json()
 if(!response.ok||body.error)throw Error(body.error||'本机服务失败')
 return body
}
async function collect(){
 if(value('source')==='sample')return data.demo
 const snapshots=[]
 if(!el('upload').hidden){
  const files=Array.from(el('files').files)
  const nets=files.filter(f=>/\.enet$/i.test(f.name)),pcbs=files.filter(f=>/\.epcb2$/i.test(f.name))
  if(!nets.length||nets.length>(isCurrent()?1:2)||pcbs.length>nets.length||nets.length+pcbs.length!==files.length)throw Error('请按所选模式导入 .enet 网表')
  if(files.reduce((s,f)=>s+f.size,0)>20*1024*1024)throw Error('导入文件合计超过 20 MB')
  const library=[]
  for(const f of pcbs)library.push(...footprints.extract((await f.text()).replace(/^\uFEFF/,'')))
  for(const file of nets){
   try{snapshots.push({name:file.name,native:pcbs.length>0,footprints:library,net:JSON.parse((await file.text()).replace(/^\uFEFF/,''))})}
   catch{throw Error('无法解析 '+file.name+'，请导出 JLCEDA 格式网表')}
  }
 }
 if(isCurrent())snapshots.unshift(await readCurrent(host()))
 for(const x of snapshots)discovery.inventory(x.net)
 return snapshots
}
function renderBoard(){
 if(!artifact)return
 el('pcbView').src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(multi.preview(artifact.plan,Number(value('layer')),value('route')))
}
el('route').onchange=el('layer').onchange=renderBoard
function showPair(){
 el('boardView').hidden=el('conversation').hidden=el('recovery').hidden=true
 clearFix()
 el('edits').value=''
 artifact=undefined
 el('save').hidden=el('build').hidden=true
 el('check').textContent=''
 el('pins').replaceChildren()
 el('landViews').replaceChildren()
 const index=Number(value('pairs'))
 const pair=report.pairs[index]
 if(!pair){el('reason').textContent='没有自动选定接口。请补充目标，或手动选择下拉列表中的一组。';return}
 el('conversation').hidden=!ticket
 el('followup').hidden=!isAI()
 el('next').textContent=isAI()?'发送需求并规划':'按当前约束规划'
 const changed=turns.length&&turns[0].index!==index
 el('dialogueHelp').textContent=changed?'已更换目标，请重新分析以开始新对话。':'限制只会收紧。要解除限制或更换接口，请重新分析。'
 el('next').hidden=!!changed
 el('dialogue').hidden=!!changed
 const [a,b=a]=report.boards
 const left=a.connectors.find(c=>c.ref===pair.left),right=b.connectors.find(c=>c.ref===pair.right)
 for(const [board,c] of [[a,left],[b,right]]){
  const box=document.createElement('div')
  box.style.cssText='flex:1;min-width:0'
  try{
   const part=footprints.describe(board,c)
   if(!part)continue
   box.textContent=c.ref+' · '+c.kind+' · '+part.pads.length+' 个焊盘（橙色为 1 脚）'
   const img=new Image()
   img.alt=c.ref+' 原封装焊盘示意'
   img.style.cssText='display:block;width:100%;height:100px;background:#122938;border-radius:8px'
   img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(footprints.preview(part))
   box.append(img)
  }catch(e){box.textContent=c.ref+' · '+e.message}
  el('landViews').append(box)
 }
 const net=(c,n)=>c.pins.find(p=>p.num===n)?.net||'—'
 for(const row of pair.rows){
  const tr=el('pins').insertRow()
  for(const text of [row.from,net(left,row.from),row.role||'未知',row.to||'—',net(right,row.to),row.why])tr.insertCell().textContent=text
 }
 let message
 try{
  const plan=multi.planFor(report,index)
  message=plan.size+' 条路径唯一对应 · '+(plan.footprints?'复用工程封装':'通用排针')+' · '+plan.note
  el('build').hidden=!!(changed||planDirty||turns.length&&turns.at(-1).action!=='ADAPTER')
  el('build').textContent=ticket?'生成原理图与 PCB 并执行 DRC':'生成原理图与 PCB'
 }catch(e){message=(pair.status==='BLOCK'?'已拦截 · ':'待核实 · ')+e.message}
 const risk=discovery.assess(report.boards,left,right)
 message+='\n'+[left,right].map(c=>c.ref+' · '+(c.kind||'接口')+' · '+(c.footprint||'无封装名')).join(' → ')
 for(const d of risk.details)message+='\n'+(d.warning?'警告':'错误')+' · '+d.rule+' · '+d.scope
 el('reason').textContent=message+(pair.ai?'\nAI 依据 · '+pair.ai:'')
 el('reason').toggleAttribute('data-bad',el('build').hidden)
}
function show(index){
 const focus=report.model?.plan?.focus
 const labels={CANDIDATE:'可复核',REVIEW:'待确认',BLOCK:'冲突',PARTIAL:'不完整'}
 const list=el('pairs')
 list.replaceChildren()
 if(index<0)list.add(new Option('手动选择一对接口','-1'))
 for(const [i,p] of report.pairs.entries())list.add(new Option(p.left+' → '+p.right+'　'+p.matched+'/'+p.count+'　'+labels[p.status],String(i)))
 list.value=String(index)
 el('choice').hidden=!report.pairs.length
 const trace=[]
 for(const [i,b] of report.boards.entries()){
  trace.push('AB'[i]+' · '+b.components+' 个器件 · '+(b.drc===undefined?'未执行源图 DRC':b.drc?'源图 DRC 通过':'源图 DRC 未通过'),...b.warnings)
  for(const c of b.connectors){
   trace.push(c.ref+'  '+c.label+'  '+c.reason)
   for(const p of c.pins)trace.push('  '+p.num+'  '+p.net+'  '+(p.role||'?')+'  '+p.source+'  '+p.peers.map(x=>x.ref+'.'+x.num+' '+x.name).join(' / '))
  }
 }
 el('trace').textContent=trace.join('\n')
 el('empty').hidden=true
 el('result').hidden=false
 const count=report.boards.reduce((n,b)=>n+b.connectors.length,0)
 el('meta').textContent=inputs.map(x=>x.name+(x.pages?' · '+x.pages+' 页':'')).join(' × ')+'　 /　'+count+' 个连接器　'+report.pairs.length+' 组候选'
 const sourceBad=report.boards.some(b=>b.drc===false)&&report.pairs.every(p=>p.risk?.blocked)
 const msg=focus?'AI 目标 · '+(report.model.model||report.engine)+'　'+focus.left+' → '+focus.right+'\n'+focus.reason:'本地规则 · 未调用模型'
 note(msg+(sourceBad?'\n源图 DRC 未通过，停止生成。':'')+(!report.pairs.length?'\n没有可比较的组合，请检查下方清单或导入另一块板。':''),index<0||sourceBad||!report.pairs.length)
 showPair()
}
el('settings').onsubmit=event=>{
 event.preventDefault()
 run(async()=>{
  reset()
  if(value('engine')==='api'&&!selectedProfile)throw Error('请先在模型设置中选择或保存模型')
  if(isAI()&&(!el('agree').checked||!value('goal').trim()))throw Error('请填写接口需求，并确认允许发送摘要')
  note('读取网表和图页，请勿切换图纸…')
  inputs=await collect()
  if(value('engine')==='offline'){
   const boards=inputs.map(({net,name,drc,violations,footprints,native})=>({name,drc,violations,footprints,native,...discovery.project(discovery.inventory(net))}))
   report={boards,pairs:discovery.match(boards),engine:'rules'}
   show(0)
  }else{
   note(isAI()?'Agent 正在追踪同网引脚、选择目标。随后由本地规则复核。':'正在本机核对接口…')
   const configured=value('engine')==='api'
   const reply=await bridge({action:configured?'scan-profile':'scan',profileId:configured?selectedProfile:undefined,inputs:inputs.map(({net,drc,violations,footprints,native})=>({net,drc,violations,footprints,native})),engine:value('engine')==='env'?'api':value('engine'),goal:value('goal'),consent:el('agree').checked})
   if(reply.protocol!==10)throw Error('请同时更新本机 Agent 到 0.10.0')
   ticket=reply.ticket
   report=reply.report
   show(reply.index)
  }
 })
}
el('pairs').onchange=showPair
el('build').onclick=()=>run(buildNow)
async function buildNow(){
 const index=Number(value('pairs')),plan=multi.planFor(report,index)
 showPair()
 if(isCurrent()){
  el('check').textContent='重新核对当前图纸…'
  const fresh=await readCurrent(host())
  if(fresh.scope!==inputs[0].scope||fresh.drc!==inputs[0].drc||JSON.stringify(fresh.violations)!==JSON.stringify(inputs[0].violations)||JSON.stringify(fresh.footprints)!==JSON.stringify(inputs[0].footprints)||JSON.stringify(fresh.net.components)!==JSON.stringify(inputs[0].net.components)){
   reset()
   throw Error('源图已变化或未通过 DRC，请重新分析')
  }
 }
 el('check').textContent=ticket?'正在独立工程回读原理图和 PCB，并检查两份 DRC…':'正在复核模板…'
 if(ticket){
  const reply=await bridge({action:'build',ticket,index,left:plan.left,right:plan.right})
  if(!reply.result.check.ok||!reply.result.check.drc)throw Error('回读或 DRC 未通过')
  artifact={...reply.result,blob:new Blob([Uint8Array.from(atob(reply.zip),s=>s.charCodeAt(0))],{type:'application/zip'})}
 }else artifact=await offline.generate(report,index)
 const pcb=artifact.board
 if(!pcb?.ok||ticket&&pcb.drc!==true){artifact=undefined;throw Error('缺少 PCB 检查结果，请同时升级扩展和本机 Agent')}
 el('check').textContent=artifact.check.paths.length+'/'+plan.size+' 通过 · '+(ticket?'原理图和 PCB 回读及 DRC 通过':'仅模板复核，未执行 EDA DRC')+'。双层板 '+pcb.widthMm+' × '+pcb.heightMm+' mm，'+pcb.tracks+' 段走线，'+pcb.vias+' 个过孔。解压 ZIP 后打开 adapter/PinBridge.eprj3，通断演练请打开 board-check.html。实板未测。'
 el('route').replaceChildren(new Option('全部网络',''),...plan.paths.map(p=>new Option(p.sourceNet+' · '+p.input+' → '+p.output,p.net)))
 el('layer').value='0'
 el('boardView').hidden=false
 renderBoard()
 el('save').hidden=false
 el('recovery').hidden=!ticket
 if(plan.testOnly)el('check').textContent+=' 仅供复核，禁止上电或投产。'
}
el('save').onclick=()=>run(()=>host().sys_FileSystem.saveFile(artifact.blob,'PinBridge-'+artifact.plan.size+'pin.zip'))
el('report').onclick=()=>run(()=>{
 const log={...report,turns,repair:fixed?.log,selection:Number(value('pairs')),goal:isAI()?value('goal'):undefined,plan:artifact?.plan,check:artifact?.check,board:artifact?.board}
 return host().sys_FileSystem.saveFile(new Blob([JSON.stringify(log,null,2)],{type:'application/json'}),'PinBridge-report.json')
})
function clearFix(){
 fixed=undefined
 el('saveFixed').hidden=true
 el('fixResult').textContent=''
}
el('edits').onchange=clearFix
el('fix').onclick=()=>run(async()=>{
 clearFix()
 const files=Array.from(el('edits').files),edits={}
 if(!files.length||files.length>2)throw Error('请选择本次转接工程的改动文件')
 for(const f of files){
  const kind=/\.esch2$/i.test(f.name)?'page':/\.epcb2$/i.test(f.name)?'pcb':''
  if(!kind||edits[kind]||f.size>8388608)throw Error('原理图、PCB 各限一份，每份至多 8 MB')
  edits[kind]=await f.text()
 }
 const {left,right,boardId}=artifact.plan
 el('fixResult').textContent='正在核对原图、诊断故障和复验候选副本。请等待两次 EDA 回读…'
 try{
  const {zip,log}=await bridge({action:'repair',ticket,index:Number(value('pairs')),left,right,boardId,edits})
  if(!log?.accepted||!log.after?.ok)throw Error('未通过复验')
  fixed={log,blob:zipBlob(zip)}
  const summary=r=>r.paths+'/'+r.total+' 条路径 · 原理图 DRC '+(r.schematicDrc?'通过':'未通过')+' · PCB DRC '+(r.pcbDrc?'通过':'未通过')
  el('fixResult').textContent=['修复前　'+summary(log.before),...log.changes.map(c=>c.net+' · '+({RESTORE_VIA:'补回过孔',EXTEND_LINE:'延长断线',RESTORE_LINE:'补回线段'})[c.action]),'修复后　'+summary(log.after),log.testOnly?'仅供复核，禁止上电或投产。':'请另核对机械和电气条件。'].join('\n')
  el('saveFixed').hidden=false
  note('修复副本已通过复验，原文件保持不变。')
 }catch(e){el('fixResult').textContent='未导出修复副本 · '+e.message;throw e}
})
el('saveFixed').onclick=()=>run(()=>host().sys_FileSystem.saveFile(fixed.blob,'PinBridge-repaired.zip'))
for(const k of ['message','rewire','adapter'])el(k).oninput=()=>{
 planDirty=true
 showPair()
}
el('next').onclick=()=>run(async()=>{
 const index=Number(value('pairs')),{left,right}=report.pairs[index]
 const message=value('message').trim()
 const limits={rewire:el('rewire').checked,adapter:el('adapter').checked}
 const auto=el('autoBuild').checked
 el('autoBuild').checked=false
 planDirty=true
 showPair()
 note(isAI()?'模型正在核对本轮限制…':'正在按本地规则规划…')
 const reply=await bridge({action:'decide',ticket,index,left,right,message,limits,consent:el('agree').checked})
 ticket=reply.ticket
 turns=reply.turns
 const turn=reply.turn
 planDirty=false
 el('message').value=''
 for(const k of ['rewire','adapter'])el(k).checked=turn.limits[k]
 const labels={DIRECT:'按脚号直通',REWIRE:'调整线序',ADAPTER:'新增转接板',ASK:'待确认',STOP:'停止',BLOCK:'拦截'}
 const article=document.createElement('article'),title=document.createElement('b')
 title.textContent='第 '+turns.length+' 轮 · '+labels[turn.action]+' · '+(turn.model||turn.source)
 article.toggleAttribute('data-hold',!['DIRECT','REWIRE','ADAPTER'].includes(turn.action))
 const order=turn.order?.map(r=>r.join('→')).join('　')
 const lines=[turn.message&&'需求　'+turn.message,turn.reason,order&&'脚号　'+order,turn.review&&'仅供复核，禁止上电或投产。',turn.trace.join(' → ')]
 article.append(title,document.createTextNode('\n'+lines.filter(Boolean).join('\n')))
 el('dialogue').append(article)
 el('dialogue').scrollTop=el('dialogue').scrollHeight
 showPair()
 note('第 '+turns.length+' 轮 · '+labels[turn.action]+' · '+left+' → '+right)
 if(auto&&turn.action==='ADAPTER')await buildNow()
})
reset()
