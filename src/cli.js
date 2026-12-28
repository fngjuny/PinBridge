#!/usr/bin/env node
const fs=require('node:fs'),path=require('node:path')
const {analyze,label}=require('./run')
const {sample}=require('./sample')
const args=process.argv.slice(2)
const arg=(name,def)=>args.includes(name)?args[args.indexOf(name)+1]:def
async function main(){
 const id=arg('--case','C'),file=arg('--job')
 if(args.includes('--help'))return console.log('node src/cli.js [--case A|B|C|D|E | --job path.json] [--engine codex|api|rules] [--live] [--negative] [--out runs]')
 const job=file?JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'')):sample(id)
 if(arg('--prompt'))job.prompt=arg('--prompt')
 const output=arg('--out','runs')
 const r=await analyze({id,job,base:file?path.dirname(path.resolve(file)):undefined,engine:arg('--engine','codex'),native:args.includes('--live'),negative:args.includes('--negative'),output,progress:console.log})
 const d=r.decision
 console.log(label[d.action],r.model.provider,r.model.model||'')
 for(const s of [...d.issues,...d.missing])console.log(s)
 for(const row of d.route||[])console.log(row.role,[row.from,...row.via,row.to].join(' → '))
 if(r.check)console.log('复核来源',r.check.source,'通过',r.check.ok)
 if(r.negative)console.log('预期拦截',r.negative.issues)
 console.log(path.resolve(output,r.id,'result.json'))
}
main().catch(e=>{console.error(e.message);process.exitCode=1})