'use strict'
const fs=require('node:fs'),path=require('node:path')
const {sample,samples}=require('../src/sample')
const {projectZip}=require('../src/archive')
const root=path.resolve(__dirname,'..')
const read=f=>fs.readFileSync(path.resolve(root,f),'utf8').replace(/\r\n/g,'\n')
const b64=f=>fs.readFileSync(path.resolve(root,f)).toString('base64')
function build(){
 const jobs=Object.fromEntries(Object.keys(samples).map(k=>[k,sample(k)]))
 const nets={}
 for(const j of Object.values(jobs))for(const p of [j.a,j.b]){
  nets[p.project]=JSON.parse(read('examples/'+p.project.replace('.eprj3','.enet')))
 }
 const t='examples/bridge/',page='sch/Schematic1/'
 const template={marker:read(t+'PinBridge.eprj3'),page:read(t+page+'P1.esch2'),
  others:['Schematic1.ecfg','Schematic1.evar'].map(f=>['adapter/'+page+f,b64(t+page+f)])}
 const evidence='evidence/C/'
 const archive={'preview.png':b64(evidence+'preview.png'),'adapter.enet':b64(evidence+'adapter.enet'),
   'project.zip':projectZip(path.join(root,evidence)).toString('base64')}
 const data={jobs,nets,template,saved:JSON.parse(read(evidence+'result.json')),archive}
 const demo=['mainboard','expansion'].map(k=>({name:k+'.enet',net:JSON.parse(read('examples/'+k+'/'+k+'.enet'))}))
 const savedScan=JSON.parse(read('evidence/scan.json'))
 const headers=JSON.parse(read('examples/headers.json'))
 const pack=JSON.stringify({...data,demo,savedScan,headers}).replaceAll('<','\\u003c')
 const moduleCode=f=>'(()=>{const module={exports:{}};\n'+read(f)+'\nreturn module.exports})()'
 const script=[
  "(()=>{ 'use strict'",
  "const require=name=>{if(name==='node:assert/strict')return (ok,msg)=>{if(!ok)throw Error(msg)};if(name==='./core')return core;if(name==='./schematic')return schematic;if(name==='./meter')return meter;if(name==='./footprints')return footprints;if(name==='./pcb')return pcb;if(name==='./discovery')return discovery;throw Error(name)}",
  'const core='+moduleCode('src/core.js'),
  'const schematic='+moduleCode('src/schematic.js'),
  'const discovery='+moduleCode('src/discovery.js'),
  'const footprints='+moduleCode('src/footprints.js'),
  'const pcb='+moduleCode('src/pcb.js'),
  'const meter='+moduleCode('src/meter.js'),
  'const multi='+moduleCode('src/multipin.js'),
  read('web/standalone.js'),
  'globalThis.PinBridgeWeb=createWorkbench(core,schematic,discovery,multi,'+pack+')',
  '})()',
  read('web/app.js'),read('web/scan.js')
 ].join(';\n')
 return read('web/index.html')
  .replace('<meta name="pb" content="__TOKEN__">',`<meta name="pb" content=""><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src blob: data:; connect-src 'none'; base-uri 'none'; form-action 'none'">`)
  .replace('<link rel="stylesheet" href="/styles.css">',()=>'<style>'+read('web/styles.css')+'\n'+read('web/standalone.css')+'</style>')
  .replace('<script src="/app.js"></script><script src="/scan.js"></script>',()=>'<script>'+script+'</script>')
  .replace('</body>',()=>'<details class="wrap license"><summary>开源许可与第三方声明</summary><a href="https://github.com/fngjuny/PinBridge/blob/main/docs/signing.md">Code signing policy</a><pre>'+[read('LICENSE'),read('examples/NOTICE.txt')].join('\n').replaceAll('&','&amp;').replaceAll('<','&lt;')+'</pre></details></body>')
}
if(require.main===module){
 const out=path.resolve(process.argv[2]||'dist/index.html')
 fs.mkdirSync(path.dirname(out),{recursive:true})
 fs.writeFileSync(out,build())
 console.log(out)
}
module.exports={build}
