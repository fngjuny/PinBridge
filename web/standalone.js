'use strict'
// Standalone entry. The build wraps this module with the two shared calculation modules.
function createWorkbench(core,schematic,discovery,multi,data){
 const el=id=>document.getElementById(id)
 const win='https://github.com/fngjuny/PinBridge/releases/latest/download/PinBridge.exe'
 const read64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
 const text=s=>new TextEncoder().encode(s)
 const id=()=>Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>n.toString(16).padStart(2,'0')).join('')
 let task,project,urls=[]
 const catalog={}
 for(const [k,j] of Object.entries(data.jobs)){
  catalog[k]={title:j.title,boards:[j.a,j.b].map(p=>p.project.split('/').pop()),ref:[j.a.ref,j.b.ref],volts:j.electrical,
    prompt:j.prompt,cable:j.cable,limits:j.limits}
 }
 catalog.M={title:'自定义',boards:[],prompt:'按填写的四针接口定义检查连接。',ref:['J1','J2'],cable:core.seq,limits:{rewire:true,adapter:true}}
 function init(){
  document.querySelector('.live').textContent='浏览器版'
  document.querySelector('main').insertAdjacentHTML('afterbegin',
   '<div class="webnotice"><div><b>浏览器内计算</b>　无需登录，输入不上传。选择「自定义」可填写自己的针脚。<br><small>网页使用离线规则。实时 AI 和嘉立创 EDA 检查请使用 Windows 版。</small></div><a href="'+win+'">下载 Windows EXE 免安装版 ↓</a></div>')
  el('engine').closest('label').hidden=true
  el('live').closest('label').hidden=true
  el('prompt').readOnly=true
  const opts=['','GND','VCC','SDA','SCL'].map(v=>'<option value="'+v+'">'+(v||'待定')+'</option>').join('')
  const pins=core.seq.map(n=>'<span>'+n+'</span>'+['主控','模块'].map((side,k)=>'<select aria-label="'+side+'第'+n+'脚" id="p'+k+n+'">'+opts+'</select>').join('')).join('')
  const fields=['主控供电','总线上拉','模块输入下限','模块输入上限','主控总线下限','主控总线上限','模块总线下限','模块总线上限']
  const volts=fields.map((v,i)=>'<label>'+v+'<input type="number" inputmode="decimal" min="0" step="any" placeholder="待确认" id="v'+i+'"></label>').join('')
  el('files').insertAdjacentHTML('afterend','<div hidden id="manual"><small>仅限主控供电、模块受电。请根据两端已核实的接口定义填写。</small><div class="pins"><b>针</b><b>主控 J1</b><b>模块 J2</b>'+pins+'</div><b>电压条件（V）</b><div class="volts">'+volts+'</div><label><input type="checkbox" id="confirmed">已核对供电方向、针号及两端允许的电压范围</label></div>')
  el('manual').addEventListener('input',e=>{if(e.target.id!=='confirmed')el('confirmed').checked=false})
 }
 function configure(k){
  el('files').hidden=k==='M'
  el('manual').hidden=k!=='M'
  el('prompt').closest('label').hidden=k==='M'
 }
 function manual(body){
  const volts=i=>el('v'+i).valueAsNumber
  const basis=el('confirmed').checked?'使用者手动核定':''
  const ends=[0,1].map(k=>({ref:'J'+(k+1),links:core.seq.map(pin=>{
    const role=el('p'+k+pin).value||null
    return {pin,role,net:role?'PIN_'+pin:'',evidence:[],peers:[]}
  })}))
  const electrical={aMode:'source',bMode:'sink',voltage:volts(0),pullup:volts(1),allowed:[volts(2),volts(3)],
    aLogic:[volts(4),volts(5)],bLogic:[volts(6),volts(7)],sourceBasis:basis,sinkBasis:basis,logicBasis:basis}
  const facts=core.inspectEnds({electrical,cable:body.cable},ends)
  facts.missing=facts.missing.filter(m=>!m.includes('器件脚号依据'))
  if(ends.some(end=>end.links.some(p=>!p.role)))facts.missing.push('请填写两侧的全部针脚功能')
  if(!basis)facts.missing.push('核对资料后请勾选确认框')
  return facts
 }
 function run(body){
  const key=body.id,model={provider:'浏览器规则（未调用模型）'}
  const meta=catalog[key]
  const limits={rewire:meta.limits.rewire&&body.rewire,adapter:meta.limits.adapter&&body.adapter}
  let facts
  if(key==='M')facts=manual(body)
  else{
   const job=structuredClone(data.jobs[key])
   job.cable=body.cable
   if(key==='E'&&body.supply)Object.assign(job.electrical,{allowed:[3,3.6],sinkBasis:'用户补充的示例模块规格'})
   facts=core.inspect(job,[data.nets[job.a.project],data.nets[job.b.project]])
  }
  const decision=core.decide(facts,limits)
  const r={id:id(),title:meta.title,mode:key==='M'?'manual':'snapshot',engine:'rules',model,decision,
    trace:[key==='M'?'读取手工定义，未读取 EDA 工程':'读取内置网表，追踪端点','检查供电、上拉、已知约束和线序','规则决策 · '+decision.action]}
  project=null
  if(decision.action==='ADAPTER'){
   const g=schematic.compose(decision,data.template.page,data.template.marker,id)
   const check=page=>({...schematic.verify(decision,schematic.templateNet(page)),source:'template'})
   r.check=check(g.page)
   if(!r.check.ok)throw Error('转接复核未通过')
   if(body.negative){
    r.negative=check(schematic.detach(g.page))
    if(r.negative.ok||!r.negative.issues.some(i=>i.includes('J2.4')))throw Error('未定位断线')
   }
   r.trace.push('模板端点与网络复核完成，未执行 EDA DRC')
   r.project='adapter/PinBridge.eprj3'
   project=zipStore({'adapter/PinBridge.eprj3':text(g.marker),'adapter/sch/Schematic1/P1.esch2':text(g.page),...Object.fromEntries(data.template.others.map(([name,raw])=>[name,read64(raw)]))})
  }
  return r
 }
 function api(url,body){
  if(url==='/cases')return catalog
  if(url==='/results/sample-C/result.json')return data.saved
  if(url==='/run'){task=run(body);return {key:task.id}}
  if(task&&url==='/task/'+task.id)return {result:task}
  throw Error('请重新选择示例')
 }
 function links(r,archived){
  urls.forEach(x=>URL.revokeObjectURL(x));urls=[]
  const downloads={'result.json':new Blob([JSON.stringify(r,null,2)],{type:'application/json'}),'project.zip':project}
  if(archived){
   for(const [file,type] of [['project.zip','application/zip'],['preview.png','image/png'],['adapter.enet','application/octet-stream']]){
    downloads[file]=new Blob([read64(data.archive[file])],{type})
   }
  }
  for(const link of el('details').querySelectorAll('a')){
   const file=link.getAttribute('href').split('/').pop()
   const url=URL.createObjectURL(downloads[file])
   urls.push(url)
   link.href=url
   if(link.hasAttribute('download'))link.download='PinBridge-'+file
  }
 }
 function scan(request){
  if(request.mode==='record')return multi.describe(data.savedScan)
  const inputs=request.mode==='net'?request.inputs:data.demo
  const boards=inputs.map(x=>({name:x.name,...discovery.project(discovery.inventory(x.net))}))
  return multi.describe({boards,pairs:discovery.match(boards),engine:'rules'})
 }
 async function generate(report,index){
  const plan=multi.planFor(report,index)
  if(typeof DecompressionStream==='undefined')throw Error('请使用支持 gzip 解压的新版浏览器或 Windows 免安装版')
  const packed=read64(data.headers[plan.size])
  const stream=new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))
  const template=await new Response(stream).json()
  const {graph,check,board}=multi.compose(plan,template,id)
  const entries=Object.entries(multi.files(plan,graph)).map(([k,v])=>[k,text(v)])
  const blob=zipStore(Object.fromEntries(entries))
  const pcbSvg=multi.preview(plan)
  return {plan,board,pcbSvg,check:{...check,source:'template'},blob}
 }
 return {api,init,configure,links,scan,generate}
}

