'use strict'
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto')
const {analyze}=require('./run')
const {sample,samples,root}=require('./sample')
const arg=process.argv.indexOf('--job')
const custom=arg>=0?path.resolve(process.argv[arg+1]):null
const job=custom?JSON.parse(fs.readFileSync(custom,'utf8').replace(/^\uFEFF/,'')):null
const port=Number(process.env.PORT||4177),host='127.0.0.1',url='http://'+host+':'+port
const token=crypto.randomBytes(24).toString('hex')
const here=path.join(__dirname,'..','web')
const results=new Map(),tasks=new Map()
const files={'/':'index.html','/app.js':'app.js','/styles.css':'styles.css'}
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json; charset=utf-8','.png':'image/png'}
function publicCase(j){return {title:j.title,prompt:j.prompt,limits:j.limits,volts:j.electrical,ref:[j.a.ref,j.b.ref],cable:j.cable??[1,2,3,4],boards:[j.a,j.b].map(x=>path.basename(x.project))}}
const cases=Object.fromEntries(Object.keys(samples).map(k=>[k,publicCase(sample(k))]))
if(job)cases.X=publicCase(job)
function send(res,data,status=200){res.writeHead(status,{'Content-Type':types['.json']});res.end(JSON.stringify(data))}
async function handle(req,res){
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
 res.setHeader('X-Content-Type-Options','nosniff')
 if(req.headers.host!==host+':'+port || req.headers.origin && req.headers.origin!==url)return send(res,{},403)
 if(Object.hasOwn(files,req.url)){
  const f=files[req.url]
  res.writeHead(200,{'Content-Type':types[path.extname(f)]})
  return res.end(fs.readFileSync(path.join(here,f),'utf8').replace('__TOKEN__',token))
 }
 const match=req.url.match(/^\/results\/([0-9a-f-]+)\/(result.json|preview.png|adapter.enet|broken.enet)$/)
 if(match&&results.has(match[1])){
   const f=path.resolve('runs',match[1],match[2])
   if(!fs.existsSync(f))return send(res,{},404)
   res.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'})
   return res.end(fs.readFileSync(f))
 }
 if(req.headers['x-pinbridge']!==token)return send(res,{},403)
 if(req.url==='/cases')return send(res,cases)
 if(req.url.startsWith('/task/'))return send(res,tasks.get(req.url.slice(6))||{error:'任务不存在'})
 if(req.method!=='POST'||req.url!=='/run')return send(res,{},404)
 if([...tasks.values()].some(t=>!t.result&&!t.error))return send(res,{error:'已有任务在运行'},409)
 let raw=''
 req.setEncoding('utf8')
 for await(const chunk of req){raw+=chunk;if(raw.length>8000)throw Error('输入过长')}
 const p=JSON.parse(raw)
 if(!Object.hasOwn(cases,p.id))throw Error('异常案例')
 const j=p.id==='X'?structuredClone(job):sample(p.id)
 j.prompt=p.prompt
 for(const k of ['adapter','rewire'])j.limits[k]=j.limits[k]===true&&p[k]===true
 if(p.id==='E'&&p.supply){j.electrical.allowed=[3,3.6];j.electrical.sinkBasis='用户补充的示例模块规格'}
 if(!Array.isArray(p.cable))throw Error('缺少线序')
 j.cable=p.cable
 const key=crypto.randomUUID(),state={events:[]}
 tasks.set(key,state)
 if(tasks.size>40)tasks.delete(tasks.keys().next().value)
 send(res,{key})
 try{
  const result=await analyze({job:j,base:p.id==='X'?path.dirname(custom):root,engine:p.engine,native:p.live===true,negative:p.negative===true,progress:x=>state.events.push(x)})
  results.set(result.id,true);state.result=result
 }catch(e){state.error=e.message.slice(0,480)}
}
http.createServer((req,res)=>handle(req,res).catch(e=>send(res,{error:e.message},400))).listen(port,host,()=>{
 console.log('PinBridge · '+url)
 if(process.platform==='win32'&&process.argv.includes('--open')){
   require('node:child_process').execFile('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true},e=>{
     if(e)console.log('请在浏览器打开 '+url)
   })
 }
})
