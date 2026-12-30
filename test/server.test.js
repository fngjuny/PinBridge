'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {inflateRawSync,crc32}=require('node:zlib')
const {setTimeout:wait}=require('node:timers/promises')

function checkZip(zip,folder){
 let offset=0
 const paths=[]
 while(zip.readUInt32LE(offset)===0x04034b50){
   const size=zip.readUInt32LE(offset+18),start=offset+30
   const data=start+zip.readUInt16LE(offset+26)
   const name=zip.toString('utf8',start,data)
   const raw=inflateRawSync(zip.subarray(data,data+size))
   assert.equal(crc32(raw),zip.readUInt32LE(offset+14))
   assert.equal(raw.length,zip.readUInt32LE(offset+22))
   assert.match(name,/^adapter\//)
   assert.deepEqual(raw,fs.readFileSync(path.join(folder,name)))
   paths.push(name)
   offset=data+size
 }
 assert.equal(zip.readUInt32LE(offset),0x02014b50)
 assert.equal(zip.readUInt32LE(zip.length-22),0x06054b50)
 assert.equal(zip.readUInt32LE(zip.length-6),offset)
 assert.equal(zip.readUInt16LE(zip.length-12),4)
 assert.deepEqual(paths.sort(),['adapter/PinBridge.eprj3','adapter/sch/Schematic1/P1.esch2',
  'adapter/sch/Schematic1/Schematic1.ecfg','adapter/sch/Schematic1/Schematic1.evar'])
}
test('browser API serves archived evidence and isolated editable projects', {timeout:20000},async t=>{
 const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'pb-ui-'))
 const child=spawn(process.execPath,[path.join(__dirname,'../src/server.js')],{
  cwd,env:{...process.env,PORT:'0'},windowsHide:true
 })
 t.after(async()=>{
  if(child.exitCode===null&&child.signalCode===null){const exit=once(child,'exit');child.kill();await exit}
  fs.rmSync(cwd,{recursive:true,force:true})
 })
 const [msg]=await once(child.stdout,'data',{signal:AbortSignal.timeout(8000)})
 const url=String(msg).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
 const html=await (await fetch(url)).text()
 assert.equal(await (await fetch(url+'/?mode=rules')).text(),html)
 const headers={'x-pinbridge':html.match(/name="pb" content="(\w+)"/)[1]}
 assert.equal((await fetch(url+'/cases')).status,403)
 assert.equal((await fetch(url+'/run',{method:'POST',headers:{...headers,origin:'https://example.invalid'}})).status,403)
 const archived=url+'/results/sample-C/'
 assert.equal((await fetch(archived+'result.json').then(r=>r.json())).decision.action,'ADAPTER')
 assert.equal(fs.existsSync(path.join(cwd,'runs')),false)
 checkZip(Buffer.from(await fetch(archived+'project.zip').then(r=>r.arrayBuffer())),path.join(__dirname,'../evidence/C'))
 const run=async id=>{
  const j=(await fetch(url+'/cases',{headers}).then(r=>r.json()))[id]
  const body=JSON.stringify({id,prompt:j.prompt,cable:j.cable,...j.limits,negative:true,engine:'rules'})
  const {key}=await fetch(url+'/run',{headers,body,method:'POST'}).then(r=>r.json())
  for(let i=0;i<100;i++){
   const state=await fetch(url+'/task/'+key,{headers}).then(r=>r.json())
   assert(!state.error,state.error)
   if(state.result)return state.result
   await wait(25)
  }
  assert.fail('task timeout')
 }
 const post=(route,body)=>fetch(url+route,{method:'POST',headers,body:JSON.stringify(body)})
 const {scanId,pairs}=await post('/discover',{mode:'example',engine:'rules'}).then(r=>r.json())
 assert.equal(pairs[0].build.size,8)
 assert.equal((await post('/generate',{scanId,index:8})).status,400)
 assert.equal((await post('/generate',{scanId:'expired',index:0})).status,400)
 const multi=await post('/generate',{scanId,index:0}).then(r=>r.json())
 assert.equal(multi.check.ok,true)
 const project=Buffer.from(await fetch(url+'/results/'+multi.id+'/project.zip').then(r=>r.arrayBuffer()))
 assert.equal(project.readUInt16LE(project.length-12),7)
 assert.ok(project.includes('adapter/pcb/PCB1.epcb2'))
 assert.ok(project.includes('board-check.html'))
 assert.ok(project.includes('routes.json'))
 assert.equal(multi.plan.paths[2].output,4)
 const c=await run('C')
 assert(c.check.ok&&!c.negative.ok)
 const zip=await fetch(url+'/results/'+c.id+'/project.zip')
 assert.equal(zip.headers.get('content-type'),'application/zip')
 checkZip(Buffer.from(await zip.arrayBuffer()),path.join(cwd,'runs',c.id))
 const d=await run('D')
 assert.equal(d.decision.action,'BLOCK')
 assert.equal((await fetch(url+'/results/'+d.id+'/project.zip')).status,404)
})

test('desktop limits the local service to its own window and shuts down on EOF', {timeout:15000},async t=>{
 const secret='2f'.repeat(32)
 const child=spawn(process.execPath,[path.join(__dirname,'../src/server.js'),'--desktop','--rules'],{
  env:{...process.env,PORT:'0',PB_DESKTOP_SESSION:secret},windowsHide:true
 })
 t.after(()=>{if(child.exitCode===null)child.kill()})
 const [msg]=await once(child.stdout,'data',{signal:AbortSignal.timeout(7000)})
 const url=new URL(String(msg).match(/http:\/\/127\.0\.0\.1:\d+\/\?mode=rules/)[0])
 const cookie='pb'+url.port+'='+secret
 assert.equal((await fetch(url)).status,403)
 assert.equal((await fetch(url,{headers:{cookie:cookie+'0'}})).status,403)
 const html=await fetch(url,{headers:{cookie}}).then(r=>r.text())
 assert.match(html,/<body data-desktop>/)
 assert.ok(!html.includes(secret))
 const headers={'x-pinbridge':html.match(/name="pb" content="(\w+)"/)[1]}
 assert.equal((await fetch(url.origin+'/cases',{headers})).status,403)
 assert.equal((await fetch(url.origin+'/cases',{headers:{...headers,cookie}})).status,200)
 const exit=once(child,'exit')
 child.stdin.end()
 assert.equal((await exit)[0],0)
})
