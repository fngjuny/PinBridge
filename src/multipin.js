'use strict'
const native=require('./footprints')
const {sheet}=require('./meter')
const {layout,composeBoard}=require('./pcb')
const {compare,assess}=require('./discovery')
const {parse}=require('./core')
const {rows,stringify}=require('./schematic')

const order=(a,b)=>a.num.localeCompare(b.num,'en',{numeric:true})||a.num.localeCompare(b.num,'en')
function validate(plan){
 const n=plan?.size
 if(plan?.type!=='pinbridge-passive-v1'||!Number.isInteger(n)||n<2||n>40||plan.paths?.length!==n)
  throw Error('多针转接基准无效')
 const unique=key=>new Set(plan.paths.map(p=>p[key])).size===n
 if(!['input','output','net','from','to'].every(unique)||plan.paths.some(p=>![p.input,p.output].every(i=>Number.isInteger(i)&&i>0&&i<=n)||!/^PB_[0-9]{2}_[A-Z0-9_]+$/.test(p.net)))
  throw Error('针脚映射不完整或网络重复')
}
function planFor(report,index){
 const pair=report?.pairs?.[index]
 if(!pair||!Number.isInteger(index))throw Error('请先选择一个有效的接口组合')
 const [first,second=first]=report.boards
 const a=first.connectors.find(c=>c.ref===pair.left)
 const b=second.connectors.find(c=>c.ref===pair.right)
 if(!a||!b||a===b)throw Error('无法定位两端连接器')
 const risk=assess(report.boards,a,b)
 if(risk.blocked)throw Error('源原理图 DRC 未通过，存在错误、阻断警告或缺少详情')
 const count=a.pins.length
 if(count!==b.pins.length)throw Error('两端针数不同，需要先确定未接针脚的处理方式')
 if(count<2||count>40)throw Error('转接模板支持每端 2–40 针')
 const fresh=compare(a,b)
 // A same-sheet mirror copies existing nets only. Never infer a supply voltage.
 const mirror=report.boards.length===1&&typeof first.drc==='boolean'&&fresh.issues.length>0&&fresh.matched===count&&fresh.signal>0&&
  fresh.status!=='BLOCK'&&pair.status!=='BLOCK'&&[...fresh.issues,...pair.issues].every(x=>x==='供电电压标注不完整')&&
  a.pins.every(p=>b.pins.find(q=>q.num===fresh.rows.find(r=>r.from===p.num)?.to)?.net===p.net)
 if(!mirror&&(fresh.status!=='CANDIDATE'||pair.status!=='CANDIDATE'))
  throw Error([...new Set([...fresh.issues,...pair.issues])].join('。')||'接口匹配待确认')
 for(const port of [a,b]){
  if(new Set(port.pins.map(p=>p.net)).size!==count)throw Error('存在共用网络，请先确认分支接法')
  if(port.pins.some(p=>!p.num.trim()||!p.net||!p.role||p.role==='NC'||p.source!=='网表'))throw Error('存在空脚、未连接或仅由 AI 推断的针脚')
 }
 const left=[...a.pins].sort(order),right=[...b.pins].sort(order)
 const paths=left.map((pin,i)=>{
  const r=fresh.rows.find(x=>x.from===pin.num)
  const j=right.findIndex(p=>p.num===r.to)
  if(j<0||pair.rows.find(x=>x.from===pin.num)?.to!==r.to)throw Error('接线目标与原网表不一致')
  const role=pin.role==='POWER'&&pin.voltage!=null?'V'+String(pin.voltage).replace('.','_'):pin.role
  const suffix=pin.role===right[j].role?role:role+'_TO_'+right[j].role
  return {from:pin.num,input:i+1,output:j+1,to:right[j].num,role:pin.role,targetRole:right[j].role,
   sourceNet:pin.net,targetNet:right[j].net,net:'PB_'+String(i+1).padStart(2,'0')+'_'+suffix}
 })
 const plan={type:'pinbridge-passive-v1',size:count,left:a.ref,right:b.ref,boards:[first.name,second.name],
  note:'通用 2.54 mm 单排针，按脚号自然顺序映射，假设两端均使用一一对应的线缆。请核实机械配合、电源方向、信号电平与复用。',paths}
 if(risk.review||mirror){
  plan.testOnly=true
  plan.sourceRisk=risk.details
  plan.note='仅供复核，禁止投产或上电。'+(mirror?'复制同一原理图已有网络，不推断供电电压。':'源图存在属性警告。')+plan.note
 }
 native.prepare(plan,report.boards,[a,b])
 validate(plan)
 return plan
}
function endpoints(records,n){
 const labels=new Map(),wires=[]
 for(const [h,v] of records){
  if(h.type==='ATTR'&&v?.key==='NET'){
   if(labels.has(v.parentId))throw Error('网络标签重复')
   labels.set(v.parentId,v)
  }
  if(h.type==='LINE'&&v.lineGroup)wires.push(v)
 }
 if(wires.length!==2*n||labels.size!==2*n)throw Error('转接图引线或标签数量不符')
 const used=new Set()
 return wires.map(w=>{
  const left=w.startX===540
  const pin=n-(w.startY-490)/70
  const label=labels.get(w.lineGroup)
  const key=(left?'J1.':'J2.')+pin
  if(!label||!Number.isInteger(pin)||pin<1||pin>n||used.has(key)||w.startY!==w.endY||
     (left?w.endX!==850:w.startX!==1040||w.endX!==1350))throw Error('引线端点异常 '+key)
  used.add(key)
  return {left,pin,label,y:w.startY}
 })
}
function compose(plan,base,randomId){
 validate(plan)
 const records=rows(base.page)
 const pageAt=records.findIndex(([h,v])=>h.type==='DOCHEAD'&&v.docType==='SCH_PAGE')
 if(pageAt<0)throw Error('缺少原理图页')
 if(!records.slice(pageAt+1).some(([h])=>h.type==='CANVAS'))
  records.splice(pageAt+1,0,[{type:'CANVAS',ticket:1,id:'CANVAS'},{originX:0,originY:0,yAxisDirection:'up'}])
 for(const {left,pin,label,y} of endpoints(records,plan.size)){
  const route=plan.paths.find(p=>(left?p.input:p.output)===pin)
  Object.assign(label,{value:route.net,x:left?575:1065,y:y+13,fontSize:12})
 }
 let page=stringify(records),marker=base.marker,cfg=base.cfg,pcb=base.pcb
 const profile=JSON.parse(marker).profile
 for(const old of [...Object.keys(profile.boards),...Object.keys(profile.schematics),...Object.keys(profile.sheets),...Object.keys(profile.pcbs)]){
  const id=randomId()
  marker=marker.replaceAll(old,id)
  page=page.replaceAll(old,id)
  cfg=cfg.replaceAll(old,id)
  pcb=pcb.replaceAll(old,id)
 }
 plan.boardId=Object.keys(JSON.parse(marker).profile.pcbs)[0]
 if(plan.footprints){
  page=native.embed(page,plan)
  pcb=native.embed(pcb,plan)
 }
 const board=composeBoard(plan,pcb,randomId)
 const graph={marker,page,cfg,vars:base.vars,pcb:board.pcb}
 const check=verify(plan,templateNet(page,plan.size))
 if(!check.ok)throw Error('转接图端点检查失败 '+check.issues.join('；'))
 return {graph,check,board:board.board}
}
function templateNet(page,n){
 const part=Designator=>({props:{Designator},pinInfoMap:{}})
 const components={J1:part('J1'),J2:part('J2')}
 for(const e of endpoints(rows(page),n))components[e.left?'J1':'J2'].pinInfoMap[e.pin]={net:e.label.value}
 return {components}
}
function verify(plan,net){
 validate(plan)
 const {byRef,nodes}=parse(net),issues=[]
 if(byRef.size!==2||nodes.size!==plan.size||['J1','J2'].some(id=>Object.keys(byRef.get(id)?.pinInfoMap||{}).length!==plan.size))
  issues.push('连接器、针脚或独立网络数量不符')
 const paths=plan.paths.map(p=>{
  const name=byRef.get('J1')?.pinInfoMap?.[p.input]?.net
  const dest=byRef.get('J2')?.pinInfoMap?.[p.output]?.net
  const ok=!!name&&name===dest&&nodes.get(name)?.length===2&&name===p.net
  if(!ok)issues.push(p.role+' J1.'+p.input+' → J2.'+p.output+' 错接、断开、改名或并网')
  return {input:p.input,output:p.output,net:name,ok}
 })
 return {ok:!issues.length,paths,issues}
}
function preview(plan,layer=0,net=''){
 return require('./meter').draw({...layout(plan),testOnly:plan.testOnly},layer,net)
}
function files(plan,graph){
 return {'board-check.html':sheet(plan,layout(plan)),'adapter/pcb/PCB1.epcb2':graph.pcb,'adapter/PinBridge.eprj3':graph.marker,'adapter/sch/Schematic1/P1.esch2':graph.page,
  'adapter/sch/Schematic1/Schematic1.ecfg':graph.cfg,'adapter/sch/Schematic1/Schematic1.evar':graph.vars,
  'routes.json':JSON.stringify(plan,null,2)+'\n'}
}
function describe(report){
 const pairs=report.pairs.map((pair,i)=>{
  let build
  try{
   const plan=planFor(report,i)
   build={size:plan.size,paths:plan.paths}
  }catch(e){build={reason:e.message}}
  return {...pair,build}
 })
 return {...report,pairs}
}
module.exports={preview,validate,planFor,compose,templateNet,verify,files,describe}
