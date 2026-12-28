'use strict'
const $=id=>document.getElementById(id)
const token=document.querySelector('[name=pb]').content
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const titles={DIRECT:'可以沿用当前线缆',REWIRE:'需要调整线序',ADAPTER:'已生成转接原理图',BLOCK:'已拦截电气冲突',ASK:'还需要确认参数',STOP:'当前限制下无法连接'}
let cases,id,busy=false
async function api(url,body){
 const r=await fetch(url,{method:body?'POST':'GET',headers:{'X-PinBridge':token,'Content-Type':'application/json'},body:body?JSON.stringify(body):null})
 const data=await r.json()
 if(data.error)throw Error(data.error)
 return data
}
function diagram(d){
 const [a,b]=d.ends
 const y=i=>46+(i-1)*43
 const colors={VCC:'#ce6731',GND:'#586e88',SCL:'#7855b9',SDA:'#008772'}
 const pins=(e,left)=>e.links.map(p=>{
   const x=left?15:565,cy=y(p.pin),c=colors[p.role]||'#9ca5ac'
   return '<rect x="'+x+'" y="'+(cy-17)+'" width="180" height="34" fill="#f2f6f8" rx="6"/><text x="'+(x+10)+'" y="'+(cy+5)+'">'+p.pin+'　'+esc(p.role||'?')+'</text><text class="minor" x="'+(x+168)+'" text-anchor="end" y="'+(cy+5)+'">'+esc(p.net.slice(0,10))+'</text><circle fill="'+c+'" cx="'+(left?195:565)+'" cy="'+cy+'" r="5"/>'
 }).join('')
 const safe=d.route
 const wires=d.paths.map((p,i)=>{
  const dest=safe?d.target[i]:p.to
  const c=safe?colors[p.role]:d.action==='BLOCK'?'#c45236':'#93a3ae'
  return '<path d="M195 '+y(i+1)+' C355 '+y(i+1)+' 405 '+y(dest)+' 565 '+y(dest)+'" stroke="'+c+'" fill="none" stroke-width="3" '+(!safe?'stroke-dasharray="7 6"':'')+'/>'
 }).join('')
 return '<svg class="board" viewBox="0 0 760 206" role="img" aria-label="两端引脚对应图"><text x="16" y="17">主控　'+esc(a.ref)+'</text><text x="565" y="17">模块　'+esc(b.ref)+'</text><text class="minor" text-anchor="middle" x="380" y="17">'+(safe?'目标连接 · 端到端':'现有线序 · 请勿直接接入')+'</text>'+wires+pins(a,true)+pins(b,false)+'</svg>'
}
function render(r){
 const d=r.decision,a=d.action,cl=a==='BLOCK'?'bad':['STOP','ASK'].includes(a)?'warn':'tone'
 const p=r.model.plan,path='/results/'+r.id+'/'
 const detail=d.issues.concat(d.missing).join('。')||(d.mismatches?.length?'原线缆错接 '+d.mismatches.length+' 针，涉及主控 '+d.mismatches.join('、')+' 脚。':'四条路径与线缆一致。')
 const summary=r.check?(r.check.source==='eda'?'嘉立创 DRC 通过 · 网表回读 4 / 4':'本地模板复核 4 / 4 · 未运行 DRC'):''
 const html='<div class="row"><span class="eyebrow">'+esc(r.mode==='eda'?'EDA LIVE':'ENET SNAPSHOT')+'　/　'+esc(r.model.model||r.model.provider)+'</span><span class="pill '+cl+'">'+esc(a)+'</span></div>'+
 '<div class="status">'+titles[a]+'</div><div class="banner '+cl+'">'+esc(detail)+' '+esc(summary)+'</div>'+
 (p?'<p class="sub">'+esc(p.question||p.reason)+'</p>':'')+diagram(d)+
 '<table><tr><th>功能</th><th>主控</th><th>现有线缆到达</th><th>目标端点</th>'+(r.check?'<th>转接板 IN → OUT</th>':'')+'</tr>'+
 d.paths.map((x,i)=>'<tr><td>'+esc(x.role||'?')+'</td><td>'+esc(d.ends[0].ref)+'.'+x.from+'</td><td>'+esc(d.ends[1].ref)+'.'+x.to+'　'+(x.actual===x.role?'':'<b class="bad">')+esc(x.actual||'?')+(x.actual===x.role?'':'</b>')+'</td><td>'+esc(d.route?.[i]?.to||'—')+'</td>'+(r.check?'<td>'+d.route[i].via.join(' → ')+'</td>':'')+'</tr>').join('')+'</table>'+
 (r.negative?'<div class="banner warn"><b>断线测试 · 已拦截</b>　'+esc(r.negative.issues.join('；'))+'</div>':'')
 $('result').innerHTML=html
 $('details').hidden=false
 $('details').innerHTML='<div class="row"><h3>核验依据与文件</h3><span><a download href="'+path+'result.json">下载报告</a>'+(r.project&&r.mode==='eda'?'<a download href="'+path+'adapter.enet">回读网表</a><a target="_blank" href="'+path+'preview.png">原理图</a>':'')+'</span></div>'+
 (r.project?'<p class="sub">工程位置　runs/'+esc(r.id)+'/adapter/PinBridge.eprj3</p>':'')+
 '<details><summary>沿网络查看器件脚号和资料</summary>'+d.ends.map(e=>e.links.map(p=>'<div><b>'+esc(e.ref)+'.'+p.pin+'　'+esc(p.net)+'</b>　'+p.evidence.map(x=>esc(x.ref+'.'+x.num+' '+x.part+' '+x.name+' · '+x.citation)).join(' / ')+'</div>').join('')).join('')+
 '<div>供电 '+esc(d.electrical.voltage)+' V　模块 '+esc(d.electrical.allowed?.join('–')||'未知')+' V　上拉 '+esc(d.electrical.pullup)+' V</div><div>供电依据　'+esc(d.electrical.sourceBasis||'待补充')+'　/　'+esc(d.electrical.sinkBasis||'待补充')+'</div><div>总线依据　'+esc(d.electrical.logicBasis||'待补充')+'</div></details><details><summary>查看执行过程</summary><div class="trace">'+r.trace.map(esc).join('<br>')+'</div></details>'
}
function reset(){
 $('details').hidden=true
 $('result').innerHTML='<div class="empty"><div class="eyebrow">PINBRIDGE　 /　 I²C</div><svg viewBox="0 0 460 170" width="100%" aria-hidden="true">'+[0,1,2,3].map((i)=>{
  const y=i*33+35,z=[35,68,134,101][i],c=['#64798e','#d27549','#008872','#8063bf'][i]
  return '<path d="M75 '+y+' C220 '+y+' 240 '+z+' 385 '+z+'" fill="none" stroke="'+c+'" stroke-width="3"/><circle cx="75" cy="'+y+'" r="6" fill="'+c+'"/><circle cx="385" cy="'+z+'" r="6" fill="'+c+'"/>'
 }).join('')+'</svg><h2>两块板，一根四针线缆</h2><p>选择接口限制后开始检查，查看针号、冲突与可用方案。</p></div>'
}
function note(){
 const c=cases[id]
 $('files').innerHTML=c.boards.map((n,i)=>'<div><b>'+esc(c.ref[i])+'</b>'+esc(n)+'</div>').join('')+'<small>'+esc(c.volts?.voltage??"待确认")+' V　→　'+esc((id==='E'&&$('supply').checked?'3–3.6':c.volts?.allowed?.join('–'))||'待确认')+' V　/　I²C</small>'
 $('notice').textContent=($('engine').value==='rules'?'规则模式忽略自然语言，按勾选项执行。':'模型将接收需求和接口摘要。')+($('live').checked?'使用本地客户端，请等待。':'使用已导出网表。')
}
function choose(k){
 if(busy)return
 id=k
 const c=cases[id]
 for(const b of $('tabs').children)b.classList.toggle('on',b.dataset.k===k)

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
 if(busy)return
 const body={id,engine:$('engine').value,prompt:$('prompt').value,cable:$('cable').value.trim().split(/[\s,，]+/).map(Number)}
 for(const k of ['rewire','adapter','live','negative','supply'])body[k]=$(k).checked
 busy=true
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
   $('result').innerHTML='<h2>正在执行</h2><div class="trace">'+state.events.map(esc).join('<br>')+'</div>'
   await new Promise(r=>setTimeout(r,650))
  }
 }catch(e){$('result').innerHTML='<h2>检查未完成</h2><p class="banner bad error">'+esc(e.message)+'</p>'}
 finally{busy=false;controls.forEach(c=>c.disabled=false);$('run').textContent='重新检查　→'}
}
api('/cases').then(c=>{
 cases=c
 for(const [k,x] of Object.entries(c)){
  const b=document.createElement('button')
  b.textContent=k+'　'+x.title;b.dataset.k=k;b.onclick=()=>choose(k);$('tabs').append(b)
 }
 $('run').onclick=run
 document.querySelectorAll('input,select,textarea').forEach(e=>e.addEventListener('input',()=>{note();reset()}))
 $('live').checked=!!c.X
 choose(c.X?'X':'B')
}).catch(e=>$('result').textContent=e.message)
