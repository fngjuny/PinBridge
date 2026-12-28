'use strict'
const {seq,validMap,parse}=require('./core')
const {root}=require('./sample')
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const page=path.join('sch','Schematic1','P1.esch2')
const template=path.join(root,'bridge')
const marker='PinBridge.eprj3'
function rows(str){
 return str.trimEnd().split(/\r?\n/).map(l=>{
  const i=l.indexOf('||')
  if(i<0||!l.endsWith('|'))throw Error('原理图记录破损')
  const body=l.slice(i+2,-1)
  return [JSON.parse(l.slice(0,i)),body?JSON.parse(body):null]
 })
}
function stringify(records){
 return records.map(([h,v])=>JSON.stringify(h)+'||'+(v?JSON.stringify(v):'')+'|').join('\n')+'\n'
}
function sites(records){
 const wires=new Map(),labels=new Map()
 for(const [h,v] of records){
  if(h.type==='LINE'&&v.lineGroup)wires.set(v.lineGroup,v)
  if(h.type==='ATTR'&&v?.key==='NET')labels.set(v.parentId,v)
 }
 if(wires.size!==8||labels.size!==8)throw Error('模板结构已更改，请调用原生 EDA 复查')
 return [...wires].map(([id,line])=>{
  const left=line.startX===510
  const pin=1+(745-line.startY)/100
  if(!seq.includes(pin)||line.startY!==line.endY||!labels.has(id))throw Error('异常引线 '+id)
  return {pin,left,line,label:labels.get(id)}
 })
}
function generate(d,folder){
 if(d.action!=='ADAPTER'||!validMap(d.adapter))throw Error('没有已批准的转接方案')
 const records=rows(fs.readFileSync(path.join(template,page),'utf8'))
 const nets=d.cable.map((_,i)=>'PB_'+d.ends[0].links[d.cable.indexOf(i+1)].role)
 for(const {pin,left,label} of sites(records)){
  label.value=nets[left?pin-1:d.adapter.indexOf(pin)]
 }
 const index=fs.readFileSync(path.join(template,marker),'utf8')
 const profile=JSON.parse(index).profile
 const ids=[...Object.keys(profile.boards),...Object.keys(profile.schematics),...Object.keys(profile.sheets)]
 let m=index,s=stringify(records)
 for(const old of ids){
  const id=crypto.randomBytes(8).toString('hex')
  m=m.replaceAll(old,id);s=s.replaceAll(old,id)
 }
 fs.mkdirSync(folder,{recursive:false})
 fs.cpSync(path.join(template,'sch'),path.join(folder,'sch'),{recursive:true})
 fs.writeFileSync(path.join(folder,page),s)
 fs.writeFileSync(path.join(folder,marker),m,{flag:'wx'})
 return path.join(folder,marker)
}
// Narrow offline audit for our fixed template only. Never used as an EDA export.
function offline(folder){
 const parts={J1:{props:{Designator:'J1'},pinInfoMap:{}},J2:{props:{Designator:'J2'},pinInfoMap:{}}}
 for(const {pin,left,line,label} of sites(rows(fs.readFileSync(path.join(folder,page),'utf8')))){
  const attached=left?line.startX===510&&line.endX===745:line.startX===900&&line.endX===1130
  parts[left?'J1':'J2'].pinInfoMap[pin]={net:attached?label.value:''}
 }
 return {components:parts}
}
function verify(d,net){
 if(d.action!=='ADAPTER'||!validMap(d.target)||!validMap(d.cable))throw Error('缺少有效的验收基准')
 const {byRef,nodes}=parse(net)
 const issues=[],paths=[]
 if(byRef.size!==2||nodes.size!==4)issues.push('预期两个连接器和四条独立网络')
 for(const i of seq){
  const j=d.cable[i-1],k=d.target[i-1],role=d.ends[0].links[i-1].role
  const n=byRef.get('J1')?.pinInfoMap?.[j]?.net,m=byRef.get('J2')?.pinInfoMap?.[k]?.net
  const ok=!!n&&m===n&&nodes.get(n)?.length===2&&role===d.ends[1].links[k-1].role
  paths.push({role,source:i,input:j,output:k,sink:k,net:n,ok})
  if(!ok)issues.push(role+' J1.'+j+' → J2.'+k+' 断开、错接或并网 ('+(n||'空')+' / '+(m||'空')+')')
 }
 return {ok:issues.length===0,issues,paths}
}
// Deliberately detach the module-side wire for a negative test. Only new copies.
function brokenCopy(original,dest,pin=4){
 if(!seq.includes(pin)||fs.existsSync(dest))throw Error('需指定新目录和有效针号')
 const records=rows(fs.readFileSync(path.join(original,page),'utf8'))
 const hit=sites(records).find(s=>!s.left&&s.pin===pin)
 hit.line.endX-=60
 fs.cpSync(original,dest,{recursive:true,errorOnExist:true,force:false})
 fs.writeFileSync(path.join(dest,page),stringify(records))
 return path.join(dest,marker)
}
module.exports={generate,offline,verify,brokenCopy,page}