// Fixed project files and optional routing manifest. ZIP store mode works offline without external libraries.
function zipStore(entries){
 const parts=[],index=[]
 const u16=n=>[n&255,n>>>8&255]
 const u32=n=>[...u16(n),...u16(n>>>16)]
 let off=0
 for(const [file,bytes] of Object.entries(entries)){
  const name=new TextEncoder().encode(file)
  let crc=-1
  for(const byte of bytes){
   crc^=byte
   for(let i=0;i<8;i++)crc=crc&1?(crc>>>1)^0xedb88320:crc>>>1
  }
  const common=[...u16(20),...u16(0),...u16(0),...u16(0),...u16(33),...u32(~crc),
   ...u32(bytes.length),...u32(bytes.length),...u16(name.length),...u16(0)]
  const header=new Uint8Array([...u32(0x04034b50),...common])
  parts.push(header,name,bytes)
  index.push(new Uint8Array([...u32(0x02014b50),...u16(20),...common,...Array(10).fill(0),...u32(off)]),name)
  off+=header.length+name.length+bytes.length
 }
 const count=Object.keys(entries).length,len=index.reduce((s,b)=>s+b.length,0)
 const end=new Uint8Array([...u32(0x06054b50),...u32(0),...u16(count),...u16(count),...u32(len),...u32(off),...u16(0)])
 return new Blob([...parts,...index,end],{type:'application/zip'})
}

if(typeof module!=='undefined')module.exports={zipStore}
