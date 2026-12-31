'use strict'
// Only classify the pins in the original netlist. Model proposals cannot add pads.
const aliases={
 GND:'GND',VSS:'GND',GROUND:'GND',VCC:'POWER',VDD:'POWER',VBUS:'POWER',VIN:'POWER',VOUT:'POWER',
 TXD:'TX',RXD:'RX',RST:'RESET',NRST:'RESET',IRQ:'INT',SCLK:'SCK',CLK:'CLK',NSS:'CS',SS:'CS',
 CANH:'CANH',CANL:'CANL',DPLUS:'USB_DP',DMINUS:'USB_DM',DP:'USB_DP',DM:'USB_DM'
}
const signals=['SDA','SCL','TX','RX','MOSI','MISO','CS','SCK','INT','RESET','SWDIO','SWCLK','CANH','CANL','USB_DP','USB_DM','CLK','EN','PWM','GND','POWER','AGND','DGND']
function classify(label){
 let s=String(label||'').trim().toUpperCase().replace(/^\+/,'').replace(/[\s.-]+(?=[A-Z])/g,'_')
 if(/^(NC|N\/C|NO_CONNECT|DNC)$/.test(s))return 'NC'
 if(/^(?:USB_?)?D\+$/.test(s))return 'USB_DP'
 if(/^(?:USB_?)?D-$/.test(s))return 'USB_DM'
 if(/^(?:VCC_|VDD_)?\d{1,2}(?:V\d{1,2}|(?:\.\d+)?V)$/.test(s))return 'POWER'
 if(/^(CAN_?[HL])$/.test(s))return s.replace('_','')
 const gpio=/^(?:GPIO|IO)_?(\d{1,3})$/.exec(s)
 if(gpio)return 'GPIO'+gpio[1]
 if(/^(?:D|DATA|ADDR|ADC|PWM|CH)_?[0-9]{1,3}$/.test(s))return s
 if(signals.includes(s))return s
 s=s.split('_').pop().replace(/^(UART|USART|SPI|I2C)\d*/,'').replace(/^(TXD?|RXD?|SCL|SDA|CS|MISO|MOSI|SCK)\d+$/,'$1')
 if(Object.hasOwn(aliases,s))return aliases[s]
 return signals.includes(s)?s:null
}
function voltage(name){
 const s=String(name||'').toUpperCase().replace(/^\+/,'').replace(/^(VCC|VDD)_/,'')
 if(/^\d{1,2}V\d{1,2}$/.test(s))return Number(s.replace('V','.'))
 if(/^\d{1,2}(\.\d+)?V$/.test(s))return Number(s.slice(0,-1))
 return null
}
function connectorKind(s){
 if(/磁吸|MAGNETIC|POGO/i.test(s))return '磁吸'
 if(/FPC|FFC|柔性扁平/i.test(s))return 'FPC / FFC'
 if(/排母|HDR[-_]F|SOCKET|FEMALE|[-_]F(?:$|[-_\s])/i.test(s))return '排母'
 if(/排针|HDR|HEADER|PINHEAD/i.test(s))return '排针'
 return '其他接口'
}
function inventory(net){
 if(!net?.components||typeof net.components!=='object')throw Error('需要嘉立创 EDA 导出的 JLCEDA 格式 .enet 网表')
 const refs=new Set(),all=[]
 for(const [key,c] of Object.entries(net.components)){
  const prop=c?.props||{},ref=String(prop.Designator||'').trim()||'未标注_'+key
  if(refs.has(ref))throw Error('重复位号 '+ref+'，请先标注，或拆分多单元器件')
  refs.add(ref)
  const label=String(prop.Name||prop.DeviceName||prop.Value||'')
  const kind=[label,prop.DeviceName,prop.FootprintName,prop.Description,prop['Manufacturer Part']].filter(Boolean).join(' ')
  const pins=Object.entries(c.pinInfoMap||{}).map(([num,p])=>({num,name:String(p?.name||''),net:String(p?.net||'').trim()}))
  const byRef=/^(?:J|P|CN|CONN?|JP|X|XS|XP|USB|HD|H|FPC|SOCKET|HEADER|TB|RJ|DB|JST|DIP|端子)[_-]?\d+[A-Z]*$/i.test(ref)
  const byType=/(?:^|[^A-Z])(?:HDR|HEADER|CONN(?:ECTORS?)?|PINHEAD|SOCKET|FPC|FFC|JST|RJ45|TERMINAL|USB[-_ ]?(?:TYPE[-_ ]?)?[ABC]|PH2|XH2|DC[-_]?JACK)(?![A-Z])|排针|排母|磁吸|MAGNETIC|POGO|接插件|连接器|端子|插座/i.test(kind)
  const ambiguous=/^(?:X|H|DIP|JP)\d/i.test(ref)&&!byType
  const excluded=/晶振|CRYSTAL|XTAL|MOUNTING.HOLE|测试点|TEST.POINT/i.test(kind)
  const reason=!excluded&&(byRef||byType)?byType?'名称或封装':'位号':''
  all.push({ref,label,kind:connectorKind(kind),footprintId:String(prop.Footprint||''),footprint:String(prop.FootprintName||''),pins,reason,ambiguous,excluded})
 }
 if(!all.length)throw Error('网表中没有器件')
 return all
}
function project(all,advice={connectors:[],pins:[]}){
 const picked=new Map(),tips=new Map(),warnings=[]
 const byRef=new Map(all.map(c=>[c.ref,c]))
 for(const item of advice.connectors){
  const c=byRef.get(item.ref)
  if(!c||c.excluded){warnings.push('忽略模型未核实的连接器 '+item.ref);continue}
  picked.set(item.ref,item.reason)
 }
 for(const item of advice.pins){
  const key=JSON.stringify([item.ref,item.pin])
  if(!signals.includes(item.role)||!byRef.get(item.ref)?.pins.some(p=>p.num===item.pin)){
   warnings.push('忽略无法核实的模型针脚 '+item.ref+'.'+item.pin);continue
  }
  const old=tips.get(key)
  tips.set(key,old&&old.role!==item.role?{role:null,reason:'AI 给出矛盾角色'}:item)
 }
 const headers=all.filter(c=>c.reason||picked.has(c.ref))
 const ports=new Set(headers.map(c=>c.ref))
 const nets=new Map()
 for(const c of all)for(const p of c.pins){
  if(!p.net||ports.has(c.ref))continue
  if(!nets.has(p.net))nets.set(p.net,[])
  nets.get(p.net).push({ref:c.ref,num:p.num,name:p.name,part:c.label})
 }
 const connectors=headers.map(c=>{
  const local=new Map()
  for(const pin of c.pins)if(pin.net)local.set(pin.net,(local.get(pin.net)||0)+1)
  const pins=c.pins.map(p=>{
   const peers=nets.get(p.net)||[]
   const labels=[p.net,p.name,...peers.map(x=>x.name)]
   const explicit=[...new Set(labels.map(classify).filter(Boolean))]
   const ai=tips.get(JSON.stringify([c.ref,p.num]))
   const volts=[...new Set(labels.map(voltage).filter(v=>v!==null))]
   const conflict=local.get(p.net)>1&&explicit.some(role=>!['GND','POWER','AGND','DGND','NC'].includes(role))||explicit.length>1||volts.length>1||!!(ai&&(!ai.role||explicit.length&&ai.role!==explicit[0]))
   const role=conflict?null:p.net?explicit[0]||ai?.role||null:classify(p.name)==='NC'?'NC':null
   const source=conflict?'标注冲突':!p.net?'悬空':explicit.length?'网表':ai?'AI 推断':'待确认'
   return {...p,role,source,voltage:volts[0]??null,peers:peers.slice(0,6),peerCount:peers.length,
    hint:ai?.reason||'',evidence:explicit}
  })
  return {ref:c.ref,label:c.label,kind:c.kind,footprintId:c.footprintId,footprint:c.footprint,reason:c.reason||'AI 识别',ai:picked.get(c.ref)||'',
   uncertain:!c.reason||c.ambiguous||!pins.length||c.ref.startsWith('未标注_'),pins}
 })
 return {components:all.length,connectors,warnings}
}
const partner=r=>r==='TX'?'RX':r==='RX'?'TX':r
function compare(a,b){
 const rows=[],issues=[],blocked=[]
 const group=c=>{
  const m=new Map()
  for(const p of c.pins)if(p.role&&p.role!=='NC'){
   if(!m.has(p.role))m.set(p.role,[])
   m.get(p.role).push(p)
  }
  return m
 }
 const from=group(a),to=group(b),used=new Set()
 for(const pin of a.pins){
  const role=pin.role,expected=partner(role),options=to.get(expected)||[]
  let target=null,why=''
  if(!role||role==='NC')why=role==='NC'?'不连接':pin.source
  else if(!options.length)why='缺少 '+expected
  else if(options.length>1||from.get(role).length>1)why='重复功能，需确认'
  else{
   const dest=options[0]
   if(role==='POWER'&&pin.voltage!==null&&dest.voltage!==null&&pin.voltage!==dest.voltage){
    why='标称电压不同'
    blocked.push(a.ref+'.'+pin.num+' '+pin.voltage+' V 与 '+b.ref+'.'+dest.num+' '+dest.voltage+' V 标注不同')
   }else{
    target=dest.num
    used.add(dest.num)
    why=pin.source==='AI 推断'||dest.source==='AI 推断'?'AI 推断，需确认':role!==expected?'收发交叉':'功能对应'
   }
  }
  rows.push({from:pin.num,role,to:target,expected,why,options:options.map(o=>o.num)})
 }
 const unmatched=b.pins.filter(p=>!used.has(p.num)&&p.role!=='NC').map(p=>p.num)
 const matched=used.size
 const count=Math.max(a.pins.filter(p=>p.role!=='NC').length,b.pins.filter(p=>p.role!=='NC').length)
 const signal=rows.filter(r=>r.to&&!['POWER','GND','AGND','DGND'].includes(r.role)).length
 if(a.uncertain||b.uncertain)issues.push('连接器类别待核实')
 if([...a.pins,...b.pins].some(p=>p.role==='POWER'&&p.voltage===null))issues.push('供电电压标注不完整')
 if([...a.pins,...b.pins].some(p=>p.source==='标注冲突'))issues.push('存在标注冲突或共用信号，需复核')
 if(!signal)issues.push('缺少可区分接口的信号')
 if(rows.some(r=>r.why.includes('重复')))issues.push('存在重复功能，未指定唯一针号')
 if(rows.some(r=>r.why.includes('AI')))issues.push('含 AI 推断的功能')
 if(a.pins.length!==b.pins.length)issues.push('针数不同')
 if(matched<count)issues.push('存在未匹配或未核实的引脚')
 const status=blocked.length?'BLOCK':!signal?'REVIEW':issues.length?'PARTIAL':'CANDIDATE'
 return {left:a.ref,right:b.ref,matched,count,signal,status,issues:[...blocked,...issues],rows,unmatched,
  score:blocked.length?-1:signal?Math.round(100*matched/count):0}
}
// A missing detail list never turns a failed strict DRC into a pass.
function assess(boards,a,b){
 const details=[]
 let blocked=false
 for(const [i,board] of boards.entries()){
  const ports=boards.length===1?[a,b]:[i?b:a]
  const refs=new Set(ports.flatMap(c=>[c.ref,...c.pins.flatMap(p=>(p.peers||[]).map(x=>x.ref))]))
  const rows=board.violations
  if(board.drc===false&&(!Array.isArray(rows)||!rows.length))blocked=true
  if(!Array.isArray(rows))continue
  for(const v of rows){
   const warning=v?.type==='warn'
   const targets=Array.isArray(v?.primitives)?v.primitives.map(x=>String(x?.designator||x?.name||'').split(/[.(]/)[0]).filter(Boolean):[]
   const hits=[...new Set(targets.filter(x=>refs.has(x)))]
   const rule=v?.rule||'UNKNOWN'
   const scope=hits.length?'目标或同网器件 '+hits.join('、'):'未定位到目标'
   const stop=!warning||rule!=='ATTRMATCHCODE'
   if(stop)blocked=true
   details.push({rule,scope,warning,stop})
  }
 }
 return {blocked,details,review:details.length>0}
}
function match(boards){
 const one=boards.length===1
 const a=boards[0].connectors,b=one?a:boards[1].connectors
 const pairs=[]
 const size=a.reduce((s,x)=>s+x.pins.length,0)*b.length+b.reduce((s,x)=>s+x.pins.length,0)*a.length
 if(size>500000)throw Error('端点比较数量过大，请按原理图拆分输入')
 if((one?a.length*(a.length-1)/2:a.length*b.length)>10000)throw Error('候选组合超过 10000，请按原理图拆分输入')
 for(let i=0;i<a.length;i++)for(let j=one?i+1:0;j<b.length;j++){
  const pair=compare(a[i],b[j])
  pairs.push(pair)
 }
 pairs.sort((a,b)=>b.score-a.score||b.signal-a.signal)
 const choices=new Map()
 for(const p of pairs){
  if(p.score<=0)continue
  for(const key of ['A:'+p.left,(one?'A:':'B:')+p.right]){
   if(!choices.has(key))choices.set(key,{score:p.score,pairs:[]})
   if(choices.get(key).score===p.score)choices.get(key).pairs.push(p)
  }
 }
 for(const group of choices.values())if(group.pairs.length>1)for(const p of group.pairs){
  if(!p.issues.includes('存在同分连接器，需选择'))p.issues.push('存在同分连接器，需选择')
  p.status='REVIEW'
 }
 for(const pair of pairs){
  const left=a.find(c=>c.ref===pair.left),right=b.find(c=>c.ref===pair.right)
  pair.risk=assess(boards,left,right)
  if(pair.risk.blocked){
   pair.issues.push('源图 DRC 未通过')
   if(pair.status!=='BLOCK')pair.status='REVIEW'
  }
 }
 return pairs
}
module.exports={inventory,project,compare,match,signals,assess,connectorKind}
