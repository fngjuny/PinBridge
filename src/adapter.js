'use strict'
const {seq}=require('./core')
const {root}=require('./sample')
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const page=path.join('sch','Schematic1','P1.esch2')
const template=path.join(root,'bridge')
const marker='PinBridge.eprj3'
const {compose,templateNet,verify,detach}=require('./schematic')
const read=(dir,file)=>fs.readFileSync(path.join(dir,file),'utf8')
function generate(d,folder){
 const graph=compose(d,read(template,page),read(template,marker),()=>crypto.randomBytes(8).toString('hex'))
 fs.mkdirSync(folder,{recursive:false})
 fs.cpSync(path.join(template,'sch'),path.join(folder,'sch'),{recursive:true})
 fs.writeFileSync(path.join(folder,page),graph.page)
 fs.writeFileSync(path.join(folder,marker),graph.marker,{flag:'wx'})
 return path.join(folder,marker)
}
// Narrow offline audit for our fixed template only. Never used as an EDA export.
function offline(folder){
 return templateNet(read(folder,page))
}
// Only modify a fresh copy for the negative test.
function brokenCopy(original,dest,pin=4){
 if(!seq.includes(pin)||fs.existsSync(dest))throw Error('需指定新目录和有效针号')
 const broken=detach(read(original,page),pin)
 fs.cpSync(original,dest,{recursive:true,errorOnExist:true,force:false})
 fs.writeFileSync(path.join(dest,page),broken)
 return path.join(dest,marker)
}
module.exports={generate,offline,verify,brokenCopy,page}
