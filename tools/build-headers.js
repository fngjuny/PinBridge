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
 const width=Math.max(800,550+50*n),height=n*100+300
 const design={name:'PinBridge',sheet:'PinBridge',parts:[],board:{width,height,layers:2},
  pcb:{place:{J1:[150,height/2,180],J2:[width-150,height/2,180]},mode:'placed-only'},
  blocks:[{title:'PINBRIDGE    /    '+n+' PIN    /    J1 LEFT   -   J2 RIGHT   /   VERIFY BEFORE USE',parts:['J1','J2']}],
  sch:{place:{},wires:[],frames:{1:[200,235,1690,cy+dy+310]}}}
 for(const id of ['J1','J2']){
  const right=id==='J2'
  const name='PB_'+(right?'OUT':'IN')+'_'+n
  const def=pins.map((p,i)=>({num:String(p),name:'P'+p,x:right?-95:95,y:dy-i*step,rotation:right?0:180,length:20}))
  design.parts.push({id,footprint:{auto:'HDR'+n,hole:40},symbol:{name,designator:'J',raw:true,pins:def,
   graphics:[{type:'RECT',body:{x:-75,y:-dy-35,x2:75,y2:dy+35}}]},pins:nets,value:name,pinoutSource:'PinBridge passive header, pin number order'})
  design.sch.place[id]=[right?1445:445,cy,0]
 }
 for(const p of pins){
  const y=cy+dy-(p-1)*step
  for(const [x,x2] of [[540,850],[1040,1350]])design.sch.wires.push({points:[[x,y],[x2,y]],net:nets[p]})
 }
 const json=path.join(scratch,'design.json')
 fs.writeFileSync(json,JSON.stringify(design))
 execFileSync(process.execPath,[builder,'--design',json,'--dir',dir,'--quiet'],{stdio:['ignore','ignore','inherit']})
 const base='sch/Schematic1/'
 const data={pcb:read(dir,'pcb/PCB1.epcb2'),marker:read(dir,'PinBridge.eprj3'),page:read(dir,base+'P1.esch2'),cfg:read(dir,base+'Schematic1.ecfg'),vars:read(dir,base+'Schematic1.evar')}
 // 4.1 requires these fields. The legacy drawing frame referenced an absent decorative bitmap.
 const {rows,stringify}=require('../src/schematic')
 const page=rows(data.page).filter(([h,v])=>h.type!=='OBJ'||!v.content?.startsWith('blob:'))
 for(const [h,v] of page)if(h.type==='TEXT')v.strikeout??=false
 data.page=stringify(page)
 const pcb=rows(data.pcb)
 for(const [h,v] of pcb){
  if(h.type==='PREFERENCE')v.preferenceConfig??=''
  if(h.type==='PRIMITIVE')v.display??=true
 }
 // Use the schematic's actual device identity, not a second device named after its footprint.
 const devices=new Map()
 for(let i=0;i<page.length;i++)if(page[i][1]?.docType==='DEVICE'){
  const meta=page[i+1][1]
  devices.set(meta.attributes.Symbol,{uuid:page[i][1].uuid,meta})
 }
 const renamed=new Map()
 for(let i=0;i<pcb.length;i++)if(pcb[i][1]?.docType==='DEVICE'){
  const d=devices.get(pcb[i+1][1].attributes.Symbol)
  renamed.set(pcb[i][1].uuid,d)
  pcb[i+1][1]=d.meta
 }
 for(const [h,v] of pcb)if(h.type==='COMPONENT'){
  const d=renamed.get(JSON.parse(v.attrs.DeviceName).uuid)
  v.attrs.DeviceName=JSON.stringify({uuid:d.uuid,name:d.meta.title,source:''})
 }
 data.pcb=stringify(pcb)
 for(const [old,d] of renamed)data.pcb=data.pcb.replaceAll(old,d.uuid)
 lib[n]=gzipSync(JSON.stringify(data),{level:9}).toString('base64')
}
const output=path.resolve(__dirname,'../examples/headers.json')
fs.writeFileSync(output,JSON.stringify(lib,null,1)+'\n')
console.log(Object.keys(lib).length,fs.statSync(output).size)
fs.rmSync(scratch,{recursive:true,force:true})
