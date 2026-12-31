'use strict'
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto')
const {analyze}=require('./run')
const {projectZip}=require('./archive')
const {sample,samples,root}=require('./sample')
const arg=process.argv.indexOf('--job')
const custom=arg>=0?path.resolve(process.argv[arg+1]):null
const job=custom?JSON.parse(fs.readFileSync(custom,'utf8').replace(/^\uFEFF/,'')):null
const desktop=process.argv.includes('--desktop')
const session=desktop?process.env.PB_DESKTOP_SESSION:null
delete process.env.PB_DESKTOP_SESSION
if(desktop){
 if(!/^[a-f0-9]{64}$/.test(session||''))throw Error('请通过 PinBridge.exe 启动桌面版')
 // The native window owns this process. EOF also covers an unexpected host exit.
 process.stdin.on('end',()=>process.exit(0))
 process.stdin.resume()
}
const host='127.0.0.1'
let port=Number(process.env.PORT||4177),url
const token=crypto.randomBytes(24).toString('hex')
const here=path.join(__dirname,'..','web')
const results=new Map(),tasks=new Map(),scans=new Map(),built=new Set()
let generating=false
results.set('sample-C',path.resolve(__dirname,'../evidence/C'))
const files={'/':'index.html','/?mode=rules':'index.html','/app.js':'app.js','/styles.css':'styles.css','/scan.js':'scan.js'}
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json; charset=utf-8','.png':'image/png'}
function publicCase(j){return {title:j.title,prompt:j.prompt,limits:j.limits,volts:j.electrical,ref:[j.a.ref,j.b.ref],cable:j.cable??[1,2,3,4],boards:[j.a,j.b].map(x=>path.basename(x.project))}}
const cases=Object.fromEntries(Object.keys(samples).map(k=>[k,publicCase(sample(k))]))
if(job)cases.X=publicCase(job)
function send(res,data,status=200){res.writeHead(status,{'Content-Type':types['.json']});res.end(JSON.stringify(data))}
async function handle(req,res){
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
 res.setHeader('X-Content-Type-Options','nosniff')
 if(req.headers.host!==host+':'+port || req.headers.origin && req.headers.origin!==url)return send(res,{},403)
 if(desktop&&!(req.headers.cookie||'').split(/;\s*/).includes('pb'+port+'='+session))return send(res,{},403)
 if(Object.hasOwn(files,req.url)){
  const f=files[req.url]
  res.writeHead(200,{'Content-Type':types[path.extname(f)]})
  let content=fs.readFileSync(path.join(here,f),'utf8').replace('__TOKEN__',token)
  if(desktop&&f==='index.html')content=content.replace('<body>','<body data-desktop>')
  return res.end(content)
 }
 const match=req.url.match(/^\/results\/(sample-C|[0-9a-f-]+)\/(result\.json|preview\.png|adapter\.enet|broken\.enet|project\.zip)$/)
 if(match&&results.has(match[1])){
   const folder=results.get(match[1])
   if(match[2]==='project.zip'){
     if(!fs.existsSync(path.join(folder,'adapter/PinBridge.eprj3')))return send(res,{},404)
     const zip=projectZip(folder)
     res.writeHead(200,{'Content-Type':'application/zip','Content-Disposition':'attachment; filename="PinBridge-'+match[1]+'.zip"'})
     return res.end(zip)
   }
   const f=path.join(folder,match[2])
   if(!fs.existsSync(f))return send(res,{},404)
   res.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'})
   return res.end(fs.readFileSync(f))
 }
 if(req.headers['x-pinbridge']!==token)return send(res,{},403)
 if(req.method==='POST'&&req.url==='/discover'){
  const report=await require('./scan-server').handleScan(req)
  const scanId=crypto.randomUUID()
  scans.set(scanId,report)
  if(scans.size>4)scans.delete(scans.keys().next().value)
  return send(res,{...require('./multipin').describe(report),scanId})
 }
 if(req.method==='POST'&&req.url==='/generate'){
  let raw=''
  for await(const chunk of req){raw+=chunk;if(raw.length>2048)throw Error('请求过长')}
  const {scanId,index,live}=JSON.parse(raw)
  if(!scans.has(scanId))throw Error('识别结果已过期，请重新扫描')
  if(generating)throw Error('已有转接工程正在生成')
  generating=true
  try{
   const result=await require('./generate').generate(scans.get(scanId),index,live===true)
   results.set(result.id,path.resolve('runs',result.id))
   built.add(result.id)
   if(built.size>40){
    const first=built.values().next().value
    results.delete(first);built.delete(first)
   }
   return send(res,result)
  }finally{generating=false}
 }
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
 if(!['api','codex','rules'].includes(p.engine))throw Error('请选择决策方式')
 j.cable=p.cable
 const key=crypto.randomUUID(),state={events:[]}
 tasks.set(key,state)
 if(tasks.size>40){
   const oldKey=tasks.keys().next().value
   results.delete(tasks.get(oldKey).result?.id)
   tasks.delete(oldKey)
 }
 send(res,{key})
 try{
  const result=await analyze({job:j,base:p.id==='X'?path.dirname(custom):root,engine:p.engine,native:p.live===true,negative:p.negative===true,progress:x=>state.events.push(x)})
  results.set(result.id,path.resolve('runs',result.id));state.result=result
 }catch(e){state.error=e.message.slice(0,480)}
}
const server=http.createServer((req,res)=>handle(req,res).catch(e=>send(res,{error:e.message},400)))
server.on('error',e=>{
 console.error(e.code==='EADDRINUSE'?'端口已被占用。请先关闭已有工作台，或修改 PORT 后重新启动。':e.message)
 process.exitCode=1
})
server.listen(port,host,()=>{
 port=server.address().port
 url='http://'+host+':'+port
 const address=url+(process.argv.includes('--rules')?'/?mode=rules':'')
 console.log('PinBridge · '+address)
 if(!desktop&&process.platform==='win32'&&process.argv.includes('--open')){
   require('node:child_process').execFile('rundll32.exe',['url.dll,FileProtocolHandler',address],{windowsHide:true},e=>{
     if(e)console.log('请在浏览器打开 '+address)
   })
 }
})
