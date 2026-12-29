'use strict'
// Rebuild the compact, fixed-pin header library using easyeda-eprj3-skill scripts/build.js.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {execFileSync}=require('node:child_process')
const {gzipSync}=require('node:zlib')
if(!process.argv[2])throw Error('Specify path to the reference scripts/build.js')
const builder=path.resolve(process.argv[2])
const lib={}
const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'pb-header-'))
const read=(dir,file)=>fs.readFileSync(path.join(dir,file),'utf8')
for(let n=2;n<=40;n++){
 const pins=Array.from({length:n},(_,i)=>i+1)
 const nets=Object.fromEntries(pins.map(p=>[p,'PB_ROUTE_'+String(p).padStart(2,'0')]))
 const step=70,dy=(n-1)*step/2,cy=490+dy
 const dir=path.join(scratch,'h'+n)
 const design={name:'PinBridge',sheet:'PinBridge',parts:[],pcb:false,
  blocks:[{title:'PINBRIDGE    /    '+n+' PIN    /    J1 LEFT   -   J2 RIGHT   /   VERIFY BEFORE USE',parts:['J1','J2']}],
  sch:{place:{},wires:[],frames:{1:[200,235,1690,cy+dy+310]}}}
 for(const id of ['J1','J2']){
  const right=id==='J2'
  const name='PB_'+(right?'OUT':'IN')+'_'+n
  const def=pins.map((p,i)=>({num:String(p),name:'P'+p,x:right?-95:95,y:dy-i*step,rotation:right?0:180,length:20}))
  design.parts.push({id,footprint:{auto:'HDR'+n},symbol:{name,designator:'J',raw:true,pins:def,
   graphics:[{type:'RECT',body:{x:-75,y:-dy-35,x2:75,y2:dy+35}}]},pins:nets,value:name,pinoutSource:'PinBridge passive header, pin number order'})
  design.sch.place[id]=[right?1445:445,cy,0]
 }
 for(const p of pins){
  const y=cy+dy-(p-1)*step
  for(const [x,x2] of [[540,850],[1040,1350]])design.sch.wires.push({points:[[x,y],[x2,y]],net:nets[p]})
 }
 const json=path.join(scratch,'design.json')
 fs.writeFileSync(json,JSON.stringify(design))
 execFileSync(process.execPath,[builder,'--design',json,'--dir',dir,'--schematic-only','--quiet'],{stdio:['ignore','ignore','inherit']})
 const base='sch/Schematic1/'
 const data={marker:read(dir,'PinBridge.eprj3'),page:read(dir,base+'P1.esch2'),cfg:read(dir,base+'Schematic1.ecfg'),vars:read(dir,base+'Schematic1.evar')}
 lib[n]=gzipSync(JSON.stringify(data),{level:9}).toString('base64')
}
const output=path.resolve(__dirname,'../examples/headers.json')
fs.writeFileSync(output,JSON.stringify(lib,null,1)+'\n')
console.log(Object.keys(lib).length,fs.statSync(output).size)
fs.rmSync(scratch,{recursive:true,force:true})
