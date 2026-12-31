'use strict'
// Only open schematic tabs in this project. Do not edit, save, or close any tab.
async function readCurrent(eda){
 const active=()=>eda.dmt_SelectControl.getCurrentDocumentInfo()
 const initial=await active()
 const all=await eda.dmt_Schematic.getAllSchematicPagesInfo()
 const selected=all?.find(p=>p.uuid===initial?.uuid)
 if(!initial?.uuid||!selected)throw Error('请切换到原理图页再读取')
 // A project can contain several board revisions with identical page names and refs.
 const owner=p=>p.parentSchematicUuid||p.schematicUuid||p.schematicId
 if(all.length>1&&all.some(p=>!owner(p)))throw Error('无法分辨图页所属原理图，请导出 .enet 网表再导入')
 const pages=all.filter(p=>owner(p)===owner(selected))
 const open=async uuid=>{
  const tab=await eda.dmt_EditorControl.openDocument(uuid)
  if(!tab||!await eda.dmt_EditorControl.waitForDocumentReady(tab,20000))throw Error('图页未就绪，稍后重新读取')
 }
 try{
  for(const page of pages)if(page.uuid!==initial.uuid)await open(page.uuid)
 }finally{
  if(pages.length>1)await open(initial.uuid)
 }
 const sync=await eda.sch_Document.waitForAllDocsConsistent({timeoutMs:30000})
 if(!sync?.ok)throw Error('图页数据还在同步，已停止读取')
 const drc=await eda.sch_Drc.check(true,false,false)
 if(typeof drc!=='boolean')throw Error('没有获得有效的原理图 DRC 结果')
 const violations=drc?[]:await eda.sch_Drc.check(true,false,true)
 const file=await eda.sch_ManufactureData.getNetlistFile('PinBridge','JLCEDA')
 const current=await active()
 if(current?.uuid!==initial.uuid||current.parentProjectUuid!==initial.parentProjectUuid)throw Error('读取期间切换了图纸，请重新分析')
 if(!file||file.size>20*1024*1024)throw Error('网表导出失败或超过 20 MB')
 const net=JSON.parse((await file.text()).replace(/^\uFEFF/,''))
 if(!net?.components)throw Error('未获得有效的 JLCEDA 网表')
 let footprints=[]
 if(eda.sys_FileManager?.getDocumentFootprintSources){
  const ids=new Set((typeof discovery==='undefined'?require('../src/discovery'):discovery).inventory(net).filter(c=>c.reason).map(c=>c.footprintId).filter(Boolean))
  const all=await eda.sys_FileManager.getDocumentFootprintSources().catch(()=>[])
  footprints=(all||[]).filter(x=>ids.has(x.footprintUuid)).map(x=>({uuid:x.footprintUuid,source:x.documentSource}))
  if((await active())?.uuid!==initial.uuid)throw Error('读取封装时图纸已切换')
 }
 if(eda.lib_Footprint?.getDocumentSource){
  const ports=(typeof discovery==='undefined'?require('../src/discovery'):discovery).inventory(net).filter(c=>c.reason)
  for(const uuid of new Set(ports.map(c=>c.footprintId).filter(Boolean))){
   if(footprints.some(f=>f.uuid===uuid))continue
   const source=await eda.lib_Footprint.getDocumentSource(uuid,'project').catch(()=>null)
   if(source)footprints.push({uuid,source})
  }
  if((await active())?.uuid!==initial.uuid)throw Error('读取封装时图纸已切换')
 }
 return {name:'当前原理图',net,drc,violations,footprints,native:true,pages:pages.length,scope:owner(selected)||selected.uuid}
}
if(typeof module!=='undefined')module.exports={readCurrent}
