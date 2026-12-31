'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const cwd=require('node:path').resolve(__dirname,'..')
test('released four-pin example: prototype pads and diagnostics',()=>{
 assert.match(execFileSync(process.execPath,['examples/demo090/check-demo.cjs'],{cwd,encoding:'utf8'}),/PASS/)
})
test('public SPI proof has a deterministic rules baseline without model claims',()=>{
 const r=JSON.parse(execFileSync(process.execPath,['tools/prove-agent.js','rules'],{cwd,encoding:'utf8'}))
 assert.equal(r.ok,true)
 assert.equal(r.model,undefined)
 assert.deepEqual(r.order,[2,1,4,3,6,5])
 assert.equal(r.samples.length,2)
})
