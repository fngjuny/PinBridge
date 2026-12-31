'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const {companion,selectPair}=require('../src/extension-agent')
const {readCurrent}=require('../extension/read')
const {pack,panel,entry}=require('../tools/build-extension')
const inputs=['mainboard','expansion'].map(k=>({net:JSON.parse(fs.readFileSync(path.join(__dirname,'..','examples',k,k+'.enet')))}))
const manifest=require('../extension/extension.json')

test('extension packages real menu and standalone panel without private inputs',async()=>{
 const raw=await pack()
 assert.equal(raw.readUInt32LE(),0x04034b50)
 const body=raw.toString('utf8')
 for(const file of ['extension.json','dist/index.js','iframe/index.html','NOTICE.txt'])assert(body.includes(file))
 assert(!body.includes('PB_API_KEY'))
 new vm.Script(panel().match(/<script>([\s\S]*)<\/script>/)[1])
 const context={eda:{sys_IFrame:{openIFrame:(...args)=>args}}}
 vm.runInNewContext(entry(),context)
 const fn=manifest.headerMenus.sch[0].menuItems[0].registerFn
 assert.equal((await context.edaEsbuildExportName[fn]())[0],'/iframe/index.html')
})
test('in-editor Agent tools inspect locally and open the same menu panel',async()=>{
 const apis={},context={eda:{...editor(),sys_ExternalApi:{register:(ns,name,fn)=>{apis[ns+'.'+name]=fn}},
  sys_IFrame:{openIFrame:()=>true}}}
 vm.runInNewContext(entry(),context)
 context.edaEsbuildExportName.activate()
 assert.equal(await apis['pinbridge.open'](),true)
 const result=await apis['pinbridge.inspect']()
 assert.equal(result.connectors.length,3)
 assert.equal(result.pairs.length,3)
 assert(!JSON.stringify(result).includes('pinInfoMap'))
})
function editor(){
 let uuid='one'
 return {
  dmt_SelectControl:{getCurrentDocumentInfo:()=>({uuid})},
  dmt_Schematic:{getAllSchematicPagesInfo:()=>['one','two'].map(uuid=>({uuid,parentSchematicUuid:'main'}))},
  dmt_EditorControl:{openDocument:id=>uuid=id,waitForDocumentReady:()=>true},
  sch_Document:{waitForAllDocsConsistent:()=>({ok:true})},
  sch_Drc:{check:()=>true},sch_ManufactureData:{getNetlistFile:()=>new Blob([JSON.stringify(inputs[0].net)])}
 }
}
test('multi-page capture restores active tab and checks source DRC',async()=>{
 const host=editor()
 const result=await readCurrent(host)
 assert.equal(result.pages,2)
 assert.equal(result.drc,true)
 assert.equal(host.dmt_SelectControl.getCurrentDocumentInfo().uuid,'one')
 host.sch_Document.waitForAllDocsConsistent=()=>({ok:false})
 await assert.rejects(readCurrent(host),/同步/)
})
test('separate revisions with identical page names only read the active schematic',async()=>{
 const host=editor()
 host.dmt_Schematic.getAllSchematicPagesInfo=()=>['one','two','three'].map(uuid=>({uuid,parentSchematicUuid:uuid==='two'?'other':'main',name:'P1'}))
 const opened=[],open=host.dmt_EditorControl.openDocument
 host.dmt_EditorControl.openDocument=uuid=>{opened.push(uuid);return open(uuid)}
 const result=await readCurrent(host)
 assert.equal(result.scope,'main')
 assert.equal(result.pages,2)
 assert.deepEqual(opened,['three','one'])
})
test('magnetic socket identified from footprint even with an IC-like ref',()=>{
 const {inventory,project}=require('../src/discovery')
 const net={components:{a:{props:{Designator:'U7',FootprintName:'磁吸母座_4P'},pinInfoMap:{1:{net:'GND'}}}}}
 assert.equal(project(inventory(net)).connectors[0].ref,'U7')
})
test('unknown sheet owner, changed source and unavailable DRC stop capture',async()=>{
 const host=editor()
 host.dmt_Schematic.getAllSchematicPagesInfo=()=>['one','two'].map(uuid=>({uuid,parentSchematicUuid:uuid==='two'?undefined:'main'}))
 await assert.rejects(readCurrent(host),/无法分辨/)
 const changed=editor()
 changed.sch_Drc.check=()=>{changed.dmt_EditorControl.openDocument('two');return true}
 await assert.rejects(readCurrent(changed),/切换/)
 const missing=editor()
 missing.sch_Drc.check=()=>null
 await assert.rejects(readCurrent(missing),/DRC/)
})
test('agent focus must resolve against real connector pairs or require a choice',()=>{
 const report={pairs:[{left:'J1',right:'CN8'},{left:'P2',right:'J9'}],boards:[{},{}],model:{plan:{focus:{left:'P2',right:'J9'}}}}
 assert.equal(selectPair(report),1)
 report.model.plan.focus.left='P404'
 assert.equal(selectPair(report),-1)
})
async function start(t){
 const {server,secret}=companion({build:async()=>{throw Error('unexpected generation')}})
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
 t.after(()=>server.close())
 return async(data,valid=true)=>{
  const response=await fetch('http://127.0.0.1:'+server.address().port+'/v1/agent',{method:'POST',body:JSON.stringify(data),headers:{Authorization:'Bearer '+(valid?secret:'bad')}})
  return {status:response.status,...await response.json()}
 }
}
test('agent rejects unpaired clients, filesystem paths and implicit model calls',async t=>{
 const call=await start(t)
 const scan={action:'scan',engine:'rules',inputs}
 assert.equal((await call(scan,false)).status,403)
 assert.equal((await call({...scan,inputs:['C:/private.enet']})).status,400)
 assert.match((await call({...scan,engine:'codex',goal:'SPI'})).error,/确认/)
})
test('agent checks exact pair, voltage, stale tickets and failed DRC before building',async t=>{
 const call=await start(t)
 const scan={action:'scan',engine:'rules',inputs}
 const {ticket,report}=await call(scan)
 assert.equal(report.pairs.length,9)
 const job={action:'build',index:0,left:'P2',right:'J9',ticket}
 assert.match((await call(job)).error,/接口已变更/)
 const bad=report.pairs.findIndex(p=>p.status==='BLOCK'&&p.left==='CN3'&&p.right==='P10')
 assert(bad>=0)
 assert.match((await call({...job,index:bad})).error,/5 V.*3\.3 V/)
 const fresh=await call({...scan,inputs:[{...inputs[0],drc:false},inputs[1]]})
 assert.match((await call(job)).error,/失效/)
 assert.match((await call({...job,ticket:fresh.ticket})).error,/DRC/)
})
test('protocol 10 rotates tickets, locks permissions and requires a prior build for recovery',async t=>{
 const call=await start(t)
 const {ticket,report,protocol}=await call({action:'scan',engine:'rules',inputs})
 assert.equal(protocol,10)
 const job={ticket,index:report.pairs.findIndex(p=>p.left==='P2'&&p.right==='J9'),left:'P2',right:'J9'}
 const request={...job,action:'decide',message:'',limits:{rewire:true,adapter:true}}
 const one=await call(request)
 assert.equal(one.turn.action,'REWIRE')
 assert.match((await call({...job,action:'build'})).error,/失效/)
 assert.match((await call({...job,ticket:one.ticket,action:'build'})).error,/不允许/)
 const two=await call({...request,ticket:one.ticket,limits:{rewire:false,adapter:true}})
 assert.equal(two.turn.action,'ADAPTER')
 assert.match((await call({...job,ticket:two.ticket,action:'repair',boardId:'unknown'})).error,/先生成/)
 const three=await call({...request,ticket:two.ticket})
 assert.equal(three.turn.action,'ADAPTER')
 assert.equal(three.turn.limits.rewire,false)
 assert.match((await call({...request,ticket:three.ticket,limits:{}})).error,/明确/)
 assert.match((await call({...job,ticket:three.ticket,action:'build'})).error,/不允许/)
})
