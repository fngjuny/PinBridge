'use strict'
// Chat Completions endpoints. Never include prompts, auth headers or response bodies in errors.
function endpoint(input){
 if(typeof input!=='string'||!input.trim()||input.length>700||/[?#\\\s]/.test(input))throw Error('请输入不含参数的 API 基础地址')
 let url
 try{url=new URL(input)}catch{throw Error('API 基础地址格式错误')}
 if(url.password||url.username)throw Error('地址中不能包含凭据')
 const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname)
 if(url.protocol!=='https:'&&!(local&&url.protocol==='http:'))throw Error('远端模型必须使用 HTTPS，仅本机允许 HTTP')
 return url.href.replace(/\/+$/,'').replace(/\/(?:chat\/completions|models)$/i,'').replace(/\/+$/,'')
}
async function request(config,route,body,timeout){
 const base=endpoint(config.base)
 const headers={Accept:'application/json'}
 if(config.key)headers.Authorization='Bearer '+config.key
 if(body)headers['Content-Type']='application/json'
 const signal=AbortSignal.timeout(timeout)
 let response,raw=''
 try{
  response=await fetch(base+'/'+route,{method:body?'POST':'GET',headers,redirect:'manual',
   body:body?JSON.stringify(body):undefined,signal})
  if(response.ok){
   const decoder=new TextDecoder()
   for await(const part of response.body){
    raw+=decoder.decode(part,{stream:true})
    if(raw.length>4*1024*1024)throw Error('size')
   }
   raw+=decoder.decode()
  }else await response.body?.cancel()
 }catch(e){
  if(signal.aborted)throw Error('模型请求超时，请检查服务状态或更换模型')
  if(e.message==='size')throw Error('模型响应过大')
  throw Error('无法连接模型服务，请检查地址、网络或本机服务')
 }
 if(!response.ok){
  const message={400:'请检查模型 ID 或 JSON 模式',401:'密钥无效或已过期',403:'没有模型权限或密钥不可用',404:'请检查基础地址及模型 ID',429:'请求受限或额度不足'}
  throw Error('模型服务 HTTP '+response.status+' · '+(message[response.status]||(response.status<400?'已阻止地址重定向':'请检查服务和模型设置')))
 }
 try{
  const data=JSON.parse(raw)
  if(config.key&&config.key.length>=6&&JSON.stringify(data).includes(config.key))throw Error()
  return data
 }catch{throw Error('服务未返回可用的 JSON，请核对 API 地址和协议')}
}
async function models(config){
 const result=await request(config,'models',null,20000)
 const ids=Array.isArray(result?.data)?result.data.map(m=>m?.id).filter(id=>typeof id==='string'&&/^[^\s\x00-\x1f]{1,220}$/.test(id)):[]
 if(!ids.length)throw Error('没有可用的模型列表，请手动填写模型 ID')
 return [...new Set(ids)].sort().slice(0,1500)
}
async function complete(config,input,prompt,timeout=100000){
 if(!config.model)throw Error('请选择模型或填写模型 ID')
 const body={model:config.model,messages:[{role:'system',content:prompt},{role:'user',content:JSON.stringify(input)}]}
 if(config.jsonMode!==false)body.response_format={type:'json_object'}
 const data=await request(config,'chat/completions',body,timeout)
 let plan
 try{
  const content=data.choices[0].message.content
  plan=JSON.parse(content)
  if(!plan||typeof plan!=='object'||Array.isArray(plan))throw Error()
 }catch{throw Error('模型没有返回 JSON 对象，请检查模型是否支持结构化输出')}
 return {provider:new URL(config.base).host,model:typeof data.model==='string'?data.model:config.model,plan}
}
async function testConnection(config){
 const result=await complete(config,{ping:'PinBridge'},'连接测试。仅返回一个 JSON 对象 {"ok":true}，不使用工具。',45000)
 if(result.plan.ok!==true)throw Error('服务已响应，但 JSON 测试没有通过，请检查模型 ID 和 JSON 模式')
 return {ok:true}
}
module.exports={endpoint,models,complete,testConnection}
