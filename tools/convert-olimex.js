'use strict'
// Intentionally restricted to the reviewed Rev L KiCad 5 export, not a general importer.
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict')
const raw=fs.readFileSync(process.argv[2])
assert.equal(crypto.createHash('sha256').update(raw).digest('hex'),'ff76ff0c234375e872dceaf05941810b6956fc919b2750c282dc336eb0085da3')
const text=raw.toString('utf8')
const components={}
let component,net
const val=s=>s.startsWith('"')?JSON.parse(s):s
for(const line of text.split(/\r?\n/)){
 const ref=line.match(/^    \(comp \(ref ([^)]+)\)/)
 if(ref){
  const Designator=ref[1]
  assert(!components[Designator])
  component=components[Designator]={props:{Designator},pinInfoMap:{}}
 }
 if(/^  \(libparts/.test(line))component=null
 const field=line.match(/^      \((value|footprint) (.+)\)$/)
 if(field&&component)component.props[field[1]==='value'?'Name':'FootprintName']=val(field[2])
 const name=line.match(/^    \(net \(code \d+\) \(name (.+)\)$/)
 if(name)net=val(name[1])
 const node=line.match(/^      \(node \(ref ([^)]+)\) \(pin ([^)]+)\)/)
 if(node){
  const pins=components[node[1]].pinInfoMap
  assert(net&&(!pins[node[2]]||pins[node[2]].net===net))
  pins[node[2]]={net}
 }
}
const pins=Object.values(components).flatMap(c=>Object.values(c.pinInfoMap))
assert.equal(pins.length+4,text.match(/^\s*\(node \(ref/gm).length)
assert.equal(new Set(pins.map(p=>p.net)).size,125)
fs.writeFileSync(require('node:path').join(__dirname,'../test/fixtures/olimex/poe-L.enet'),JSON.stringify({components})+'\n')
console.log(Object.keys(components).length,pins.length)
