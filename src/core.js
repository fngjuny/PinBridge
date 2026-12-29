'use strict'
const assert = require('node:assert/strict')
const roles=['GND','VCC','SDA','SCL']
const seq=[1,2,3,4]
function permutations(xs) {
  return xs.length ? xs.flatMap(x => permutations(xs.filter(y=>y!==x)).map(t=>[x,...t])) : [[]]
}
const candidates=permutations(seq)
function validMap(m) {
  return Array.isArray(m) && m.length===4 && seq.every(x=>m.includes(x))
}
const documented=x=>typeof x==='string'&&x.trim().length>0
function parse(net) {
  assert(net && net.components && typeof net.components==='object','需要嘉立创 JLCEDA 格式网表')
  const byRef=new Map(), nodes=new Map()
  for(const c of Object.values(net.components)){
    const ref=c.props?.Designator
    if(!ref)continue
    assert(typeof ref==='string'&&!byRef.has(ref),'位号重复或无效。暂不支持多单元或未标注的器件')
    byRef.set(ref,c)
    for(const [num,p] of Object.entries(c.pinInfoMap||{})){
      if(!p.net)continue
      assert(typeof p.net==='string','无效网络名')
      if(!nodes.has(p.net))nodes.set(p.net,[])
      nodes.get(p.net).push({ref,num,name:p.name||'',part:c.props.Name||c.props.DeviceName||''})
    }
  }
  return {byRef,nodes}
}
function trace(net,port) {
  const {byRef,nodes}=parse(net)
  const pins=byRef.get(port.ref)?.pinInfoMap
  assert(pins,'找不到连接器 '+port.ref)
  assert(Object.keys(pins).length===4 && seq.every(i=>pins[i]),port.ref+' 必须为编号 1–4 的四针接口')
  const links=seq.map(i=>{
    const n=pins[i].net
    const peers=(nodes.get(n)||[]).filter(p=>p.ref!==port.ref)
    const evidence=[]
    for(const p of peers){
      for(const source of port.sources??[]){
        if(source.ref!==p.ref||!documented(p.part)||source.part!==p.part||!documented(source.citation))continue
        const role=source.pins?.[p.num]
        if(roles.includes(role))evidence.push({...p,role,citation:source.citation})
      }
    }
    const labels=new Set(evidence.map(e=>e.role))
    const alias={GND:'GND',VSS:'GND',VCC:'VCC',VBUS:'VCC',VDD:'VCC','3V3':'VCC','5V':'VCC',SDA:'SDA',SCL:'SCL'}
    for(const name of [n,...peers.map(p=>p.name)]) {
      const key=String(name).toUpperCase().split(/[_/]/).at(-1)
      if(Object.hasOwn(alias,key))labels.add(alias[key])
    }
    return {pin:i,net:n||'',role:labels.size===1&&evidence.length?[...labels][0]:null,evidence,peers}
  })
  return {ref:port.ref,links}
}
function inspect(job,nets){
  return inspectEnds(job,[trace(nets[0],job.a),trace(nets[1],job.b)])
}
function inspectEnds(job,ends){
  const cable=job.cable??seq
  assert(validMap(cable),'线缆映射应为 1–4 且无重复')
  const [a,b]=ends
  const issues=[],missing=[]
  const volts=job.electrical||{}
  const positive=v=>Number.isFinite(v)&&v>0
  const range=r=>Array.isArray(r)&&r.length===2&&r.every(positive)&&r[0]<=r[1]
  const v=volts.voltage, r=volts.allowed
  const at=ends.map(x=>x.ref+'.'+(x.links.find(i=>i.role==='VCC')?.pin??'?')).join(' → ')
  if(!positive(v)||!documented(volts.sourceBasis))missing.push('请确认主控供电电压和依据')
  if(!range(r)||!documented(volts.sinkBasis))missing.push('请提供模块允许输入电压范围及其依据')
  if(positive(v)&&range(r)&&(v<r[0]||v>r[1]))issues.push(at+' 供电 '+v+' V 超出模块 '+r.join('–')+' V')
  if(!['source','sink'].includes(volts.aMode)||!['source','sink'].includes(volts.bMode))missing.push('请确认两端供电方向')
  else if(volts.aMode!=='source'||volts.bMode!=='sink')issues.push('本版限定主控供电、模块受电，当前方向冲突')
  if(!positive(volts.pullup)||!range(volts.aLogic)||!range(volts.bLogic)||!documented(volts.logicBasis))missing.push('请确认上拉电压和两端允许的总线电平范围')
  for(const [side,allowed] of [['主控',volts.aLogic],['模块',volts.bLogic]]){
    if(range(allowed)&&positive(volts.pullup)&&(volts.pullup<allowed[0]||volts.pullup>allowed[1]))issues.push('上拉 '+volts.pullup+' V 与'+side+'信号范围 '+allowed.join('–')+' V 冲突')
  }
  for(const end of ends){
    const unknown=end.links.filter(p=>!p.net||!p.role)
    if(unknown.length)missing.push('请核对 '+unknown.map(p=>end.ref+'.'+p.pin).join('、')+' 的器件脚号依据或冲突标注')
    // Missing network names are not evidence of a short between open pins.
    for(const key of ['net','role']){
      const groups=new Map()
      for(const pin of end.links){
        if(!pin[key])continue
        if(!groups.has(pin[key]))groups.set(pin[key],[])
        groups.get(pin[key]).push(end.ref+'.'+pin.pin)
      }
      for(const [name,pins] of groups){
        if(pins.length>1)issues.push(pins.join('、')+(key==='net'?' 共享网络 ':' 重复功能 ')+name)
      }
    }
    const label=end.links.find(p=>p.role==='VCC')?.net?.toUpperCase()
    const nominal=({'3V3':3.3,'5V':5,'3.3V':3.3})[label]
    if(typeof nominal==='number'&&positive(v)&&Math.abs(nominal-v)>0.05)issues.push(end.ref+' 电源标注与给定电压矛盾')
  }
  const paths=a.links.map((p,i)=>({from:p.pin,role:p.role,to:cable[i],actual:b.links[cable[i]-1].role}))
  const result={ends,paths,cable,issues,missing,electrical:volts}
  if(issues.length||missing.length)return result
  // Enumerate all bipartite matches; publish only a unique solution.
  const choices=candidates.filter(m=>m.every((j,i)=>a.links[i].role===b.links[j-1].role))
  if(choices.length!==1){missing.push('无法确定唯一映射');return result}
  const target=choices[0]
  result.target=target
  result.mismatches=paths.filter(p=>p.role!==p.actual).map(p=>p.from)
  return result
}
function options(f,limits){
  if(f.issues.length)return ['BLOCK']
  if(f.missing.length)return ['ASK']
  if(!f.mismatches.length)return ['DIRECT']
  const available=[]
  if(limits.rewire===true)available.push('REWIRE')
  if(limits.adapter===true)available.push('ADAPTER')
  return available.length?available:['STOP']
}
function decide(f,limits,action=options(f,limits)[0]){
  assert(options(f,limits).includes(action),'模型动作与电气检查或用户限制不一致，拒绝执行')
  const result={...f,action,limits}
  if(['STOP','ASK','BLOCK'].includes(action)){
    delete result.target
    return result
  }
  const [a,b]=f.ends
  const downstream=seq.map(i=>f.target[f.cable.indexOf(i)])
  if(action==='ADAPTER')result.adapter=downstream
  result.route=f.target.map((j,i)=>({
    role:a.links[i].role,from:a.ref+'.'+(i+1),to:b.ref+'.'+j,
    via:action==='ADAPTER'?['J1.'+f.cable[i],'J2.'+j]:[]
  }))
  return result
}
module.exports={seq,roles,validMap,parse,inspect,inspectEnds,options,decide,candidates}
