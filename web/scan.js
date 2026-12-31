'use strict'
;(()=>{
 const panel=$('scanPanel')
 const on=()=>location.hash==='#scan'
 function toggle(){
  panel.hidden=!on()
  document.querySelector('main').hidden=on()
  for(const [button,active] of [[$('fourMode'),!on()],[$('scanMode'),on()]]){
   button.classList.toggle('on',active)
   button.setAttribute('aria-pressed',String(active))
  }
 }
 $('fourMode').onclick=()=>location.hash='four'
 $('scanMode').onclick=()=>location.hash='scan'
 window.addEventListener('hashchange',toggle)
 toggle()
 panel.innerHTML='<div class="intro"><h1>整图识别与接口匹配</h1><span class="muted">扫描全部器件　/　按网络追踪引脚　/　比较连接器</span></div>'+
 '<div class="layout"><aside><h2>原理图来源</h2><label>选择输入<select id="scanSource">'+
 '<option value="example">双板示例 · 8 / 6 / 2 针</option><option value="net">导入整图网表 .enet</option>'+
 (browser?'':'<option value="two">选择两份 .eprj3 工程</option><option value="one">选择一份 .eprj3 工程</option><option value="live">示例工程 · 实时读取 EDA</option>')+
 '<option value="record">回看已保存的 AI 实测</option></select></label>'+
 '<label id="scanUpload" hidden>选择 1 或 2 份 JLCEDA 网表<input type="file" accept=".enet,.json" multiple id="scanFiles"></label>'+
 '<div class="scanNote" id="scanInput"></div>'+
 '<label id="scanLabel">分析方式<select id="scanEngine"><option value="rules">离线规则</option>'+
 (browser?'':'<option value="codex">Codex · AI 识别</option><option value="api">兼容 API · AI 识别</option>')+'</select></label>'+
 '<p class="sub" id="scanPrivacy"></p><button id="scanRun">开始识别</button>'+
 (browser?'<a class="desktopLink" href="https://github.com/fngjuny/PinBridge/releases/latest/download/PinBridge.exe">下载 Windows EXE，直接读取工程 ↗</a>':'')+
 '<hr><small>结果只表示功能对应关系。请核实电源方向、总线电平、器件复用、连接器方向和实际线序。两端各 2–40 针、针数相同且功能唯一时可生成转接图，保留原工程。</small></aside>'+
 '<section id="scanResults" aria-live="polite"></section></div>'
 const source=$('scanSource'),files=$('scanFiles'),engine=$('scanEngine'),start=$('scanRun'),out=$('scanResults')
 let download,blobURL
 const status={CANDIDATE:'功能对应',PARTIAL:'部分对应',BLOCK:'电压冲突',REVIEW:'待确认'}
 function clear(){
  if(download)URL.revokeObjectURL(download)
  const mode=source.value,record=mode==='record'
  $('scanUpload').hidden=mode!=='net'
  $('scanLabel').hidden=record||!!browser
  $('scanInput').textContent=({example:'主控板和扩展板各有三个接口。选择 J1 → CN8 或 P2 → J9，试生成 8 针或 6 针转接图。',net:'选择一份时比较同图不同接口，两份时按板间比较。',two:'点击后分别选择主控和模块的本地工程。',one:'点击后选择一个工程，扫描同一原理图的所有图页。',live:'从示例工程副本实时导出两份网表并执行原理图 DRC。',record:'查看公开样例上 Codex 和 EDA 的实测结果，不启动新任务。'})[mode]
  $('scanPrivacy').textContent=record?'':browser?'浏览器本地分析，不上传网表。实时 AI 请使用 Windows 版。':engine.value==='rules'?'本机解析，不调用模型。':'将把两端器件、型号、封装、脚号及网络摘要发给所选模型。请确认这些资料可以发送。'
  start.textContent=record?'查看实测记录':engine.value==='rules'?'开始识别与匹配　→':'开始 AI 识别　→'
  out.innerHTML='<article class="scanWelcome"><div class="eyebrow">PINBRIDGE　 /　 CONNECTOR SCAN</div><h2>从整张图找接口</h2><p>无需提前指定连接器位号或针数。检查每个候选的针脚与同网器件，确认匹配后可生成独立的原理图、双层 PCB 和离线通断验收页。</p><div class="scanSteps"><b>01　器件清单</b><b>02　接口候选</b><b>03　逐针对照</b></div></article>'
 }
 source.onchange=engine.onchange=files.onchange=clear
 clear()
 const proof=p=>p.peers.map(v=>esc(v.ref+'.'+v.num+' '+v.name)).join('、')+(p.peerCount>p.peers.length?' 等 '+p.peerCount+' 个':'')
 function adapterHTML(pair){
  const b=pair.build
  if(!b?.size)return '<div class="gate"><b>暂不生成转接图</b>　'+esc(b?.reason||'连接关系待核实')+'</div>'
  const power=b.paths.some(p=>p.input!==p.output&&['GND','POWER','AGND','DGND'].includes(p.role))
  return '<section class="generator"><div class="row"><h3>双层转接板　'+b.size+' 针 × 2</h3><button id="makeAdapter">生成原理图与 PCB</button></div>'+
   (power?'<p class="banner bad">电源或地线位置不同，勿用直通线直接连接原板。</p>':'')+
   '<small>通用 2.54 mm 单排针，两侧按脚号顺序一一接入。请核实线缆、插接方向和电气条件。</small>'+
   (browser?'':'<label><input type="checkbox" id="checkEDA">生成后调用嘉立创 EDA 回读网表并执行 DRC</label>')+
   '<div id="multiResult" aria-live="polite"></div></section>'
 }
 function bindAdapter(r,index){
  const button=$('makeAdapter')
  if(!button)return
  const zone=$('multiResult')
  const live=$('checkEDA')
  if(live){
   live.checked=source.value==='live'||source.value==='one'||source.value==='two'
   live.onchange=()=>{zone.innerHTML='';button.textContent='生成原理图与 PCB'}
  }
  button.onclick=async()=>{
   const controls=[button,$('scanPairs'),live,source,engine,start,files].filter(Boolean)
   controls.forEach(e=>e.disabled=true)
   const native=!!live?.checked
   zone.innerHTML='<p>'+ (native?'正在生成并调用本机 EDA 复核，请稍候…':'正在建立转接网络并核对端点…')+'</p>'
   try{
    const result=browser?await browser.generate(r,index):await api('/generate',{scanId:r.scanId,index,live:native})
    const {plan,check}=result
    if(!check.ok||check.paths.length!==plan.size)throw Error('逐针复核未通过')
    if(blobURL)URL.revokeObjectURL(blobURL)
    blobURL=browser?URL.createObjectURL(result.blob):null
    const base='/results/'+result.id+'/'
    const title=check.source==='eda'?'EDA 网表回读与 DRC 通过':'模板端点复核通过，未运行 EDA DRC'
    zone.innerHTML='<div class="row"><b>'+check.paths.length+'/'+plan.size+'　'+title+'</b><a id="multiZip" href="'+(blobURL||base+'project.zip')+'" download="PinBridge-'+plan.size+'pin.zip">下载转接工程 ZIP ↓</a></div>'+
     '<p>双层 PCB　'+result.board.widthMm+' × '+result.board.heightMm+' mm　·　'+result.board.tracks+' 段走线　·　'+result.board.vias+' 个过孔　·　'+(result.board.drc?'PCB DRC 通过':'未运行 PCB DRC')+'</p><small>解压后打开 adapter/PinBridge.eprj3。打开 board-check.html 预览布局，模拟断路与短路或录入读数。实板未测。</small>'+
     '<details open><summary>PCB 布局预览 · 顶层橙色 / 底层蓝色</summary><p>'+esc(plan.note)+'</p><img alt="PCB 布局预览" style="width:100%;max-height:440px" src="data:image/svg+xml;charset=utf-8,'+encodeURIComponent(result.pcbSvg)+'"></details>'+
     (browser?'':'<p class="sub">工程位置　runs/'+esc(result.id)+'/adapter/PinBridge.eprj3</p>')+
     (native?'<p><a href="'+base+'adapter.enet" download>回读网表</a>'+(result.preview?'<a target="_blank" rel="noopener" href="'+base+'preview.png">原理图预览</a>':'')+'</p>':'')+
     '<details open><summary>转接板逐针对照</summary><table><tr><th>原端 '+esc(plan.left)+'</th><th>J1 → J2</th><th>目标 '+esc(plan.right)+'</th><th>转接板网络</th></tr>'+
     plan.paths.map(p=>'<tr><td>'+esc(p.from)+'</td><td>'+p.input+' → '+p.output+'</td><td>'+esc(p.to)+'</td><td>'+esc(p.net)+'</td></tr>').join('')+'</table></details>'
    button.textContent='重新生成'
   }catch(e){zone.innerHTML='<p class="banner bad error">'+esc(e.message)+'</p>'}
   finally{controls.forEach(e=>e.disabled=false)}
  }
 }
 function renderScan(r,record){
  const [first,second=first]=r.boards
  download=URL.createObjectURL(new Blob([JSON.stringify(r,null,2)],{type:'application/json'}))
  const inventory=r.boards.map((b,i)=>'<article><div class="row"><h3>'+('AB'[i])+'　'+esc(b.name)+'</h3><small>'+b.components+' 个器件 · '+b.connectors.length+' 个接口候选'+(b.pages?' · '+b.pages+' 页':'')+(typeof b.drc==='boolean'?' · DRC '+(b.drc?'通过':'未通过'):' · 未运行 DRC')+'</small></div>'+
   (b.drc===false?'<div class="banner bad">'+esc((b.violations||[]).map(v=>v.rule||v).join('、'))+'</div>':'')+
   (b.connectors.length?'':'<p>未定位到连接器，请确认网表内容或尝试 AI 识别。</p>')+
   b.connectors.map(c=>'<details><summary>'+esc(c.ref)+'　'+c.pins.length+' 针　'+esc(c.label)+'　<small>'+esc(c.reason)+(c.uncertain?' · 需确认':'')+'</small></summary><p>'+esc(c.footprint)+' '+esc(c.ai)+'</p>'+
   '<table><tr><th>脚</th><th>网名</th><th>功能</th><th>依据</th><th>同网器件</th></tr>'+c.pins.map(p=>'<tr><td>'+esc(p.num)+'</td><td>'+esc(p.net||'—')+'</td><td>'+esc(p.role||'?')+'</td><td>'+esc(p.source)+' '+esc(p.hint)+'</td><td>'+proof(p)+'</td></tr>').join('')+'</table></details>').join('')+b.warnings.map(w=>'<small>'+esc(w)+'</small>').join('')+'</article>').join('')
  out.innerHTML=(record?'<div class="saved">已保存的 AI 与 EDA 实测记录，本次未调用模型。</div>':'')+
   '<article><div class="row"><h2>'+r.boards.reduce((n,b)=>n+b.connectors.length,0)+' 个接口候选 · '+r.pairs.length+' 组比较</h2><a download="PinBridge-scan.json" href="'+download+'">下载报告</a></div>'+
   '<small>'+esc(r.model?.model||'离线规则')+'　功能对应不代表可以上电直连</small>'+
   (r.pairs.length?'<label>查看候选<select id="scanPairs">'+r.pairs.map((p,i)=>'<option value="'+i+'">'+esc(p.left+' → '+p.right+'　'+p.matched+'/'+p.count+'　'+status[p.status]+(p.build?.size?' · 可生成转接图':''))+'</option>').join('')+'</select></label><div id="pinPairs"></div>':'<p class="sub">没有可比较的接口，请检查下方清单，或选择两份图。</p>')+'</article>'+inventory
  if(!r.pairs.length)return
  function detail(){
   const pair=r.pairs[Number($('scanPairs').value)]
   const a=first.connectors.find(c=>c.ref===pair.left),b=second.connectors.find(c=>c.ref===pair.right)
   const target=new Map(b.pins.map(p=>[p.num,p]))
   $('pinPairs').innerHTML='<div class="banner '+(pair.status==='BLOCK'?'bad':pair.status==='CANDIDATE'?'tone':'warn')+'"><b>'+status[pair.status]+'</b>　'+esc(pair.issues.join('。')||'请继续检查电气条件与插接方向')+'</div>'+
    adapterHTML(pair)+
    (pair.ai?'<p class="scanNote">AI 提示　'+esc(pair.ai)+'</p>':'')+
    '<table><tr><th>'+esc(a.ref)+' 针</th><th>网名</th><th>功能</th><th>'+esc(b.ref)+' 针</th><th>网名</th><th>说明</th></tr>'+
    pair.rows.map((row,i)=>'<tr><td>'+esc(row.from)+'</td><td>'+esc(a.pins[i].net||'—')+'</td><td>'+esc(row.role||'?')+(row.expected&&row.expected!==row.role?' → '+esc(row.expected):'')+'</td><td><b>'+esc(row.to||'—')+'</b></td><td>'+esc(target.get(row.to)?.net||'—')+'</td><td>'+esc(row.why)+(row.to===null&&row.options.length?' ('+esc(row.options.join('、'))+')':'')+'</td></tr>').join('')+'</table>'+
    (pair.unmatched.length?'<p class="sub">'+esc(b.ref)+' 未分配　'+esc(pair.unmatched.join('、'))+'</p>':'')
   bindAdapter(r,Number($('scanPairs').value))
  }
  $('scanPairs').onchange=detail
  detail()
 }
 start.onclick=async()=>{
  const mode=source.value,record=mode==='record'
  const controls=[start,source,engine,files]
  controls.forEach(e=>e.disabled=true)
  out.innerHTML='<article><h2>正在读取原理图和追踪网络…</h2><p>实时 EDA 或 AI 分析可能需要几分钟。'+(['one','two'].includes(mode)?'请在系统对话框中选择工程。':'')+'</p></article>'
  try{
   const request={mode,engine:engine.value}
   if(mode==='net'){
    if(!files.files.length||files.files.length>2)throw Error('请选择一份或两份 .enet 文件')
    if(Array.from(files.files).reduce((n,f)=>n+f.size,0)>20000000)throw Error('超过 20 MB，请用命令行检查')
    request.inputs=await Promise.all(Array.from(files.files,async f=>({name:f.name,net:JSON.parse((await f.text()).replace(/^\uFEFF/,''))})))
   }
   const result=browser?browser.scan(request):await api('/discover',request)
   renderScan(result,record)
  }catch(e){out.innerHTML='<article><h2>识别未完成</h2><p class="banner bad error">'+esc(e.message.slice(0,400))+'</p></article>'}
  finally{controls.forEach(e=>e.disabled=false)}
 }
})()
