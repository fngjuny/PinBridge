'use strict'
const fs=require('node:fs'),path=require('node:path')
const {baseline,diagnose,repair}=require('../src/repair')
const {projectZip}=require('../src/archive')
;(async()=>{
 const [folder,...args]=process.argv.slice(2)
 if(!folder||!args.length)throw Error('node tools/repair.js 原始工程解压目录 改动后的.esch2 [改动后的.epcb2] [--live]')
 const base=baseline(path.resolve(folder)),edits={}
 for(const f of args.filter(x=>x!=='--live')){
  const k={'.epcb2':'pcb','.esch2':'page'}[path.extname(f).toLowerCase()]
  if(!k||edits[k]||fs.statSync(f).size>8*1024*1024)throw Error('只允许各一份转接图页及 PCB')
  edits[k]=fs.readFileSync(f,'utf8')
 }
 if(!args.includes('--live')){
  console.log(JSON.stringify({previewOnly:true,changes:diagnose(base,edits).changes},null,2))
  return
 }
 const {candidate,log}=await repair(base,edits)
 const file=path.resolve(candidate,'../repaired.zip')
 fs.writeFileSync(file,projectZip(candidate),{flag:'wx'})
 console.log(JSON.stringify({file,log},null,2))
})().catch(e=>{console.error(e.message);process.exitCode=1})
