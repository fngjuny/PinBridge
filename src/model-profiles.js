'use strict'
const fs=require('node:fs'),path=require('node:path')
const {spawnSync}=require('node:child_process')
const {randomUUID}=require('node:crypto')
const {endpoint,models,testConnection}=require('./llm-api')
const presets=[
 ['deepseek','DeepSeek','https://api.deepseek.com'],
 ['qwen','通义千问 · 北京','https://dashscope.aliyuncs.com/compatible-mode/v1'],
 ['openai','OpenAI','https://api.openai.com/v1'],
 ['glm','智谱 GLM','https://open.bigmodel.cn/api/paas/v4'],
 ['doubao','豆包 · 火山方舟','https://ark.cn-beijing.volces.com/api/v3'],
 ['gemini','Gemini','https://generativelanguage.googleapis.com/v1beta/openai'],
 ['ollama','Ollama · 本机','http://127.0.0.1:11434/v1'],
 ['custom','自定义 · OpenAI 兼容','']
].map(([id,label,base])=>({id,label,base}))

// DPAPI runs in the Windows user's context. Secrets only travel on anonymous pipes.
function dpapi(input,protect){
 const op=protect?'Protect':'Unprotect'
 const script="$ErrorActionPreference='Stop';Add-Type -AssemblyName System.Security;"+
  '$bytes=[Convert]::FromBase64String([Console]::In.ReadToEnd());'+
  '$out=[Security.Cryptography.ProtectedData]::'+op+'($bytes,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser);'+
  '[Console]::Write([Convert]::ToBase64String($out))'
 const ps=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe')
 const result=spawnSync(ps,['-NoProfile','-NonInteractive','-Command',script],
  {windowsHide:true,timeout:15000,input:Buffer.from(input).toString('base64'),encoding:'utf8'})
 if(result.status!==0||!result.stdout)throw Error('Windows 凭据保护不可用，请确认登录账户和配置文件权限')
 return Buffer.from(result.stdout,'base64')
}
function vault(directory){
 const persistent=process.platform==='win32'&&!!(directory||process.env.LOCALAPPDATA)
 const dir=directory||path.join(process.env.LOCALAPPDATA||'','PinBridge')
 const file=path.join(dir,'models-v1.dpapi')
 let cache,stored
 function load(){
  if(cache)return cache
  if(!persistent||!fs.existsSync(file))return cache={active:'',profiles:[]}
  try{
   stored=fs.readFileSync(file)
   const data=JSON.parse(dpapi(stored,false))
   if(!Array.isArray(data.profiles))throw Error()
   return cache=data
  }catch{throw Error('无法解密本机模型配置，请用保存配置的 Windows 账户运行。文件未被覆盖。')}
 }
 function save(data){
  if(persistent){
   const bytes=dpapi(JSON.stringify(data),true)
   const tmp=file+'.'+randomUUID()+'.tmp'
   const lock=file+'.lock'
   let fd
   try{
    fs.mkdirSync(dir,{recursive:true})
    fd=fs.openSync(lock,'wx')
    const current=fs.existsSync(file)?fs.readFileSync(file):undefined
    if(stored?!stored.equals(current||Buffer.alloc(0)):!!current)throw Error()
    fs.writeFileSync(tmp,bytes,{flag:'wx',mode:0o600})
    fs.renameSync(tmp,file)
    stored=bytes
   }catch{throw Error('保存失败，请检查写入权限或关闭重复运行的 Agent 后重新配对')}
   finally{
    if(fd!==undefined){fs.closeSync(fd);fs.rmSync(lock,{force:true})}
    fs.rmSync(tmp,{force:true})
   }
  }
  cache=data
 }
 return {load,save,persistent}
}
function profiles(store=vault()){
 function list(){
  const {active,profiles}=store.load()
  return {active,presets,persistent:store.persistent,profiles:profiles.map(({id,provider,base,model,key,jsonMode})=>
   ({id,provider,base,model,jsonMode,hasKey:!!key}))}
 }
 function resolve(id){
  const config=store.load().profiles.find(p=>p.id===id)
  if(!config)throw Error('配置已变更，请重新载入模型设置')
  return config
 }
 function draft(data,needModel=true){
  const preset=presets.find(p=>p.id===data?.provider)
  if(!preset)throw Error('请选择模型厂商')
  const base=endpoint(preset.base||data.base)
  const model=typeof data.model==='string'?data.model.trim():''
  if(needModel&&!/^[^\s\x00-\x1f]{1,220}$/.test(model))throw Error('请选择模型或手动填写有效模型 ID')
  let key=typeof data.key==='string'?data.key.trim():''
  if(data.keep){
   const saved=resolve(data.id)
   if(saved.base!==base||saved.provider!==preset.id||key)throw Error('服务地址已变化，请重新输入密钥')
   key=saved.key
  }
  if(key&&!/^[\x21-\x7e]{1,4096}$/.test(key))throw Error('API 密钥不能包含空格或换行')
  if(!key&&!['custom','ollama'].includes(preset.id))throw Error('请填写该服务的 API 密钥')
  if(key.length>=6&&(base.includes(key)||model.includes(key)))throw Error('请勿将密钥填入地址或模型名')
  return {provider:preset.id,base,model,key,jsonMode:data.jsonMode!==false}
 }
 async function handle(data){
  const action=data.action
  if(action==='profile-list')return list()
  if(action==='profile-models')return {models:await models(draft(data.config,false))}
  if(action==='profile-test')return testConnection(draft(data.config))
  const state=store.load()
  if(action==='profile-save'){
   const cfg=draft(data.config)
   const old=data.config.id?resolve(data.config.id):null
   const rows=state.profiles.filter(p=>p!==old)
   if(rows.length>=24)throw Error('最多保存 24 套配置')
   if(rows.some(p=>p.base===cfg.base&&p.model===cfg.model))throw Error('此地址和模型已保存，请选择已有配置进行修改')
   // Rotate the ID so an open panel cannot submit data under changed settings.
   const id=randomUUID()
   store.save({active:id,profiles:[...rows,{...cfg,id}]})
  }else if(action==='profile-delete'){
   const old=resolve(data.id)
   store.save({active:state.active===old.id?'':state.active,profiles:state.profiles.filter(p=>p!==old)})
  }else if(action==='profile-select'){
   store.save({...state,active:resolve(data.id).id})
  }else throw Error('未知配置操作')
  return list()
 }
 return {handle,resolve}
}
module.exports={profiles,vault,presets}
