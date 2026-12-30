'use strict'
// Only open schematic tabs in this project. Do not edit, save, or close any tab.
async function readCurrent(eda){
 const active=()=>eda.dmt_SelectControl.getCurrentDocumentInfo()
 const initial=await active()
 const pages=await eda.dmt_Schematic.getAllSchematicPagesInfo()
 if(!initial?.uuid||!pages?.some(p=>p.uuid===initial.uuid))throw Error('请切换到原理图页再读取')
 const owners=new Set(pages.map(p=>p.parentSchematicUuid||p.schematicUuid||p.schematicId))
 if(owners.size!==1||pages.length>1&&owners.has(undefined))throw Error('请选择单原理图工程，或导出 .enet 网表再导入')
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
 const file=await eda.sch_ManufactureData.getNetlistFile('PinBridge','JLCEDA')
 const current=await active()
 if(current?.uuid!==initial.uuid||current.parentProjectUuid!==initial.parentProjectUuid)throw Error('读取期间切换了图纸，请重新分析')
 if(!file||file.size>20*1024*1024)throw Error('网表导出失败或超过 20 MB')
 const net=JSON.parse((await file.text()).replace(/^\uFEFF/,''))
 if(!net?.components)throw Error('未获得有效的 JLCEDA 网表')
 return {name:'当前原理图',net,drc,pages:pages.length}
}
if(typeof module!=='undefined')module.exports={readCurrent}
