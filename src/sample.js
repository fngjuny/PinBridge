const path=require('node:path')
const root=path.join(__dirname,'..','examples')
const samples={
 A:['controller','sensor','检查现有直通线，优先沿用，不合适可以改线。','同序直连'],
 B:['controller','swapped','板子已经打样，允许重新压线，不加转接板。','允许换线'],
 C:['controller','swapped','线缆也不能改了，允许增加无源转接板。','锁定线缆'],
 D:['high','swapped','已接入 5V 主板，请检查是否可以换线，允许加转接板。','电压冲突'],
 E:['controller','swapped','模块资料不全，允许换线，不能加转接板。先确认能否使用。','证据不足']
}
function sample(id){
 if(!Object.hasOwn(samples,id))throw Error('请选择 A–E 案例')
 const [host,sensor,prompt,title]=samples[id]
 const high=host==='high'
 return {title,prompt,cable:[1,2,3,4],
  a:{project:host+'/'+host+'.eprj3',ref:'J1',sources:[{ref:'U1',part:high?'HOST_5V':'STM32F103C8T6',pins:{23:'GND',24:'VCC',42:'SCL',43:'SDA'},citation:high?'示例供电接口定义，独立 5V 模块端口':'ST STM32F103x8 LQFP48，默认 I2C1 PB6/PB7，示例已确认未重映射'}]},
  b:{project:sensor+'/'+sensor+'.eprj3',ref:'J2',sources:[{ref:'U1',part:'SHTC3',pins:{1:'VCC',2:'SCL',3:'SDA',4:'GND'},citation:'Sensirion SHTC3 数据手册表 7'}]},
  electrical:{aMode:'source',bMode:'sink',voltage:high?5:3.3,sourceBasis:'主控样例接口规格',pullup:3.3,
    aLogic:[3,3.6],bLogic:[3,3.6],logicBasis:'测试夹具约定，两侧为 3.3V 开漏总线',
    allowed:id==='E'?null:[3,3.6],sinkBasis:id==='E'?'':'示例模块规格（独立于芯片工作电压范围）'},
  limits:{rewire:id!=='C',adapter:['A','C','D'].includes(id)}
 }
}
module.exports={sample,samples,root}