'use strict'
const {rows,stringify}=require('./schematic')
const round=x=>Math.round(x*1000)/1000
const rotate=(x,y,angle)=>({0:[x,y],90:[-y,x],180:[-x,-y],270:[y,-x]})[angle]
function split(records){
 const chunks=[]
 for(const pair of records){
  if(pair[0].type==='DOCHEAD')chunks.push([])
  if(!chunks.length)throw Error('缺少封装文档头')
  chunks.at(-1).push(pair)
 }
 return chunks
}
function extract(text){
 return split(rows(text)).filter(c=>c[0][1].docType==='FOOTPRINT')
  .map(c=>({uuid:c[0][1].uuid,source:stringify(c)}))
}
function parsePart(item,port){
 if(typeof item.source!=='string'||item.source.length>3000000)throw Error('封装文件无效或过大')
 const raw=item.source.trimEnd()
 const list=rows(raw.endsWith('|')?raw:raw+'|'),head=list[0][1]
 // Project-library exports may repeat the same head immediately after META.
 if(list[1]?.[0].type==='META'&&list[2]?.[0].type==='DOCHEAD'&&list[2][1].docType==='FOOTPRINT'&&list[2][1].uuid===head.uuid)list.splice(2,1)
 if(split(list).length!==1||head.docType!=='FOOTPRINT'||head.uuid!==port.footprintId||!/^[-\w]{6,80}$/.test(head.uuid))
  throw Error('封装编号与网表不符')
 const pads=[]
 for(const [h,v] of list){
  if(h.type==='CANVAS')v.layerBrightness??='NORMAL'
  if(h.type==='PREFERENCE')v.preferenceConfig??=''
  if(h.type==='PRIMITIVE')v.display??=true
  if(h.type!=='PAD')continue
  const shape=v.defaultPad
  const values=[v.centerX,v.centerY,shape?.width,shape?.height,v.padAngle??0,v.hole?.width??0,v.hole?.height??0]
  if(!values.every(q=>Number.isFinite(q)&&Math.abs(q)<=20000)||shape.width<=0||shape.height<=0||
    ![1,12].includes(v.layerId)||!h.id||typeof h.id!=='string')throw Error('封装焊盘几何不支持')
  const [x,y,w,hgt,angle,hole,slot]=values
  pads.push({num:String(v.num),id:h.id,x,y,w,h:hgt,angle,hole,slot,layer:v.layerId,shape:shape.padType})
 }
 return {uuid:head.uuid,name:port.footprint,kind:port.kind,pads,source:stringify(list)}
}
function describe(board,port){
 const sources=(board.footprints||[]).filter(x=>x.uuid===port.footprintId)
 if(!sources.length)return null
 if(sources.some(x=>x.source!==sources[0].source))throw Error('同一封装编号存在不同版本')
 return parsePart(sources[0],port)
}
function prepare(plan,boards,ports){
 const parts=ports.map((c,i)=>describe(boards[i]||boards[0],c))
 if(!parts.some(Boolean)){
  if(boards.some(b=>b.native))throw Error('缺少工程封装，请检查工程库或随网表导入同版 PCB 文件')
  return
 }
 if(!parts.every(Boolean))throw Error('只有一端具备封装，请补充另一端同版本 PCB')
 if(parts[0].uuid===parts[1].uuid&&parts[0].source!==parts[1].source)throw Error('同名封装版本不一致')
 for(const part of parts){
  if(part.pads.length!==plan.size||new Set(part.pads.map(x=>x.id)).size!==plan.size)throw Error('存在附加、重复或缺失焊盘，限预览')
  part.pads.sort((a,b)=>Number(a.num)-Number(b.num))
  if(part.pads.some((p,i)=>p.num!==String(i+1)||p.angle%90!==0||p.layer===12&&p.hole<=0))throw Error('仅自动布线连续数字焊盘、正交角度')
  const a=part.pads[0],b=part.pads.at(-1)
  part.angle=a.x===b.x?(a.y>b.y?0:180):(a.x>b.x?90:270)
  let last
  for(const p of part.pads){
   const [x,y]=rotate(p.x,p.y,part.angle)
   if(last&&(Math.abs(x-last.x)>.01||last.y-y<15))throw Error('非单排或间距过小，限预览')
   last={x,y}
  }
 }
 plan.footprints=parts
 plan.note=plan.note.replace('通用 2.54 mm 单排针','源封装复用（请核对配对件及插合面）')
}
function route(plan){
 const n=plan.size,parts=plan.footprints
 const banks=parts.map(part=>part.pads.map(p=>{
  const [x,y]=rotate(p.x,p.y,part.angle)
  const side=(p.angle+part.angle)%180!==0
  return {...p,x,y,w:side?p.h:p.w,h:side?p.w:p.h}
 }))
 const pitch=Math.max(100,...banks.map(ps=>(ps[0].y-ps.at(-1).y)/(n-1)))
 const lane=Math.ceil(pitch/10)*10
 const margin=Math.ceil(Math.max(300,...banks.flat().map(p=>Math.max(p.w,p.h)+170)))
 const span=(n-1)*lane
 const height=span+2*margin
 const fan=Math.ceil(Math.max(120,...banks.map(ps=>Math.abs(span-ps[0].y+ps.at(-1).y))))
 const mid=2*margin+fan+60+25*n,width=2*mid
 const places=[],pads=[],shapes=[],lines=[],vias=[]
 for(const [i,ps] of banks.entries()){
  const x=i?width-margin:margin
  const dx=x-ps[0].x,dy=(height-ps[0].y-ps.at(-1).y)/2
  places.push({x:round(dx),y:round(dy),angle:parts[i].angle})
  for(const p of ps){p.x=round(p.x+dx);p.y=round(p.y+dy)}
 }
 const minPitch=Math.min(...banks.flatMap(ps=>ps.slice(1).map((p,i)=>ps[i].y-p.y)))
 const trace=minPitch<40?6:12
 const straight=plan.paths.every(p=>p.input===p.output)
 for(const p of plan.paths){
  const a=banks[0][p.input-1],b=banks[1][p.output-1],net=p.net
  pads.push(['J1',p.input,net,a.x,a.y],['J2',p.output,net,b.x,b.y])
  shapes.push(a,b)
  const wire=(layer,...pts)=>{
   for(let j=1;j<pts.length;j++)if(pts[j-1].some((v,i)=>v!==pts[j][i]))lines.push([net,layer,...pts[j-1],...pts[j],trace])
  }
  const escape=margin-50
  const left=[a.x+escape,a.y],right=[b.x-escape,b.y]
  if(straight){wire(1,[a.x,a.y],left,right,[b.x,b.y]);continue}
  const x=mid+(p.input-(n+1)/2)*50
  const y1=height-margin-(p.input-1)*lane,y2=height-margin-(p.output-1)*lane+lane/2
  wire(1,[a.x,a.y],left,[left[0]+fan,y1],[x,y1])
  wire(2,[x,y1],[x,y2])
  wire(1,[x,y2],[right[0]-fan,y2],right,[b.x,b.y])
  for(const y of [y1,y2])vias.push([net,x,y,26,12])
 }
 return {width,height,lines,vias,pads,shapes,places}
}
function embed(text,plan){
 const chunks=split(rows(text)),parts=plan.footprints
 const doc=chunks.at(-1),types=new Map(),devices=new Map()
 for(const [h,v] of doc)if(h.type==='ATTR'&&v?.key==='Designator'&&['J1','J2'].includes(v.value))types.set(v.parentId,Number(v.value[1])-1)
 for(const [h,v] of doc)if(h.type==='ATTR'&&v&&types.has(v.parentId)){
  const i=types.get(v.parentId)
  if(v.key==='Device')devices.set(v.value,i)
  if(v.key==='Footprint')v.value=parts[i].uuid
 }
 if(devices.size!==2)throw Error('无效器件模板')
 for(const c of chunks)if(c[0][1].docType==='DEVICE'&&devices.has(c[0][1].uuid)){
  const p=parts[devices.get(c[0][1].uuid)],attr=c.find(([h])=>h.type==='META')[1].attributes
  attr.Footprint=p.uuid
  attr.FootprintName=JSON.stringify({uuid:p.uuid,name:p.name,source:''})
 }
 const idx=chunks.findIndex(c=>c[0][1].docType==='FOOTPRINT')
 if(idx<0)throw Error('模板缺少封装')
 const unique=[...new Map(parts.map(p=>[p.uuid,p])).values()]
 chunks.splice(idx,1,...unique.map(p=>rows(p.source)))
 return stringify(chunks.flat())
}
function preview(part){
 const ps=part.pads
 if(!ps.length||ps.length>512)return ''
 const range=k=>[Math.min(...ps.map(p=>p[k])),Math.max(...ps.map(p=>p[k]))]
 const [x,X]=range('x'),[y,Y]=range('y')
 const m=Math.max(...ps.map(p=>Math.max(p.w,p.h)))+10
 const view=[x-m,-Y-m,X-x+2*m,Y-y+2*m].join(' ')
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+view+'">'+ps.map(p=>
  '<g transform="translate('+p.x+' '+(-p.y)+') rotate('+(-p.angle)+')"><rect width="'+p.w+'" height="'+p.h+'" x="'+(-p.w/2)+'" y="'+(-p.h/2)+'" rx="'+(/ELLIPSE|ROUND|CIRCLE/i.test(p.shape)?Math.min(p.w,p.h)/2:1)+'" fill="'+(p.num==='1'?'#ff8855':'#f0c679')+'"/>'+
  (p.hole?'<ellipse rx="'+p.hole/2+'" ry="'+(p.slot||p.hole)/2+'" fill="#122938"/>':'')+'</g>').join('')+'</svg>'
}
module.exports={preview,prepare,route,extract,describe,embed,rotate}
