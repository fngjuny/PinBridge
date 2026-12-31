'use strict'
const fs=require('node:fs')
const path=require('node:path')
const {deflateRawSync,crc32}=require('node:zlib')

// Fixed, small, single-disk ZIP. Never enumerate the user's working directory.
// Keep the editable project together with its schematic pages, excluding the fault copy.
const projectFiles=['adapter/PinBridge.eprj3','adapter/sch/Schematic1/P1.esch2',
 'adapter/sch/Schematic1/Schematic1.ecfg','adapter/sch/Schematic1/Schematic1.evar']
function projectZip(root){
 const entries=fs.existsSync(path.join(root,'routes.json'))?[...projectFiles,'routes.json']:projectFiles
 if(entries!==projectFiles&&fs.existsSync(path.join(root,'adapter/pcb/PCB1.epcb2')))entries.push('adapter/pcb/PCB1.epcb2','board-check.html')
 if(entries!==projectFiles&&fs.existsSync(path.join(root,'repair.json')))entries.push('repair.json')
 const files=[],directory=[]
 let offset=0
 for(const entry of entries){
  const name=Buffer.from(entry)
  const file=path.join(root,entry)
  const info=fs.lstatSync(file)
  if(!info.isFile()||info.size>8*1024*1024||fs.realpathSync(file)!==path.join(fs.realpathSync(root),entry))throw Error('工程图页不可用')
  const data=fs.readFileSync(file),compressed=deflateRawSync(data)
  const header=Buffer.alloc(30)
  header.writeUInt32LE(0x04034b50)
  header.writeUInt16LE(20,4)
  header.writeUInt16LE(8,8)
  const d=info.mtime
  header.writeUInt16LE((d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1),10)
  header.writeUInt16LE(((Math.min(2107,Math.max(1980,d.getFullYear()))-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate(),12)
  header.writeUInt32LE(crc32(data),14)
  header.writeUInt32LE(compressed.length,18)
  header.writeUInt32LE(data.length,22)
  header.writeUInt16LE(name.length,26)
  files.push(header,name,compressed)
  const central=Buffer.alloc(46)
  central.writeUInt32LE(0x02014b50)
  central.writeUInt16LE(20,4)
  header.copy(central,6,4)
  central.writeUInt32LE(offset,42)
  directory.push(central,name)
  offset+=header.length+name.length+compressed.length
 }
 const index=Buffer.concat(directory),end=Buffer.alloc(22)
 end.writeUInt32LE(0x06054b50)
 end.writeUInt16LE(entries.length,8)
 end.writeUInt16LE(entries.length,10)
 end.writeUInt32LE(index.length,12)
 end.writeUInt32LE(offset,16)
 return Buffer.concat([...files,index,end])
}
module.exports={projectZip}
