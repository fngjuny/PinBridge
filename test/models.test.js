'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http')
const {once}=require('node:events')
const {profiles,vault}=require('../src/model-profiles')
const {endpoint}=require('../src/llm-api')
const {companion}=require('../src/extension-agent')
const fake='simulated-credential-56789'
const sample={provider:'custom',base:'https://example.org/v1',model:'model-A',key:fake}
function memory(){
 let state={profiles:[],active:''}
 return {load:()=>state,save:value=>{state=value},persistent:false}
}
async function listen(t,server){
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 t.after(()=>server.close())
 return 'http://127.0.0.1:'+server.address().port
}
test('endpoint validation rejects insecure remote hosts, URL credentials and queries',()=>{
 for(const url of ['http://example.org','ftp://localhost','https://a:b@host','https://host?k=key','http://localhost.example.org','https://host/#a'])
  assert.throws(()=>endpoint(url))
 assert.equal(endpoint('http://127.0.0.1:11434/v1/chat/completions/'),'http://127.0.0.1:11434/v1')
})
test('multiple profiles hide credentials, bind them to the original endpoint, and invalidate stale selections',async()=>{
 const m=profiles(memory())
 const first=await m.handle({action:'profile-save',config:sample})
 assert(!JSON.stringify(first).includes(fake))
 const draft={...first.profiles[0],keep:true}
 assert.equal(m.resolve(first.active).key,fake)
 for(const change of [{base:'https://example.org/v2'},{provider:'qwen'},{base:'https://other.org'}])
  await assert.rejects(m.handle({action:'profile-test',config:{...draft,...change}}),/重新输入/)
 const second=await m.handle({action:'profile-save',config:{provider:'ollama',model:'local'}})
 assert.equal(second.profiles.length,2)
 assert.equal((await m.handle({action:'profile-select',id:first.active})).active,first.active)
 const updated=await m.handle({action:'profile-save',config:{...draft,model:'new-id'}})
 assert.throws(()=>m.resolve(first.active),/重新载入/)
 assert.equal(m.resolve(updated.active).key,fake)
 await m.handle({action:'profile-delete',id:updated.active})
 assert.throws(()=>m.resolve(updated.active),/重新载入/)
})
test('presets use fixed endpoints even for user supplied URLs and require credentials',async()=>{
 const m=profiles(memory())
 await assert.rejects(m.handle({action:'profile-save',config:{...sample,key:'',provider:'deepseek'}}),/密钥/)
 const reply=await m.handle({action:'profile-save',config:{...sample,provider:'deepseek'}})
 assert.equal(reply.profiles[0].base,'https://api.deepseek.com')
})
test('paired Agent uses saved model for real scan requests and only sends ping for tests',async t=>{
 const calls=[]
 const base=await listen(t,http.createServer(async(req,res)=>{
  let text=''
  for await(const c of req)text+=c
  const body=text?JSON.parse(text):null
  calls.push({body,url:req.url,auth:req.headers.authorization})
  if(req.headers.authorization!=='Bearer '+fake){res.writeHead(401);return res.end('do not echo '+fake)}
  if(!body)return res.end(JSON.stringify({data:[{id:'B'},{id:'A'},{id:'B'}]}))
  const query=JSON.parse(body.messages[1].content)
  const plan=query.ping?{ok:true}:{connectors:[],pins:[],pairs:[],focus:{left:'P2',right:'J9',reason:'SPI'}}
  res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(plan)}}]}))
 }))
 const {server,secret}=companion({settings:profiles(memory())})
 const url=await listen(t,server)
 const send=async(action,args={},token=secret)=>{
  const res=await fetch(url+'/v1/agent',{method:'POST',headers:{Authorization:'Bearer '+token},body:JSON.stringify({action,...args})})
  const text=await res.text()
  assert(!text.includes(fake))
  return JSON.parse(text)
 }
 const config={...sample,base,model:'A'}
 assert.match((await send('profile-list',{},'bad')).error,/配对/)
 assert.deepEqual((await send('profile-models',{config})).models,['A','B'])
 assert.match((await send('profile-test',{config:{...config,key:'bad'}})).error,/401/)
 assert.equal((await send('profile-test',{config})).ok,true)
 assert.equal(calls[2].url,'/chat/completions')
 assert.deepEqual(JSON.parse(calls[2].body.messages[1].content),{ping:'PinBridge'})
 assert.equal(calls[2].body.response_format.type,'json_object')
 const saved=await send('profile-save',{config})
 const inputs=['mainboard','expansion'].map(k=>({net:JSON.parse(fs.readFileSync(path.join(__dirname,'..','examples',k,k+'.enet')))}))
 const scan={profileId:saved.active,engine:'api',inputs,goal:'SPI'}
 assert.match((await send('scan-profile',scan)).error,/确认/)
 assert.equal(calls.length,3)
 const result=await send('scan-profile',{...scan,consent:true})
 assert.equal(result.report.model.model,'A')
 assert.equal(result.report.pairs[result.index].left,'P2')
 assert.equal(calls[3].body.model,'A')
 assert.equal(calls[3].auth,'Bearer '+fake)
 const query=JSON.parse(calls[3].body.messages[1].content)
 assert.equal(query.goal,'SPI')
 assert(query.schematics.B.length>0)
 assert(!JSON.stringify(query).includes(fake))
})
test('connection test rejects redirects and non-JSON model output without disclosing response text',async t=>{
 let redirected=false
 const base=await listen(t,http.createServer((req,res)=>{
  if(req.url.startsWith('/redirect')){res.writeHead(302,{Location:'/other'});return res.end()}
  if(req.url==='/other')redirected=true
  res.end(JSON.stringify({choices:[{message:{content:'plain text'}}]}))
 }))
 const m=profiles(memory())
 for(const p of ['redirect','invalid']){
  await assert.rejects(m.handle({action:'profile-test',config:{...sample,base:base+'/'+p}}),p==='redirect'?/重定向/:/JSON/)
 }
 assert(!redirected)
})
test('Windows DPAPI survives an Agent restart and never stores a plaintext API key',{skip:process.platform!=='win32'||process.env.PB_TEST_DPAPI!=='1'},async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pinbridge-credential-test-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 const saved=await profiles(vault(dir)).handle({action:'profile-save',config:sample})
 const file=path.join(dir,'models-v1.dpapi')
 assert(!fs.readFileSync(file).includes(fake))
 const restored=profiles(vault(dir))
 assert.equal(restored.resolve(saved.active).key,fake)
 assert(!JSON.stringify(await restored.handle({action:'profile-list'})).includes(fake))
 await restored.handle({action:'profile-delete',id:saved.active})
 assert.equal((await profiles(vault(dir)).handle({action:'profile-list'})).profiles.length,0)
})
test('explicit connector-only API mode sends only local roles, rejects invented ports and ignores model wiring',async t=>{
 const before=process.env.PB_FOCUS_ONLY
 t.after(()=>{if(before===undefined)delete process.env.PB_FOCUS_ONLY;else process.env.PB_FOCUS_ONLY=before})
 process.env.PB_FOCUS_ONLY='1'
 let query,answer={id:'C2',reason:'SPI',pins:[{role:'GND'}]}
 const base=await listen(t,http.createServer(async(req,res)=>{
  let raw=''
  for await(const c of req)raw+=c
  query=JSON.parse(JSON.parse(raw).messages[1].content)
  res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(answer)}}]}))
 }))
 const {discover}=require('../src/scan')
 const files=['mainboard','expansion'].map(k=>path.join(__dirname,'..','examples',k,k+'.enet'))
 const scan=()=>discover(files,'api','SPI',{base,model:'local'})
 const report=await scan()
 assert.deepEqual(Object.keys(query).sort(),['candidates','goal'])
 assert.deepEqual(Object.keys(query.candidates[0]).sort(),['count','hints','id','signals'])
 assert.deepEqual(query.candidates.find(c=>c.id==='C2').hints,['SPI'])
 assert.equal(query.candidates.length,3)
 assert.equal(report.model.scope,'connectors')
 assert.deepEqual(report.model.plan.pins,[])
 assert.equal(report.pairs.find(p=>p.left==='CN3'&&p.right==='P10').status,'BLOCK')
 assert.deepEqual(report.model.plan.focus,{left:'P2',right:'J9',reason:'SPI'})
 answer={left:'P2',right:'CN8',reason:'混选'}
 await assert.rejects(scan(),/清单/)
 answer.id='C1'
 await assert.rejects(scan(),/完整信号/)
 answer.id='C99'
 await assert.rejects(scan(),/清单/)
})
