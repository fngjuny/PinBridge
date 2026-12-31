'use strict'
// Check archived public results without a model, an EDA session, or a network connection.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const {createHash} = require('node:crypto')
const load = file => JSON.parse(fs.readFileSync(path.join(__dirname,file),'utf8').replace(/^\uFEFF/,''))
const meta = load('meta.json')
const ref = load('codex.json')
const qwen = load('qwen3.json')
const control = load('qwen25.json')
const old = load('../../agent100/decision.json')
const expected = {pair:['P2','J9'], order:[2,1,4,3,6,5], conflict:'BLOCK'}
assert.equal(ref.build,meta.commit)
assert.equal(ref.model,meta.codex.model)
assert.equal(qwen.model,meta.qwen3.alias)
assert.equal(ref.build,'4646c84424488baf6a115efe46bfcd074efba51a')
assert.deepEqual(ref.samples.map(s=>s.file),['examples/mainboard/mainboard.enet','examples/expansion/expansion.enet'])
for (const sample of ref.samples) {
  const data=fs.readFileSync(path.resolve(__dirname,'../../..',sample.file))
  assert.equal(createHash('sha256').update(data).digest('hex'),sample.sha256)
}
function sameInput(r) {
  assert.equal(r.version,'0.10.0')
  assert.equal(r.build,ref.build)
  assert.equal(r.goal,old.goal)
  assert.equal(r.mode,'full')
  assert.deepEqual(r.samples,ref.samples)
}
for (const r of [ref,qwen,control]) {
  sameInput(r)
  assert.deepEqual(r.expected,expected)
}
assert.equal(control.ok,false)
assert.equal(control.failure,'invalid-output')
assert.equal(control.live,false)
assert.equal(ref.engine,'codex')
assert.equal(ref.model,old.model)
assert.equal(qwen.engine,'api')
assert.equal(qwen.model,'Qwen3-4B-Instruct-2507-Q4_K_M')
for (const r of [ref,qwen]) {
  assert.equal(r.live,true)
  assert.equal(r.ok,true)
  for(const k of ['pair','order','conflict']) assert.deepEqual(r[k],expected[k])
  assert.equal(r.result.source,'eda')
  assert.equal(r.result.paths,6)
  assert.equal(r.result.pads,12)
  assert.equal(r.result.tracks,18)
  assert.equal(r.result.schematicDrc,true)
  assert.equal(r.result.pcbDrc,true)
}
console.log('PASS · matching build, input hashes, goal, P2/J9, mapping, BLOCK and both DRC checks')

const timeout=load('qwen3-default.json')
sameInput(timeout)
assert.equal(timeout.live,true)
assert.equal(timeout.ok,false)
assert.equal(timeout.failure,'timeout')
const run=load('conversation.json')
sameInput(run)
assert.equal(run.model,qwen.model)
assert.deepEqual(run.proposedConnectors,[['A','J1'],['A','P2'],['B','J9']])
assert.deepEqual([run.focus.left,run.focus.right],expected.pair)
assert.deepEqual(run.order,expected.order)
assert.equal(run.protocol,10)
assert.equal(run.conflict,expected.conflict)
assert.equal(run.turns.length,2)
for(const [i,t] of run.turns.entries()) {
  assert.equal(t.message,old.turns[i].message)
  assert.equal(t.source,'api')
  assert.equal(t.model,qwen.model)
  assert.equal(t.action,old.turns[i].action)
  assert.deepEqual(t.limits,old.turns[i].limits)
}
assert.deepEqual(run.readback,qwen.result)
assert.equal(run.stage,'complete')
assert.equal(run.ok,true)
assert.equal(run.repair.accepted,true)
const {before,after,changes}=run.repair
assert.deepEqual(changes.map(x=>[x.net,x.action]),[['PB_05_SCK','EXTEND_LINE'],['PB_01_GND','RESTORE_LINE']])
assert.deepEqual([before.paths,before.copper,before.schematicDrc,before.pcbDrc],[5,false,false,false])
assert.deepEqual([after.paths,after.copper,after.schematicDrc,after.pcbDrc],[6,true,true,true])
console.log('PASS · model decisions REWIRE → ADAPTER, copied fault 5/6 → 6/6')
const failedRuns=[['dialogue-stop.json','STOP'],['dialogue-ask.json','ASK']]
for(const [name,action] of failedRuns) {
  const failed=load(name)
  sameInput(failed)
  assert.equal(failed.ok,false)
  assert.equal(failed.stage,'decide-2')
  assert.equal(failed.turns[1].action,action)
  assert.equal(failed.readback,undefined)
}
