'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {inventory,project,match}=require('../src/discovery')
const {prepare}=require('../src/generate')
const {checkFit}=require('../tools/check-fit')
const read=file=>JSON.parse(fs.readFileSync(path.resolve(__dirname,file),'utf8'))

test('OLIMEX Rev L preserves 137 components and does not authorize ambiguous connections',()=>{
 const all=inventory(read('fixtures/olimex/poe-L.enet'))
 const pins=all.flatMap(c=>c.pins)
 assert.equal(all.length,137)
 assert.equal(pins.length,439)
 assert.equal(new Set(pins.map(p=>p.net)).size,125)
 const board=project(all)
 assert.deepEqual(Object.fromEntries(board.connectors.map(c=>[c.ref,c.pins.length])),
  {UEXT1:10,BAT1:2,'USB-UART1':6,LAN_CON1:11,MICRO_SD1:10,EXT1:10,EXT2:10})
 const u=board.connectors.find(c=>c.ref==='UEXT1')
 assert.deepEqual(u.pins.slice(4,6).map(p=>p.role),['SCL','SDA'])
 assert.equal(u.pins[0].voltage,3.3)
 const boards=[board],pairs=match(boards)
 assert.equal(pairs.length,21)
 for(const [i,p] of pairs.entries()){
  assert.notEqual(p.status,'CANDIDATE')
  assert.throws(()=>prepare({boards,pairs},i))
 }
})
test('UART crosses endpoints, SPI and SWD follow signals, unequal lengths stop',()=>{
 for(const [left,right,expected] of [
  [['GND','TX','RX'],['GND','TX','RX'],[1,3,2]],
  [['GND','3V3','MOSI','MISO','SCK','CS'],['3V3','GND','MISO','MOSI','CS','SCK'],[2,1,4,3,6,5]],
  [['GND','SWCLK','SWDIO'],['SWDIO','GND','SWCLK'],[2,3,1]],
  [['SWDIO','GND'],['SWDIO','GND','SWCLK'],null]
 ]){
  const boards=[left,right].map((nets,i)=>project(inventory({components:{port:{
   props:{Designator:'J'+(i+1)},pinInfoMap:Object.fromEntries(nets.map((net,j)=>[j+1,{net}]))
  }}})))
  const report={boards,pairs:match(boards)}
  if(!expected){assert.throws(()=>prepare(report,0),/针数不同/);continue}
  const {plan,check}=prepare(report,0)
  assert.equal(check.ok,true)
  assert.deepEqual(plan.paths.map(p=>p.output),expected)
 }
})
test('manual fit checks mate, pitch, reversal and original pin order independently of cross wiring',()=>{
 const plan=read('../evidence/multi/6pin/routes.json')
 const fit=read('../examples/fit-spi.json')
 plan.paths.reverse()
 assert.ok(checkFit(plan,fit).ok)
 fit.right.order.reverse()
 fit.left.mate=fit.left.header
 fit.left.pitchMm=2
 assert.equal(checkFit(plan,fit).issues.length,3)
 assert.match(checkFit(plan,fit).issues.join(' '),/反插/)
 fit.right.order[2]='6'
 assert.throws(()=>checkFit(plan,fit),/不重复/)
})
