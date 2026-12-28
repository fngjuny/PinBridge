const {exportProject,command}=require('../src/eda')
const fs=require('node:fs')
;(async()=>{
 const info=await command('doctor')
 console.log('editor',info.bridgeVersion,info.versionMatch)
 const names=process.argv.slice(2)
 for(const name of names.length?names:['controller','sensor','swapped','high']){
  if(!['controller','sensor','swapped','high'].includes(name))throw Error('未知示例')
  const stem='examples/'+name+'/'+name
  const r=await exportProject(stem+'.eprj3')
  console.log(name,r.passed,JSON.stringify(r.violations).slice(0,300),Object.values(r.net.components).map(c=>[c.props.Name,...Object.values(c.pinInfoMap).map(p=>p.net)]))
  fs.writeFileSync(stem+'.enet',JSON.stringify(r.net,null,2)+'\n')
 }
})().catch(e=>{console.error(e.message);process.exitCode=1})