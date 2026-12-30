// Entry object expected by the EasyEDA Pro extension loader.
var edaEsbuildExportName = (() => {
 async function openAgent(){
  return eda.sys_IFrame.openIFrame('/iframe/index.html',1040,690,'pinbridgeAgent',{
   title:'PinBridge 对针 · 原理图助手',maximizeButton:true,minimizeButton:true
  })
 }
 // Shared capture and rule code is inlined by the extension builder.
 /* LOCAL_TOOLS */
 async function inspect(){
  const {net,pages,drc}=await readCurrent(eda)
  const board=discovery.project(discovery.inventory(net))
  return {pages,drc,components:board.components,
   connectors:board.connectors.map(c=>({ref:c.ref,pins:c.pins.length})),
   pairs:discovery.match([board]).map(p=>({left:p.left,right:p.right,matched:p.matched,
    status:!drc&&p.status!=='BLOCK'?'REVIEW':p.status,issues:drc?p.issues:[...p.issues,'源图 DRC 未通过']}))}
 }
 function activate(){
  if(!eda.sys_ExternalApi?.register)return
  const register=(name,fn,title,type)=>eda.sys_ExternalApi.register('pinbridge',name,fn,
   {title,description:title,params:[],returns:{type}})
  register('open',openAgent,'打开 PinBridge 对针面板','Promise<boolean>')
  register('inspect',inspect,'本地读取当前原理图，返回连接器数量、针数与冲突，不调用模型','Promise<object>')
 }
 return {activate,openAgent}
})()
