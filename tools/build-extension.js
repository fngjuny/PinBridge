'use strict'
const fs=require('node:fs'),path=require('node:path')
const {zipStore}=require('../web/standalone')
const root=path.resolve(__dirname,'..')
const read=file=>fs.readFileSync(path.join(root,file),'utf8').replaceAll('\r\n','\n')
const manifest=require('../extension/extension.json')
function panel(){
 const modules=['core','schematic','discovery','footprints','pcb','meter','multipin'].map(name=>
  'const '+(name==='multipin'?'multi':name)+'=(()=>{const module={exports:{}};\n'+read('src/'+name+'.js')+'\nreturn module.exports})()')
 const data={jobs:{},headers:require('../examples/headers.json'),demo:['mainboard','expansion'].map(k=>({
  name:k+'.enet',net:JSON.parse(read('examples/'+k+'/'+k+'.enet'))}))}
 const script=['(()=>{ "use strict"',
  "const require=k=>{if(k==='node:assert/strict')return (ok,msg)=>{if(!ok)throw Error(msg)};if(k==='./core')return core;if(k==='./schematic')return schematic;if(k==='./meter')return meter;if(k==='./footprints')return footprints;if(k==='./pcb')return pcb;if(k==='./discovery')return discovery;throw Error(k)}",
  ...modules,read('web/standalone.js'),read('extension/read.js'),
  'const data='+JSON.stringify(data).replaceAll('<','\\u003c'),
  'const offline=createWorkbench(core,schematic,discovery,multi,data)',
  read('extension/panel.js'),read('extension/models.js'), '})()'].join(';\n')
 if(/<\/script/i.test(script))throw Error('Unexpected script terminator')
 return read('extension/panel.html').replace('/* BUNDLE */',()=>script)
}
function entry(){
 const shared=read('extension/read.js')+'\nconst discovery=(()=>{const module={exports:{}};\n'+read('src/discovery.js')+'\nreturn module.exports})()'
 return read('extension/index.js').replace('/* LOCAL_TOOLS */',()=>shared)
}
async function pack(){
 const files={'extension.json':read('extension/extension.json'),'dist/index.js':entry(),
  'iframe/index.html':panel(),'LICENSE':read('LICENSE'),'NOTICE.txt':read('examples/NOTICE.txt')}
 const zip=zipStore(Object.fromEntries(Object.entries(files).map(([k,v])=>[k,Buffer.from(v)])))
 return Buffer.from(await zip.arrayBuffer())
}
if(require.main===module)pack().then(bytes=>{
 const dest=path.resolve(root,'dist','PinBridge-'+manifest.version+'.eext')
 fs.mkdirSync(path.dirname(dest),{recursive:true})
 fs.writeFileSync(dest,bytes)
 console.log(dest,bytes.length)
})
module.exports={pack,panel,entry}
