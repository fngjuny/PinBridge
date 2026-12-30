'use strict'
const fs=require('node:fs')
const {validate}=require('../src/multipin')
function checkFit(plan,ends){
 validate(plan)
 const issues=[]
 for(const [index,side] of ['left','right'].entries()){
  const spec=ends?.[side],ref=plan[side],port='J'+(index+1)
  if(!['male','female'].includes(spec?.header)||!['male','female'].includes(spec?.mate))
   throw Error(port+' 请填写排针与对接件类型 male / female')
  if(spec.header===spec.mate)issues.push(port+' 两侧插接类型相同')
  if(spec.pitchMm!==2.54||spec.rows!==1)issues.push(port+' 模板仅支持 2.54 mm 单排')
  const sequence=spec.order
  if(!Array.isArray(sequence)||sequence.length!==plan.size||new Set(sequence).size!==plan.size||
     !sequence.every(pin=>typeof pin==='string'&&pin.trim()))throw Error(port+' 请从 1 脚起逐个填写不重复的原接口脚号字符串')
  const expected=[...plan.paths].sort((a,b)=>index?a.output-b.output:a.input-b.input).map(p=>index?p.to:p.from)
  if(!expected.every((pin,i)=>sequence[i]===pin)){
   const reverse=expected.every((pin,i)=>sequence[sequence.length-1-i]===pin)
   const i=expected.findIndex((pin,j)=>sequence[j]!==pin)
   issues.push(port+(reverse?' 疑似反插':' 线序不符')+'，'+port+'.'+(i+1)+' 应接 '+ref+'.'+expected[i]+'，填写为 '+ref+'.'+sequence[i])
  }
 }
 return {ok:!issues.length,issues,scope:'仅比对填写的排针类型、间距、排数与线序。未验证实际封装、供电或通信。'}
}
module.exports={checkFit}
if(require.main===module){
 try{
  const read=p=>JSON.parse(fs.readFileSync(p,'utf8'))
  if(process.argv.length!==4)throw Error('用法 node tools/check-fit.js routes.json fit.json')
  const result=checkFit(read(process.argv[2]),read(process.argv[3]))
  console.log(JSON.stringify(result,null,2))
  if(!result.ok)process.exitCode=1
 }catch(e){console.error(e.message);process.exitCode=1}
}
