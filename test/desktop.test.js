'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path'),fs=require('node:fs')
const child=require('node:child_process')
test('EDA staging preserves bytes across volumes when the Windows copy operation fails',async t=>{
 const root=path.resolve(__dirname,'../evidence/multi/8pin/adapter')
 let stage
 t.mock.method(fs,'copyFileSync',()=>{throw Object.assign(Error('copy failed'),{code:'UNKNOWN'})})
 const original=child.execFile
 t.after(()=>{child.execFile=original})
 child.execFile=(exe,args,opts,done)=>{
  let value
  if(args[0]==='open'){
   const file=args[args.indexOf('--path')+1]
   stage=path.dirname(file)
   assert.notEqual(path.resolve(stage),root)
   for(const name of ['PinBridge.eprj3','sch/Schematic1/P1.esch2','sch/Schematic1/Schematic1.evar'])
    assert.deepEqual(fs.readFileSync(path.join(stage,name)),fs.readFileSync(path.join(root,name)))
   value={headless:true,sessionId:'unit-test',path:file}
  }else if(args[0]==='invoke')value={net:{components:{}},passed:true,violations:[]}
  else assert.equal(args[0],'session')
  done(null,{stdout:JSON.stringify({ok:true,value})})
 }
 const {exportProject}=require('../src/eda')
 assert.equal((await exportProject(path.join(root,'PinBridge.eprj3'))).passed,true)
 assert.ok(stage&&!fs.existsSync(stage))
})
