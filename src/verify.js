// Re-audit an edited adapter against the original decision, never against its own labels.
const fs=require('node:fs')
const {verify}=require('./adapter')
const {exportProject}=require('./eda')
;(async()=>{
 const [result,file]=process.argv.slice(2)
 if(!result||!file)throw Error('node src/verify.js result.json adapter/PinBridge.eprj3')
 const raw=JSON.parse(fs.readFileSync(result,'utf8'))
 const plan=raw.plan||raw
 const live=file.endsWith('.eprj3')
 const data=live?await exportProject(file):{net:JSON.parse(fs.readFileSync(file,'utf8'))}
 const report=plan.type==='pinbridge-passive-v1'?require('./multipin').verify(plan,data.net):verify(raw.decision,data.net)
 console.log(JSON.stringify({...report,drc:live?data.passed:'未执行',violations:data.violations},null,2))
 if(!report.ok||data.passed===false)process.exitCode=2
})().catch(e=>{console.error(e.message);process.exitCode=1})