'use strict'
// Coordinates in mils. Through-hole headers are on the component side, pin 1 at the top.
const {rows,stringify}=require('./schematic')
const fp=require('./footprints')
function layout(plan){
 if(plan.footprints)return fp.route(plan)
 const n=plan.size,width=Math.max(800,550+50*n),height=300+n*100
 const left=150,right=width-150,y=i=>height-200-(i-1)*100
 const lines=[],vias=[],pads=[]
 const easy=plan.paths.every(p=>Math.abs(p.input-p.output)<=1)
 for(const p of plan.paths){
  const net=p.net,a=y(p.input),b=y(p.output)
  pads.push(['J1',p.input,net,left,a],['J2',p.output,net,right,b])
  const wire=(layer,...points)=>{
   for(let i=1;i<points.length;i++)lines.push([net,layer,...points[i-1],...points[i],14])
  }
  if(easy){
   if(a===b)wire(1,[left,a],[right,b])
   else{
    const mid=width/2
    wire(a>b?1:2,[left,a],[mid-50,a],[mid+50,b],[right,b])
   }
  }else{
   // Each net gets a separate bottom-layer column. Incoming and outgoing
   // half-rows alternate on top, so no permutation needs a shared lane.
   const x=width/2+(p.input-(n+1)/2)*50
   wire(1,[left,a],[x,a])
   wire(2,[x,a],[x,b+50])
   wire(1,[x,b+50],[right-115,b+50],[right-65,b],[right,b])
   for(const v of [a,b+50])vias.push([net,x,v,26,12])
  }
 }
 return {width,height,lines,vias,pads}
}
function compareSets(actual,expected,label){
 const key=a=>a.map(v=>typeof v==='number'?Math.round(v*1000)/1000:v)
 const want=new Set(expected.map(a=>JSON.stringify(key(a))))
 for(const item of actual)if(!want.delete(JSON.stringify(key(item))))throw Error('PCB '+label+' 多余或不符 '+JSON.stringify(item))
 if(want.size)throw Error('PCB '+label+' 缺失 '+[...want][0])
}
function checkCopper(plan,{lines,vias,pads}){
 const ref=layout(plan)
 compareSets(pads,ref.pads,'焊盘')
 compareSets(lines,ref.lines,'走线')
 compareSets(vias,ref.vias,'过孔')
 return {ok:true,widthMm:+(ref.width*.0254).toFixed(3),heightMm:+(ref.height*.0254).toFixed(3),
  layers:2,pads:pads.length,tracks:lines.length,vias:vias.length,nets:plan.size,source:'template',drc:null}
}
function componentRefs(records){
 return new Map(records.filter(([h,v])=>h.type==='ATTR'&&v.key==='Designator'&&v.parentId&&['J1','J2'].includes(v.value)).map(([,v])=>[v.parentId,v.value]))
}
function verifyNative(plan,source,records,expected){
 const parts=plan.footprints
 const blocks=fp.extract(source)
 if(blocks.length!==new Set(parts.map(p=>p.uuid)).size)throw Error('封装数量不一致')
 for(const part of parts){
  if(!blocks.some(x=>x.uuid===part.uuid&&x.source===part.source))throw Error('封装图元已变化')
  const parsed=fp.describe({footprints:blocks},{footprintId:part.uuid})
  parsed.pads.sort((a,b)=>Number(a.num)-Number(b.num))
  if(JSON.stringify(parsed.pads)!==JSON.stringify(part.pads))throw Error('封装焊盘信息不一致')
 }
 const doc=records.slice(records.findIndex(([h,v])=>h.type==='DOCHEAD'&&v.docType==='PCB'))
 const refs=componentRefs(doc),pads=[],lines=[],vias=[],nets=[],seen=new Set()
 let edges=0
 for(const [h,v] of doc){
  if(h.type==='COMPONENT'){
   const i=Number(refs.get(h.id)?.[1])-1,loc=expected.places[i]
   if(!loc||loc.x!==v.x||loc.y!==v.y||loc.angle!==v.angle||v.layerId!==1)throw Error('器件位置不符')
   if(!doc.some(([k,p])=>k.type==='ATTR'&&p?.parentId===h.id&&p.key==='Footprint'&&p.value===parts[i].uuid))throw Error('封装引用错误')
   seen.add(i)
  }
  if(h.type==='PAD_NET'){
   const [,id,num,pid]=JSON.parse(h.id),ref=refs.get(id),i=Number(ref?.[1])-1,p=parts[i]?.pads.find(x=>x.id===pid)
   if(!p||p.num!==num)throw Error('焊盘引用错误')
   const place=expected.places[i],[dx,dy]=fp.rotate(p.x,p.y,place.angle)
   pads.push([ref,Number(num),v.padNet,place.x+dx,place.y+dy])
  }
  if(h.type==='LINE'&&[1,2].includes(v.layerId))lines.push([v.netName,v.layerId,v.startX,v.startY,v.endX,v.endY,v.width])
  if(h.type==='VIA')vias.push([v.netName,v.centerX,v.centerY,v.viaDiameter,v.holeDiameter])
  if(h.type==='NET'&&JSON.parse(h.id)[1])nets.push([JSON.parse(h.id)[1]])
  if(h.type==='POLY'&&v.layerId===11){
   if(JSON.stringify(v.path)!==JSON.stringify(['R',0,expected.height,expected.width,expected.height,0,0]))throw Error('板框异常')
   edges++
  }
 }
 if(edges!==1||seen.size!==2)throw Error('器件或板框不完整')
 compareSets(nets,plan.paths.map(p=>[p.net]),'网络')
 return checkCopper(plan,{pads,lines,vias})
}
function verifyBoard(plan,source){
 const records=rows(source)
 if(!plan.boardId||!records.some(([h,v])=>h.type==='DOCHEAD'&&v.docType==='PCB'&&v.uuid===plan.boardId))throw Error('PCB 编号不符')
 if(plan.footprints)return verifyNative(plan,source,records,layout(plan))
 const refs=componentRefs(records),positions=new Map(),pads=[],lines=[],vias=[]
 const footprint=new Map(),nets=[]
 const expected=layout(plan)
 let outlines=0
 for(const [h,v] of records){
  if(h.type==='PAD'){
   if(!v.plated||v.layerId!==12||v.hole.width!==40||v.hole.height!==40||v.defaultPad.width!==60||v.defaultPad.height!==60)throw Error('PCB 排针孔径或焊盘异常')
   footprint.set(h.id,v)
  }
  if(h.type==='COMPONENT'){
   if(v.layerId!==1||v.angle!==180||!refs.has(h.id))throw Error('PCB 排针角度或层异常')
   positions.set(h.id,v)
  }
  if(h.type==='POLY'&&v.layerId===11){
   outlines++
   if(JSON.stringify(v.path)!==JSON.stringify(['R',0,expected.height,expected.width,expected.height,0,0]))throw Error('PCB 板框异常')
  }
  if(h.type==='NET'){
   const name=JSON.parse(h.id)[1]
   if(name)nets.push([name])
  }
  if(h.type==='LINE'&&[1,2].includes(v.layerId))lines.push([v.netName,v.layerId,v.startX,v.startY,v.endX,v.endY,v.width])
  if(h.type==='VIA')vias.push([v.netName,v.centerX,v.centerY,v.viaDiameter,v.holeDiameter])
 }
 if(outlines!==1||positions.size!==2||footprint.size!==plan.size)throw Error('PCB 板框或器件数量无效')
 compareSets(nets,plan.paths.map(p=>[p.net]),'网络')
 for(const [h,v] of records)if(h.type==='PAD_NET'){
  const [,id,pin,padId]=JSON.parse(h.id),part=positions.get(id),pad=footprint.get(padId)
  if(!part||!pad||pad.num!==pin)throw Error('PCB 焊盘引用异常')
  pads.push([refs.get(id),Number(pin),v.padNet,part.x-pad.centerX,part.y-pad.centerY])
 }
 return checkCopper(plan,{pads,lines,vias})
}
function composeBoard(plan,base,randomId){
 const records=rows(base),refs=componentRefs(records)
 const {width,height,lines,vias,places}=layout(plan)
 let ticket=Math.max(...records.map(([h])=>h.ticket))
 function add(type,body){
  records.push([{type,ticket:++ticket,id:randomId()},{partitionId:'',groupId:0,...body,locked:false,zIndex:-1}])
 }
 const doc=records.slice(records.findIndex(([h,v])=>h.type==='DOCHEAD'&&v.docType==='PCB'))
 for(const [h,v] of doc){
  if(places&&h.type==='POLY'&&v.layerId===11)v.path=['R',0,height,width,height,0,0]
  if(h.type==='NET'){
   const label=JSON.parse(h.id)[1]
   if(label.startsWith('PB_ROUTE_'))h.id=JSON.stringify(['NET',plan.paths[Number(label.slice(-2))-1].net])
  }
  if(h.type==='PAD_NET'){
   const [,id,num]=JSON.parse(h.id)
   if(places){
    const pad=plan.footprints[Number(refs.get(id)[1])-1].pads[Number(num)-1]
    h.id=JSON.stringify(['PAD_NET',id,num,pad.id])
   }
   v.padNet=plan.paths.find(p=>(refs.get(id)==='J1'?p.input:p.output)===Number(num)).net
  }
  if(h.type==='COMPONENT'&&refs.has(h.id)){
   if(places){
    const i=Number(refs.get(h.id)[1])-1
    Object.assign(v,places[i])
    v.pinSwapInfo=Object.fromEntries(plan.footprints[i].pads.map(p=>[h.id+p.id,{pinClass:'',differentialPairClass:''}]))
   }
   // Match JLCEDA's channel IDs for this fixed page: frame, J1, J2.
   v.attrs['Channel ID']=refs.get(h.id)==='J1'?'$1I2':'$1I3'
   v.attrs['Add into BOM']='yes'
  }
  if(h.type==='ATTR'&&v.key==='Designator'&&refs.has(v.parentId))
   Object.assign(v,{...(places?{x:places[Number(refs.get(v.parentId)[1])-1].x}:{}),y:height-85,angle:0,origin:'CENTER_MIDDLE',fontSize:42})
 }
 for(const [netName,layerId,startX,startY,endX,endY,w] of lines)add('LINE',{netName,layerId,startX,startY,endX,endY,width:w})
 for(const [netName,centerX,centerY,viaDiameter,holeDiameter] of vias)add('VIA',{
  netName,centerX,centerY,viaDiameter,holeDiameter,viaType:'NORMAL',ruleName:'viaSize',
  topSolderExpansion:null,bottomSolderExpansion:null,unusedInnerLayers:[]})
 function label(text,x,y,fontSize){
  add('STRING',{text,x,y,layerId:3,fontFamily:'default',fontSize,strokeWidth:6,bold:0,italic:0,origin:'CENTER_MIDDLE',angle:0,reverse:false,expansion:0,mirror:false})
 }
 label('PB '+plan.size+'P',width/2,height-85,42)
 label(plan.testOnly?'TEST ONLY':'PINBRIDGE',width/2,76,38)
 if(places){
  for(const [ref,num,,x,y] of layout(plan).pads)if(num===1)label('1',ref==='J1'?55:width-55,y,30)
 }else for(let i=1;i<=plan.size;i++)for(const x of [53,width-53])label(String(i),x,height-200-(i-1)*100,30)
 const pcb=stringify(records)
 return {pcb,board:verifyBoard(plan,pcb)}
}
module.exports={layout,composeBoard,verifyBoard,checkCopper}
