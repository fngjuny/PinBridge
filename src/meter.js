'use strict'
// Only passive, unpowered, isolated adapters. Cross-check all distinct pad pairs.
function points(plan){
 const pins=plan.paths.flatMap(p=>['J1.'+p.input,'J2.'+p.output])
 const steps=[]
 for(let i=0;i<pins.length;i++)for(let j=i+1;j<pins.length;j++){
  const connected=(i%2===0&&j===i+1)
  steps.push({key:pins[i]+' / '+pins[j],connected,net:connected?plan.paths[i/2].net:''})
 }
 return steps.sort((a,b)=>Number(b.connected)-Number(a.connected))
}
function evaluate(plan,record){
 if(!plan.boardId||record?.boardId!==plan.boardId||record.type!=='pinbridge-meter-v1')throw Error('记录格式或板号不符')
 if(!['simulation','manual'].includes(record.mode)||typeof record.serial!=='string'||record.serial.length>80)throw Error('记录来源或实物编号无效')
 const {readings,maxOhms,minOhms}=record
 if(!Number.isFinite(maxOhms)||maxOhms<0||!Number.isFinite(minOhms)||minOhms<=maxOhms)throw Error('请核实两项电阻判据')
 if(!readings||Array.isArray(readings)||typeof readings!=='object')throw Error('需要逐对测量数据')
 const list=points(plan)
 const valid=new Set(list.map(p=>p.key))
 for(const key of Object.keys(readings))if(!valid.has(key))throw Error('存在不属于此板的测点')
 const issues=[]
 let done=0
 for(const {key,connected} of list){
  if(!Object.hasOwn(readings,key))continue
  const r=readings[key]
  if(r!=='OL'&&(!Number.isFinite(r)||r<0))throw Error(key+' 读数无效')
  done++
  if(connected&&(r==='OL'||r>maxOhms))issues.push(key+' 疑似断路或电阻过高')
  if(!connected&&r!=='OL'&&r<minOhms)issues.push(key+' 疑似短路或绝缘不足')
 }
 const simulation=record.mode==='simulation'
 const complete=done===list.length&&(simulation||!!record.serial.trim())
 const status=issues.length?'FAIL':complete?'PASS':'INCOMPLETE'
 return {status,physical:simulation?'UNTESTED':status,mode:record.mode,total:list.length,done,issues}
}
function simulate(plan,fault='none'){
 const readings={}
 const list=points(plan)
 for(const p of list)readings[p.key]=p.connected?0.3:'OL'
 if(fault==='open')readings[list[0].key]='OL'
 if(fault==='short'){
  const nets=plan.paths.slice(0,2)
  for(const a of ['J1.'+nets[0].input,'J2.'+nets[0].output])
   for(const b of ['J1.'+nets[1].input,'J2.'+nets[1].output])readings[a+' / '+b]=0.2
 }
 return {type:'pinbridge-meter-v1',mode:'simulation',boardId:plan.boardId,serial:'',maxOhms:2,minOhms:1000000,readings}
}
function draw(board,layerFilter=0,netFilter=""){
 const {width:w,height:h,pads,lines,vias}=board
 const traces=lines.filter(([net,layer])=>(!layerFilter||layer===layerFilter)&&(!netFilter||net===netFilter)).sort((a,b)=>b[1]-a[1]).map(([,layer,x1,y1,x2,y2,t])=>
  '<path d="M'+x1+' '+(h-y1)+' L'+x2+' '+(h-y2)+'" fill="none" stroke="'+(layer===1?'#ff9c61':'#59cbff')+'" stroke-width="'+t+'" stroke-linecap="round"/>').join('')
 const pad=(x,y,r,d)=>'<circle cx="'+x+'" cy="'+(h-y)+'" r="'+r+'" fill="#ffe09b"/><circle cx="'+x+'" cy="'+(h-y)+'" r="'+d+'" fill="#081927"/>'
 const label=(x,y,s)=>'<text x="'+x+'" y="'+y+'" fill="white" text-anchor="middle" font-size="34" font-family="monospace">'+s+'</text>'
 const land=(p,x,y)=>{
  if(!p)return pad(x,y,30,20)
  const shape=p.shape==='ELLIPSE'?'<ellipse cx="'+x+'" cy="'+(h-y)+'" rx="'+p.w/2+'" ry="'+p.h/2+'" fill="#ffe09b"/>':
   '<rect x="'+(x-p.w/2)+'" y="'+(h-y-p.h/2)+'" width="'+p.w+'" height="'+p.h+'" fill="#ffe09b"/>'
  return shape+(p.hole?'<circle cx="'+x+'" cy="'+(h-y)+'" r="'+p.hole/2+'" fill="#081927"/>':'')
 }
 const left=pads[0][3],right=pads[1][3]
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'"><rect width="100%" height="100%" rx="16" fill="#103d40"/>'+traces+
 vias.map(([,x,y])=>pad(x,y,13,6)).join('')+pads.map(([ref,num,net,x,y],i)=>'<g opacity="'+(netFilter&&netFilter!==net?0.25:1)+'">'+land(board.shapes?.[i],x,y)+
 ((board.shapes?.some((p,j)=>j>1&&Math.abs(p.y-board.shapes[j-2].y)<38)&&num!==1)?'':label(ref==='J1'?55:w-55,h-y+12,num))+'</g>').join('')+
 label(left,103,'J1')+label(right,103,'J2')+label(w/2,103,'PB '+pads.length/2+'P')+label(w/2,h-60,board.testOnly?'TEST ONLY':'PINBRIDGE')+'</svg>'
}
// Inlined into the generated report. Keep this function self contained.
function start(plan){
 const el=id=>document.getElementById(id)
 const checklist=points(plan),entry=el('entry'),table=el('table')
 let record,shown=[],page=0
 const blank=()=>({type:'pinbridge-meter-v1',mode:'manual',boardId:plan.boardId,serial:'',maxOhms:2,minOhms:1000000,readings:{}})
 let manual=blank()
 const info=msg=>{el('note').textContent=msg}
 function update(){
  const manualMode=record.mode==='manual'
  el('source').textContent=manualMode?'人工录入 · 通断检查':'模拟演练 · 未测实板'
  entry.hidden=!manualMode
  el('save').disabled=true
  try{
   if(manualMode){
    record.maxOhms=el('max').value===''?null:Number(el('max').value)
    record.minOhms=el('min').value===''?null:Number(el('min').value)
    record.serial=el('serial').value.trim()
   }
   const r=evaluate(plan,record)
   el('progress').value=r.done/r.total
   el('count').textContent=r.done+' / '+r.total+' 对'
   el('verdict').textContent=(manualMode?'人工记录':'模拟')+({PASS:'通过',FAIL:'异常',INCOMPLETE:'未完成'}[r.status])
   el('verdict').dataset.state=r.status
   el('issues').textContent=r.issues.slice(0,12).join('\n')+(r.issues.length>12?'\n另有 '+(r.issues.length-12)+' 项':'')
   el('save').disabled=!manualMode
   info(manualMode&&!record.serial?'实测需填写实物编号，所有测点均需记录。':manualMode?'只核对录入的电阻数据。请另行验证通信。':'模拟读数只作练习，不能导出为实测结果。')
  }catch(e){
   el('verdict').textContent='输入待核对'
   el('verdict').dataset.state='FAIL'
   el('issues').textContent=''
   info(e.message)
  }
 }
 function render(){
  table.replaceChildren()
  const count=Math.max(1,Math.ceil(shown.length/25))
  page=Math.max(0,Math.min(page,count-1))
  el('page').textContent=(page+1)+' / '+count
  el('prev').disabled=!page
  el('next').disabled=page+1>=count
  for(const {key,connected,net} of shown.slice(page*25,page*25+25)){
   const tr=table.insertRow()
   tr.insertCell().textContent=key
   tr.insertCell().textContent=connected?'导通 · '+net:'隔离'
   const input=document.createElement('input')
   input.value=record.readings[key]??''
   input.disabled=record.mode!=='manual'
   input.placeholder='Ω 或 OL'
   input.setAttribute('aria-label',key)
   input.oninput=()=>{
    const value=input.value.trim().toUpperCase()
    if(!value)delete record.readings[key]
    else record.readings[key]=value==='OL'?'OL':/^\d+(?:\.\d+)?$/.test(value)?Number(value):null
    update()
   }
   tr.insertCell().append(input)
  }
  update()
 }
 function filter(){
  shown=checklist.filter(p=>el('filter').value==='all'||(el('filter').value==='wire'?p.connected:!p.connected))
  page=0;render()
 }
 function mode(m){
  record=m==='manual'?manual:simulate(plan,m)
  el('mode').value=m
  for(const [id,k] of [['max','maxOhms'],['min','minOhms'],['serial','serial']])el(id).value=record[k]??''
  filter()
 }
 el('mode').onchange=()=>mode(el('mode').value)
 el('filter').onchange=filter
 el('prev').onclick=()=>{page--;render()}
 el('next').onclick=()=>{page++;render()}
 entry.oninput=update
 el('save').onclick=()=>{
  if(record.mode!=='manual')return
  const summary=evaluate(plan,record)
  const url=URL.createObjectURL(new Blob([JSON.stringify({...record,summary},null,2)],{type:'application/json'}))
  const a=document.createElement('a');a.href=url;a.download='PinBridge-'+plan.boardId+'-meter.json';a.click()
  setTimeout(()=>URL.revokeObjectURL(url),1500)
 }
 el('load').onchange=async e=>{
  try{
   const file=e.target.files[0]
   if(!file||file.size>1000000)throw Error('请选择小于 1 MB 的测量 JSON')
   const data=JSON.parse(await file.text())
   if(data.mode!=='manual')throw Error('不能将模拟记录导入实测')
   evaluate(plan,data)
   if(Object.keys(manual.readings).length&&!confirm('导入会替换当前人工记录，请确认已保存。'))return
   manual={...blank(),readings:data.readings,serial:data.serial,minOhms:data.minOhms,maxOhms:data.maxOhms}
   mode('manual')
  }catch(err){info('导入失败 · '+err.message)}
  finally{e.target.value=''}
 }
 mode('manual')
}
function sheet(plan,board){
 if(!/^[a-f0-9]{16}$/.test(plan.boardId))throw Error('PCB 编号无效')
 const spec=JSON.stringify({boardId:plan.boardId,paths:plan.paths.map(({input,output,net})=>({input,output,net}))}).replaceAll('<','\\u003c')
 return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>PinBridge · 转接板通断验收</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f2f6f7;color:#123142;font:15px/1.6 system-ui,"Microsoft YaHei",sans-serif}
header{background:#0e2739;color:white;padding:20px max(4vw,20px)}header b{color:#65e3cb}h1{margin:4px 0;font-size:24px}
main{display:grid;grid-template-columns:32% 1fr;gap:20px;width:min(1180px,94%);margin:20px auto}
section,aside{background:white;padding:22px;border-radius:14px;align-self:start;min-width:0}
svg{width:100%;display:block;max-height:55vh}h2{margin:0 0 12px;font-size:18px}
input,button,select,.button{color:#173847;background:white;border:1px solid #bad1d6;padding:8px 10px;font:inherit;border-radius:7px;max-width:100%}
button,select,.button{cursor:pointer}#save{background:#046c61;color:white}button:disabled{opacity:.45;cursor:default}
.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:12px 0}input{width:120px}
#verdict{margin-left:auto;color:#8c5100;font-weight:bold}[data-state=FAIL],#issues{color:#ac3215!important}[data-state=PASS]{color:#006855!important}
progress{width:100%;accent-color:#008b78}small,#note{color:#436474}pre{white-space:pre-wrap;font:inherit}
table{width:100%;border-collapse:collapse;text-align:left;font-size:14px}td,th{padding:7px;border-bottom:1px solid #e2ebee;overflow-wrap:anywhere}
th{background:#f1f7f7}td input{width:105px}#entry{background:#eef7f6;padding:10px;border-radius:9px}label{display:inline-block;margin:4px}
@media(max-width:770px){main{display:block}aside{margin-bottom:12px}section,aside{padding:14px}svg{max-height:280px}td{padding:5px}td input{width:80px}}
</style><header><b>PinBridge 对针　/　PCB</b><h1>${plan.size} 针转接板 · 通断验收</h1>设计编号　${plan.boardId}</header>
<main><aside>${plan.testOnly?'<p style="color:#a33"><b>仅供复核 · 不可投产或上电</b></p>':''}<h2>元件面视图 · 上方为 1 脚</h2>${draw({...board,testOnly:plan.testOnly})}
<p>橙色为顶层，蓝色为底层。示意图按布线数据绘制，不含全部制造细节。</p>
<p>仅用于已断电、断开外部设备的无源裸板。先检查表笔及量程，按仪表和项目规范核实阈值。示例值仅供演练。</p>
<small>导通读数 ≤ 上限，隔离读数 ≥ 下限。OL 表示超量程，须确认量程覆盖隔离下限。检查每一对不同焊盘，包括同侧相邻脚。未输入的项按未测处理。</small>
<p>本页离线运行，刷新前请导出记录。通断合格不能证明上电安全或 I²C、SPI 通信正常。</p></aside>
<section><div class="row"><select id="mode" aria-label="检查方式"><option value="manual">实板 · 人工录入</option><option value="none">模拟 · 正常</option><option value="open">模拟 · 断路</option><option value="short">模拟 · 短路</option></select><b id="source"></b><span id="verdict"></span></div>
<div id="entry"><label>实物编号 <input id="serial" maxlength="80" placeholder="如 PCB-01"></label>
<label>导通上限 Ω <input id="max" type="number" min="0" step="any"></label><label>隔离下限 Ω <input id="min" type="number" min="0" step="any"></label></div>
<div class="row"><b id="count"></b><button id="save">导出记录</button><label class="button">导入 JSON<input id="load" type="file" accept=".json" hidden></label></div>
<progress id="progress" max="1"></progress><small id="note" role="status"></small><pre id="issues"></pre>
<div class="row"><select aria-label="测点筛选" id="filter"><option value="all">所有测点</option><option value="wire">只看导通</option><option value="isolate">只看隔离</option></select><button id="prev">上一页</button><span id="page"></span><button id="next">下一页</button></div>
<table><thead><tr><th>表笔位置</th><th>预期</th><th>读数 Ω</th></tr></thead><tbody id="table"></tbody></table></section></main>
<script>${points.toString()}\n${evaluate.toString()}\n${simulate.toString()}\n(${start.toString()})(${spec})<\/script></html>`
}
module.exports={points,evaluate,simulate,draw,sheet}
