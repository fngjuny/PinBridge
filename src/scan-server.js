'use strict'
const path=require('node:path')
const {execFile}=require('node:child_process')
const {promisify}=require('node:util')
const {discover}=require('./scan')
const {root}=require('./sample')
const run=promisify(execFile)
// A local user chooses each file. Never accept a path from an HTTP request.
async function choose(count){
 if(process.platform!=='win32')throw Error('非 Windows 环境请使用命令行或导入 .enet 网表')
 const script=`
 Add-Type -AssemblyName System.Windows.Forms
 [Console]::OutputEncoding = [Text.UTF8Encoding]::new()
 $out=@()
 for($i=1;$i -le ${count};$i++){
  $dialog=New-Object System.Windows.Forms.OpenFileDialog
  $dialog.Title="PinBridge - Select schematic $i / ${count}"
  $dialog.Filter='JLCEDA Project (*.eprj3)|*.eprj3'
  $dialog.CheckFileExists=$true
  $owner=New-Object System.Windows.Forms.Form
  $owner.TopMost=$true
  try{
   if($dialog.ShowDialog($owner) -ne [System.Windows.Forms.DialogResult]::OK){exit 0}
   $out+=$dialog.FileName
  }finally{$owner.Dispose();$dialog.Dispose()}
 }
 ConvertTo-Json -InputObject $out -Compress`
 const {stdout}=await run('powershell.exe',['-STA','-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:240000})
 if(!stdout.trim())throw Error('已取消选择')
 const files=JSON.parse(stdout.trim())
 if(!Array.isArray(files)||files.length!==count||files.some(f=>!f.endsWith('.eprj3')))throw Error('请选择本地 .eprj3 工程')
 return files
}
let working=false
async function handleScan(req){
 if(working)throw Error('已有整图任务在运行')
 working=true
 try{
  let text=''
  req.setEncoding('utf8')
  for await(const chunk of req){text+=chunk;if(text.length>24000000)throw Error('网表合计太大，请通过命令行分析')}
  const {mode,engine,inputs}=JSON.parse(text)
  if(!['rules','api','codex'].includes(engine))throw Error('未知分析方式')
  if(mode==='record')return require('../evidence/scan.json')
  let data
  if(mode==='one'||mode==='two')data=await choose(mode==='one'?1:2)
  else if(mode==='example'||mode==='live')data=['mainboard','expansion'].map(k=>path.join(root,k,k+(mode==='live'?'.eprj3':'.enet')))
  else if(mode==='net'&&Array.isArray(inputs)&&inputs.every(x=>x?.net?.components&&typeof x.name==='string')){
   data=inputs.map(x=>({net:x.net,name:x.name}))
  }else throw Error('请选择整图来源')
  return await discover(data,engine)
 }finally{working=false}
}
module.exports={handleScan}
