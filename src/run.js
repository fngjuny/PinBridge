'use strict'
const fs=require('node:fs'),path=require('node:path')
const crypto=require('node:crypto')
const eda=require('./eda'),core=require('./core'),agent=require('./model'),adapter=require('./adapter')
const {sample,root}=require('./sample')
const json=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''))
const save=(name,obj)=>fs.writeFileSync(name,JSON.stringify(obj,null,2)+'\n')
const label={DIRECT:'直连',REWIRE:'调整线序',ADAPTER:'新增转接板',BLOCK:'电气冲突',ASK:'待确认',STOP:'无可用方案'}
function identify(file){
 return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
}
async function analyze({id='C',job,base=root,engine='codex',native=false,output='runs',negative=false,progress=()=>{},loadNet}={}){
 job=job||sample(id)
 if(!job.limits || typeof job.prompt!=='string'||!job.prompt.trim())throw Error('需要有效的需求和硬约束')
 if(!core.validMap(job.cable??core.seq))throw Error('请填写 1–4 四个针号，每个针号只用一次')
 if(!['codex','api','rules'].includes(engine))throw Error('请选择有效的决策方式')
 const files=[job.a,job.b].map((e,i)=>{
   const side=i?'模块':'主控'
   if(typeof e?.project!=='string'||!e.project.endsWith('.eprj3'))throw Error(side+'需指定 .eprj3 文件夹工程')
   if(typeof e.ref!=='string'||!e.ref.trim())throw Error('请填写'+side+'连接器位号')
   if(e.sources!=null&&!Array.isArray(e.sources))throw Error(side+'的 sources 需要使用数组')
   return path.resolve(base,e.project)
 })
 const mode=native?'eda':'snapshot'
 const trace=[]
 const log=(msg)=>{trace.push(msg);progress(msg)}
 const src=files.map(f=>native?f:f.replace(/\.eprj3$/,'.enet'))
 if(src.some(f=>!f.endsWith(native?'.eprj3':'.enet')))throw Error('输入类型不匹配')
 for(const file of src){
   if(!fs.existsSync(file))throw Error(native?'找不到工程 '+path.basename(file)+'，请检查配置中的相对路径':
     '缺少网表 '+path.basename(file)+'，请开启实时读取，或将同名 .enet 放到工程旁')
 }
 const hashes=src.map(identify)
 log(native?'打开两份 EDA 工程副本并导出网表':'载入两份 JLCEDA 网表快照')
 const exports=await Promise.all(src.map(f=>loadNet?loadNet(f):native?eda.exportProject(f):{net:json(f)}))
 const facts=core.inspect(job,exports.map(x=>x.net))
 exports.forEach((x,i)=>{if(x.passed===false)facts.missing.push(facts.ends[i].ref+' 所在原理图 DRC 未通过，请检查源工程')})
 log('沿连接器追踪器件脚号，检查供电方向、输入范围和上拉电平')
 log(engine==='rules'?'按硬约束执行本地规则':'请求模型解析意图并选择动作')
 const model=await agent.plan(facts,job,engine)
 const d=core.decide(facts,model.limits,model.action)
 log('决策通过约束检查 · '+label[d.action])
 const uid=Date.now()+'-'+crypto.randomBytes(4).toString('hex')
 const dir=path.resolve(output,uid)
 for(const file of files){
  const rel=path.relative(path.dirname(file),dir)
  if(!rel.startsWith('..'+path.sep)&&!path.isAbsolute(rel))throw Error('输出必须在输入工程之外')
 }
 fs.mkdirSync(dir,{recursive:true})
 const r={id:uid,title:job.title,prompt:job.prompt,mode,engine,hashes,trace,model,decision:d}
 if(native)r.sourceChecks=exports.map(x=>({passed:x.passed,violations:x.violations}))
 if(d.action==='ADAPTER'){
  log('在新目录生成可编辑的四针转接原理图')
  const folder=path.join(dir,'adapter'),file=adapter.generate(d,folder)
  r.project='adapter/PinBridge.eprj3'
  const check=async(f,tag)=>{
   const local=adapter.verify(d,adapter.offline(path.dirname(f)))
   if(!native)return {...local,source:'template'}
   const result=await eda.exportProject(f,tag==='adapter')
   save(path.join(dir,tag+'.enet'),result.net)
   if(result.png){fs.writeFileSync(path.join(dir,'preview.png'),Buffer.from(result.png,'base64'));r.preview=true}
   const measured=adapter.verify(d,result.net)
   return {...measured,ok:measured.ok&&result.passed&&local.ok,source:'eda',drc:result.passed,violations:result.violations,template:local.ok}
  }
  log(native?'回读 EDA 实际网表并执行严格 DRC':'本地复核模板端点与网络标注（未调用 EDA）')
  r.check=await check(file,'adapter')
  if(!r.check.ok){save(path.join(dir,'failed.json'),r);throw Error('转接原理图复核失败 '+r.check.issues.join(' / '))}
  if(negative){
   log('在副本断开 J2.4，再次回读并检查是否拦截')
   const broken=adapter.brokenCopy(folder,path.join(dir,'broken'))
   r.negative=await check(broken,'broken')
   if(r.negative.ok||!r.negative.issues.some(i=>i.includes('J2.4')))throw Error('未正确定位故障')
  }
 }
 if(src.some((f,i)=>hashes[i]!==identify(f)))throw Error('分析中输入文件已更改，请重新执行')
 log('完成 · '+(r.check?'四条路径已核验':label[d.action]))
 save(path.join(dir,'result.json'),r)
 return r
}
module.exports={analyze,label}
