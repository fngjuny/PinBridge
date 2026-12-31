// Configuration lives in the paired companion. Only public profile metadata comes back.
const modal=el('modelsDialog')
let catalog,editing,modelBusy=false,confirmDelete=false,dirty=false
function feedback(text,tone=''){
 el('modelMessage').textContent=text
 el('modelMessage').dataset.tone=tone
}
function forgetSelection(){
 selectedProfile=undefined
 el('currentModel').textContent='请先选择模型'
 el('agree').checked=false
 reset()
}
el('code').addEventListener('input',forgetSelection)
function provider(){
 return catalog.presets.find(p=>p.id===value('providerList'))
}
function clearChoices(){
 el('modelChoices').replaceChildren()
 el('modelChoices').hidden=true
}
function changed(){
 dirty=true
 confirmDelete=false
 el('removeModel').textContent='删除配置'
 el('saveModel').textContent='保存并使用'
 feedback('配置尚未保存。请核对服务地址后再测试。')
}
function keyMode(){
 el('secretKey').readOnly=el('reuseKey').checked
 el('secretKey').value=''
 el('secretKey').placeholder=el('reuseKey').checked?'使用已保存的密钥':(['custom','ollama'].includes(provider().id)?'无需认证时可留空':'填写此服务的 API Key')
}
function invalidateKey(){
 el('reuseRow').hidden=true
 el('reuseKey').checked=false
 keyMode()
 clearChoices()
}
function edit(profile){
 editing=profile
 dirty=false
 confirmDelete=false
 el('removeModel').hidden=!profile
 el('removeModel').textContent='删除配置'
 el('saveModel').textContent=profile?'使用此模型':'保存并使用'
 el('providerList').value=profile?.provider||catalog.presets[0].id
 const preset=provider()
 el('baseUrl').readOnly=!!preset.base
 el('baseUrl').value=profile?.base||preset.base
 el('reuseRow').hidden=!profile?.hasKey
 el('reuseKey').checked=!!profile?.hasKey
 keyMode()
 el('jsonMode').checked=profile?.jsonMode!==false
 el('modelId').value=profile?.model||''
 clearChoices()
 for(const button of el('savedList').querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.id===profile?.id))
 feedback(profile?'已有密钥不会回显。可测试连接、修改配置或直接使用。':'选择服务，填写密钥和模型 ID。也可在线获取可用模型。')
}
function renderCatalog(data,id=data.active){
 catalog=data
 el('preferencesBody').hidden=false
 el('connectBox').hidden=true
 el('pairInput').value=''
 el('providerList').replaceChildren(...data.presets.map(p=>new Option(p.label,p.id)))
 el('storeNote').textContent=data.persistent?'使用 Windows 当前用户加密保存。API 密钥不写入工程和报告。':'当前系统仅保存在 Agent 内存，关闭服务后配置将丢失。'
 const list=el('savedList')
 list.replaceChildren()
 if(!data.profiles.length)list.textContent='尚未添加模型'
 for(const profile of data.profiles){
  const button=document.createElement('button')
  button.dataset.id=profile.id
  button.textContent=profile.model
  const label=document.createElement('small')
  label.textContent=(profile.id===data.active?'默认 · ':'')+new URL(profile.base).host
  button.append(label)
  button.onclick=()=>edit(profile)
  list.append(button)
 }
 edit(data.profiles.find(p=>p.id===id)||data.profiles.find(p=>p.id===data.active))
}
function draft(){
 return {id:editing?.id,provider:value('providerList'),base:value('baseUrl').trim(),model:value('modelId').trim(),
  jsonMode:el('jsonMode').checked,key:value('secretKey').trim(),keep:el('reuseKey').checked}
}
async function modelAction(message,task){
 if(modelBusy||busy)return
 modelBusy=true
 feedback(message)
 const controls=modal.querySelectorAll('button,input,select')
 for(const item of controls)item.disabled=true
 try{await task()}
 catch(e){
  const msg=e.message||'操作失败'
  feedback(msg.includes('扫描已失效')?'本机 Agent 版本过旧，请关闭旧窗口，启动新版 Start-Agent.cmd 并重新配对。':msg,'bad')
 }finally{
  for(const item of controls)item.disabled=false
  modelBusy=false
 }
}
function connect(){
 return modelAction('正在读取本机加密配置…',async()=>{
  const code=value('pairInput').trim()
  if(code!==value('code').trim()){el('code').value=code;forgetSelection()}
  const result=await bridge({action:'profile-list'})
  if(!Array.isArray(result.presets))throw Error('请启动 0.10.0 或以上版本的本机 Agent')
  renderCatalog(result,selectedProfile||result.active)
 })
}
function openPreferences(){
 if(busy)return
 el('connectBox').hidden=false
 el('preferencesBody').hidden=true
 el('pairInput').value=value('code')
 feedback('由本机 Agent 保存密钥，不向模型发送配对码。')
 modal.showModal()
 if(value('pairInput').trim())connect()
 else el('pairInput').focus()
}
el('preferences').onclick=el('apiSettings').onclick=openPreferences
el('pairNow').onclick=connect
el('pairInput').onkeydown=e=>{if(e.key==='Enter')connect()}
modal.oncancel=e=>{if(modelBusy)e.preventDefault()}
modal.onclose=()=>{
 el('secretKey').value=''
 el('pairInput').value=''
 catalog=editing=undefined
}
el('closeModels').onclick=()=>modal.close()
el('newModel').onclick=()=>edit()
el('providerList').onchange=()=>{
 const preset=provider()
 el('baseUrl').readOnly=!!preset.base
 el('baseUrl').value=preset.base
 el('modelId').value=''
 invalidateKey()
 changed()
}
el('baseUrl').oninput=()=>{invalidateKey();changed()}
el('secretKey').oninput=()=>{clearChoices();changed()}
el('reuseKey').onchange=()=>{keyMode();clearChoices();changed()}
el('modelId').oninput=()=>{el('modelChoices').value='';changed()}
el('jsonMode').onchange=changed
el('modelChoices').onchange=()=>{
 if(!value('modelChoices'))return
 el('modelId').value=value('modelChoices')
 changed()
}
el('loadModels').onclick=()=>modelAction('正在获取模型列表…',async()=>{
 clearChoices()
 const {models}=await bridge({action:'profile-models',config:draft()})
 el('modelChoices').replaceChildren(new Option('请选择模型（'+models.length+'）',''),...models.map(id=>new Option(id,id)))
 el('modelChoices').hidden=false
 feedback('已获取 '+models.length+' 个模型。请选择支持对话和 JSON 输出的模型。','ok')
})
el('testModel').onclick=()=>modelAction('正在发送固定测试消息，最多等待 45 秒…',async()=>{
 const start=Date.now()
 await bridge({action:'profile-test',config:draft()})
 feedback('连接成功 · JSON 输出通过 · '+(Date.now()-start)+' ms'+(dirty||!editing?'。点「保存并使用」应用此配置。':''),'ok')
})
el('saveModel').onclick=()=>modelAction('正在应用模型配置…',async()=>{
 const result=await bridge(editing&&!dirty?{action:'profile-select',id:editing.id}:{action:'profile-save',config:draft()})
 const profile=result.profiles.find(p=>p.id===result.active)
 selectedProfile=profile.id
 el('engine').value='api'
 el('currentModel').textContent=profile.model+' · '+new URL(profile.base).host
 el('agree').checked=false
 reset()
 modal.close()
 note('已选择 '+profile.model+'，请核对原理图来源和发送范围后再分析。')
})
el('removeModel').onclick=()=>{
 if(!confirmDelete){
  confirmDelete=true
  el('removeModel').textContent='确认删除'
  feedback('再次点击将删除这套模型配置和保存的密钥。','bad')
  return
 }
 modelAction('正在删除配置…',async()=>{
  const result=await bridge({action:'profile-delete',id:editing.id})
  if(selectedProfile===editing.id)forgetSelection()
  renderCatalog(result)
  feedback('已从当前配置库删除。','ok')
 })
}
