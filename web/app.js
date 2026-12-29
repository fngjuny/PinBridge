'use strict'
const $=id=>document.getElementById(id)
const token=document.querySelector('[name=pb]').content
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const titles={DIRECT:'可以沿用当前线缆',REWIRE:'需要调整线序',ADAPTER:'已生成转接原理图',BLOCK:'已拦截电气冲突',ASK:'还需要确认参数',STOP:'当前限制下无法连接'}
const browser=globalThis.PinBridgeWeb
let cases,id,busy=false
async function api(url,body){
 if(browser)return browser.api(url,body)
 const r=await fetch(url,{method:body?'POST':'GET',headers:{'X-PinBridge':token,'Content-Type':'application/json'},body:body?JSON.stringify(body):null})
 const data=await r.json()
 if(r.status===403)throw Error('工作台已重启，请刷新页面后重试')
 if(data.error||!r.ok)throw Error(data.error||'未能读取数据，请刷新后重试')
 return data
}
function diagram(d,current=false){
 const [a,b]=d.ends
 const y=i=>46+(i-1)*43
 const colors={VCC:'#ce6731',GND:'#586e88',SCL:'#7855b9',SDA:'#008772'}
 const pins=(e,left)=>e.links.map(p=>{
   const x=left?15:565,cy=y(p.pin),c=colors[p.role]||'#9ca5ac'
   return '<rect x="'+x+'" y="'+(cy-17)+'" width="180" height="34" fill="#f2f6f8" rx="6"/><text x="'+(x+10)+'" y="'+(cy+5)+'">'+p.pin+'　'+esc(p.role||'?')+'</text><text class="minor" x="'+(x+168)+'" text-anchor="end" y="'+(cy+5)+'">'+esc(p.net.slice(0,10))+'</text><circle fill="'+c+'" cx="'+(left?195:565)+'" cy="'+cy+'" r="5"/>'
 }).join('')
 const safe=d.route&&!current
 const wires=d.paths.map((p,i)=>{
  const dest=safe?d.target[i]:p.to
  const mismatch=p.role&&p.actual&&p.role!==p.actual
  const c=safe?colors[p.role]:mismatch?'#bd392f':'#8899ab'
  return '<path class="wire pin'+(i+1)+'" d="M195 '+y(i+1)+' C355 '+y(i+1)+' 405 '+y(dest)+' 565 '+y(dest)+'" stroke="'+c+'" fill="none" stroke-width="3" '+(!safe?'stroke-dasharray="7 6"':'')+'/>'
 }).join('')
 return '<svg class="board" viewBox="0 0 760 206" role="img" aria-label="两端引脚对应图"><text x="16" y="17">主控　'+esc(a.ref)+'</text><text x="565" y="17">模块　'+esc(b.ref)+'</text><text class="minor" text-anchor="middle" x="380" y="17">'+(safe?(d.action==='DIRECT'?'现有线序 · 已匹配':'目标连接 · 端到端'):current?'现有线序 · 红线错接':'现有线序 · 暂勿接入')+'</text>'+wires+pins(a,true)+pins(b,false)+'</svg>'
}
function render(r,archived=false){
 const d=r.decision,a=d.action,cl=a==='BLOCK'?'bad':['STOP','ASK'].includes(a)?'warn':'tone'
 const p=r.model.plan,path='/results/'+(archived?'sample-C':r.id)+'/'
 const detail=d.issues.concat(d.missing).join('。')||(d.mismatches?.length?'原线缆错接 '+d.mismatches.length+' 针，涉及主控 '+d.mismatches.join('、')+' 脚。':'四条路径与线缆一致。')
 const summary=r.check?(r.check.source==='eda'?'嘉立创 DRC 通过 · 网表回读 4 / 4':'本地模板复核 4 / 4 · 未运行 DRC'):''
 const compare=d.route&&a!=='DIRECT'
 const power=d.paths.filter(p=>p.actual&&p.role&&p.actual!==p.role&&[p.actual,p.role].some(role=>['VCC','GND'].includes(role)))
 const html=(archived?'<div class="saved">案例 C · 已保存的实测记录　未发起新任务</div>':'')+'<div class="row"><span class="eyebrow">'+esc(archived?'EDA 记录':r.mode==='eda'?'EDA LIVE':r.mode==='manual'?'手动输入':'ENET SNAPSHOT')+'　/　'+esc(r.model.model||r.model.provider)+'</span><span class="pill '+cl+'">'+esc(a)+'</span></div>'+
 '<div class="status">'+titles[a]+'</div><div class="banner '+cl+'">'+esc(detail)+' '+esc(summary)+'</div>'+
 (power.length?'<div class="banner bad"><b>原线缆涉及电源或地线错接，请勿按原线序上电。</b><br>'+power.map(x=>esc(d.ends[0].ref+'.'+x.from+' '+x.role+' → '+d.ends[1].ref+'.'+x.to+' '+x.actual)).join('　')+'</div>':'')+
 (p?'<p class="sub">'+esc(p.question||p.reason)+'</p>':'')+
 (a==='STOP'?'<p class="sub">线序不匹配，且两种改法均受限。请核对接线需求和勾选项。</p>':'')+
 (compare?'<div class="row views"><div class="switch"><button id="before" aria-pressed="false">现有线序</button><button id="after" aria-pressed="true">'+(a==='REWIRE'?'换线后':'转接后')+'</button></div><span class="mapping" id="mapping"></span></div>':'')+
 '<div id="diagram">'+diagram(d)+'</div>'+
 (a==='REWIRE'?'<div class="row apply"><span>建议线序　<b>'+d.target.join('　')+'</b></span><button id="apply">填入建议线序</button></div>':'')+
 '<table><tr><th>功能</th><th>主控</th><th>现有线缆到达</th><th>目标端点</th>'+(r.check?'<th>转接板 IN → OUT</th>':'')+'</tr>'+
 d.paths.map((x,i)=>'<tr class="pinRow" data-pin="'+x.from+'" tabindex="0"><td>'+esc(x.role||'?')+'</td><td>'+esc(d.ends[0].ref)+'.'+x.from+'</td><td>'+esc(d.ends[1].ref)+'.'+x.to+'　'+(x.actual===x.role||!x.role||!x.actual?esc(x.actual||'?'):'<b class="bad">'+esc(x.actual)+' · 错接</b>')+'</td><td>'+esc(d.route?.[i]?.to||'—')+'</td>'+(r.check?'<td>'+d.route[i].via.join(' → ')+'</td>':'')+'</tr>').join('')+'</table>'+
 (r.negative?'<div class="banner warn"><b>断线测试 · 已拦截</b>　'+esc(r.negative.issues.join('；'))+'</div>':'')
 $('result').innerHTML=html
 if(compare){
  function switchDiagram(current){
   $('before').setAttribute('aria-pressed',String(current))
   $('after').setAttribute('aria-pressed',String(!current))
   $('diagram').innerHTML=diagram(d,current)
   $('mapping').textContent=(current?'原线缆':'端到端')+'   '+(current?d.cable:d.target).join('  ·  ')
  }
  $('before').onclick=()=>switchDiagram(true)
  $('after').onclick=()=>switchDiagram(false)
  switchDiagram(false)
 }
 if(a==='REWIRE')$('apply').onclick=()=>{
  $('cable').value=d.target.join(' ')
  note();reset()
  $('result').innerHTML='<div class="eyebrow">准备复查</div><h2>建议线序已填入　'+d.target.join('　')+'</h2><p class="sub">仅更新了输入框，尚未重新检查。请确认线缆的实际针号，再点击检查。</p>'
  $('run').focus()
 }
 for(const row of document.querySelectorAll('.pinRow')){
  const highlight=on=>{
    for(const line of document.querySelectorAll('.wire'))line.classList.toggle('dim',on&&!line.classList.contains('pin'+row.dataset.pin))
  }
  row.onmouseenter=row.onfocus=()=>highlight(true)
  row.onmouseleave=row.onblur=()=>highlight(false)
 }
 $('details').hidden=false
 $('details').innerHTML='<div class="row"><h3>核验依据与文件</h3><span><a download href="'+path+'result.json">下载报告</a>'+(r.project?'<a class="zip" download href="'+path+'project.zip">转接工程 ZIP</a>':'')+
 (r.project&&r.mode==='eda'?'<a download href="'+path+'adapter.enet">回读网表</a>':'')+
 (r.preview||archived?'<a target="_blank" rel="noopener" href="'+path+'preview.png">原理图</a>':'')+'</span></div>'+
 (r.project?(browser?'':'<p class="sub">工程位置　'+(archived?'evidence/C':'runs/'+esc(r.id))+'/adapter/PinBridge.eprj3</p>')+'<small>先完整解压 ZIP，再打开工程。压缩包保留图页，不含断线副本。</small>':'')+
 '<details><summary>'+(r.mode==='manual'?'查看手动输入的针号与供电依据':'沿网络查看器件脚号和资料')+'</summary>'+d.ends.map(e=>e.links.map(p=>'<div><b>'+esc(e.ref)+'.'+p.pin+'　'+esc(p.net)+'</b>　'+(r.mode==='manual'?esc(p.role||'待确认'):'')+p.evidence.map(x=>esc(x.ref+'.'+x.num+' '+x.part+' '+x.name+' → '+x.role+' · '+x.citation)).join(' / ')+'</div>').join('')).join('')+
 '<div>供电 '+esc(d.electrical.voltage)+' V　模块 '+esc(d.electrical.allowed?.join('–')||'未知')+' V　上拉 '+esc(d.electrical.pullup)+' V</div><div>供电依据　'+esc(d.electrical.sourceBasis||'待补充')+'　/　'+esc(d.electrical.sinkBasis||'待补充')+'</div><div>总线依据　'+esc(d.electrical.logicBasis||'待补充')+'</div></details><details><summary>查看执行过程</summary><div class="trace">'+r.trace.map(esc).join('<br>')+'</div></details>'
 if(browser)browser.links(r,archived)
}
function reset(){
 $('details').hidden=true
 $('run').textContent='开始检查　→'
 $('result').innerHTML='<div class="empty"><div class="eyebrow">PINBRIDGE　 /　 I²C</div><svg viewBox="0 0 460 170" width="100%" aria-hidden="true">'+[0,1,2,3].map((i)=>{
  const y=i*33+35,z=[35,68,134,101][i],c=['#64798e','#d27549','#008872','#8063bf'][i]
  return '<path d="M75 '+y+' C220 '+y+' 240 '+z+' 385 '+z+'" fill="none" stroke="'+c+'" stroke-width="3"/><circle cx="75" cy="'+y+'" r="6" fill="'+c+'"/><circle cx="385" cy="'+z+'" r="6" fill="'+c+'"/>'
 }).join('')+'</svg><h2>两块板，一根四针线缆</h2><p>选择接口限制后开始检查，查看针号、冲突与可用方案。</p><button id="example">查看案例 C 实测记录　→</button><small>无需登录，可查看 EDA 回读结果和断线位置</small></div>'
 $('example').onclick=async()=>{
  if(busy)return
  choose('C')
  const anchor=$('example')
  anchor.disabled=true
  try{
   const r=await api('/results/sample-C/result.json')
   if(anchor===$('example')&&!busy)render(r,true)
  }catch(e){if(anchor===$('example')){anchor.disabled=false;anchor.textContent='读取失败，点击重试'}}
 }
}
function readCable(){
 const text=$('cable').value.trim().normalize('NFKC')
 const pins=/^[1-4]{4}$/.test(text)?text.split(''):text.split(/[\s,、]+/)
 return pins.map(Number)
}
function note(){
 const pins=readCable()
 const invalid=pins.length!==4||![1,2,3,4].every(x=>pins.includes(x))
 $('cableMsg').hidden=!invalid
 $('cableMsg').textContent=invalid?'每个针号只能出现一次，请填 1 2 3 4 或 1243。':''
 $('cable').setAttribute('aria-invalid',String(invalid))
 $('run').disabled=invalid||!$('prompt').value.trim()
 $('negative').disabled=!$('adapter').checked
 if($('negative').disabled)$('negative').checked=false
 const c=cases[id]
 if(browser)browser.configure(id)
 $('files').innerHTML=c.boards.map((n,i)=>'<div><b>'+esc(c.ref[i])+'</b>'+esc(n)+'</div>').join('')+'<small>'+esc(c.volts?.voltage??"待确认")+' V　→　'+esc((id==='E'&&$('supply').checked?'3–3.6':c.volts?.allowed?.join('–'))||'待确认')+' V　/　I²C</small>'
 $('notice').textContent=!$('prompt').value.trim()?'请填写接线需求。':($('engine').value==='rules'?'规则模式忽略自然语言，按勾选项执行。':'模型将接收需求和接口摘要。')+($('live').checked?'使用本地客户端，请等待。':id==='M'?'依据手动填写的针号与参数。':'使用已导出网表。')
}
function choose(k){
 if(busy)return
 id=k
 const c=cases[id]
 for(const b of $('tabs').children){
  b.classList.toggle('on',b.dataset.k===k)
  b.setAttribute('aria-pressed',String(b.dataset.k===k))
 }

 $('prompt').value=c.prompt
 $('cable').value=c.cable.join(' ')
 for(const name of ['rewire','adapter']){$(name).checked=c.limits[name];$(name).disabled=!c.limits[name]}
 $('answer').hidden=k!=='E'
 $('supply').checked=false
 $('negative').checked=k==='C'
 $('break').hidden=!c.limits.adapter
 note();reset()
}
async function run(){
 if(busy||$('run').disabled)return
 const body={id,engine:$('engine').value,prompt:$('prompt').value,cable:readCable()}
 for(const k of ['rewire','adapter','live','negative','supply'])body[k]=$(k).checked
 busy=true
 const started=Date.now()
 $('run').textContent='检查中…'
 const controls=[...document.querySelectorAll('button,input,select,textarea')].filter(b=>!b.disabled)
 controls.forEach(c=>c.disabled=true)
 $('details').hidden=true
 $('result').innerHTML='<h2>正在读取输入…</h2>'
 try{
  const {key}=await api('/run',body)
  for(;;){
   const state=await api('/task/'+key)
   if(state.result){render(state.result);break}
   $('result').innerHTML='<div class="row"><h2>正在执行</h2><span class="eyebrow">已用 '+Math.floor((Date.now()-started)/1000)+' 秒</span></div><div class="trace">'+state.events.map(esc).join('<br>')+'</div>'
   await new Promise(r=>setTimeout(r,650))
  }
 }catch(e){$('result').innerHTML='<h2>检查未完成</h2><p class="banner bad error">'+esc(e.message)+'</p>'+(/Codex|PB_MODEL|模型 API/i.test(e.message)?'<p class="sub">可检查模型登录和配置，或切换到离线规则后重新检查。离线规则只使用勾选项。</p>':'')}
 finally{busy=false;controls.forEach(c=>c.disabled=false);$('run').textContent='重新检查　→'}
}
api('/cases').then(c=>{
 cases=c
 for(const [k,x] of Object.entries(c)){
  const b=document.createElement('button')
  b.textContent=k+'　'+x.title;b.dataset.k=k;b.onclick=()=>choose(k);$('tabs').append(b)
 }
 $('run').onclick=run
 if(browser)browser.init()
 if(browser||new URLSearchParams(location.search).get('mode')==='rules')$('engine').value='rules'
 document.querySelector('main').querySelectorAll('input,select,textarea').forEach(e=>e.addEventListener('input',()=>{note();reset()}))
 $('live').checked=!!c.X&&!browser
 choose(c.X?'X':'B')
}).catch(e=>$('result').textContent=e.message)

// Only the EXE host accepts these two fixed folder commands.
if(document.body.hasAttribute('data-desktop')&&window.chrome?.webview){
 const nav=document.querySelector('header .nav')
 nav.querySelector('.live').textContent='桌面版'
 for(const [key,title] of [['runs','工程目录'],['exports','下载目录']]){
  const button=document.createElement('button')
  button.id='open-'+key
  button.textContent=title
  button.onclick=()=>window.chrome.webview.postMessage(key)
  nav.append(button)
 }
 const modal=document.createElement('dialog')
 modal.className='previewDialog'
 modal.innerHTML='<form method="dialog"><button>关闭预览　×</button></form><img alt="嘉立创 EDA 原理图预览">'
 document.body.append(modal)
 document.addEventListener('click',e=>{
  const a=e.target.closest('a[target="_blank"]')
  if(!a||a.origin!==location.origin||!a.pathname.endsWith('/preview.png'))return
  e.preventDefault()
  modal.querySelector('img').src=a.href
  modal.showModal()
 })
}
