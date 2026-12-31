# 生成双层转接板，检查每一对焊盘

[观看 0.9.0 原封装与分层预览 · 02:17](https://fngjuny.github.io/PinBridge/demo/?v=pads) · [下载四针样例](https://github.com/fngjuny/PinBridge/releases/download/v0.9.0-eda/Demo-090.zip)

[观看 0.8.0 实操视频 · 02:22](https://fngjuny.github.io/PinBridge/demo/?v=pcb) · [下载 MP4](https://github.com/fngjuny/PinBridge/releases/download/v0.8.0-eda/pcb-080.mp4) · [章节与字幕](视频简介.md)

## 先用公开样例演练

1. 在[网页版](https://fngjuny.github.io/PinBridge/#scan)选示例，点击「开始识别与匹配」。也可以在 EDA 0.9.0 扩展中选择「内置示例」和「本地规则」，点击「读取并分析」。
2. 选 P2 → J9，确认脚号从 1–6 映射到 2、1、4、3、6、5。点击「生成原理图与 PCB」，下载并完整解压 ZIP。选择 CN3 → P10 应因电压标注冲突而无法生成。
3. 用嘉立创 EDA 专业版打开 `adapter/PinBridge.eprj3`，保留相邻的 sch 和 pcb 目录。核对原理图、PCB1 的板框与顶视图。左边 J1 对应来源，右边 J2 对应目标，1 脚均在上方。对照 `routes.json` 复核原接口与排针的对应关系。
4. 用浏览器打开 ZIP 根目录的 `board-check.html`。先选择「模拟 · 正常」，再试断路和短路。页面会显示异常焊盘对，切回人工录入时不会带入模拟读数。

![六针板离线通断检查演练](pcb-check.png)

## 检查范围

网页版和扩展本地规则只做模板复核。按[安装说明](extension.md)同时更新扩展和 Agent，选择「本机 Agent · 仅规则与 DRC」，配对后点「生成原理图与 PCB 并执行 DRC」可使用本机 EDA。原工程保持不变。无需 AI 密钥。

|公开样例|尺寸|焊盘 / 线段 / 过孔|原理图回读|原理图和 PCB DRC|待测焊盘对|
|---|---|---|---|---|---|
|[P2 → J9](../evidence/pcb/6pin/result.json)|21.59 × 22.86 mm|12 / 18 / 0|6/6|均通过|66|
|[J1 → CN8](../evidence/pcb/8pin/result.json)|24.13 × 27.94 mm|16 / 20 / 0|8/8|均通过|120|

以上为专业版 4.1.140 独立离线工程回读。两组格式检查均为零错误、零警告。单文件检查中的 REF_UNVERIFIABLE 提示跨文档引用，另用整工程回读检查实际网络。[六针铜线数据](../evidence/pcb/6pin/pcb-readback.json)和[八针铜线数据](../evidence/pcb/8pin/pcb-readback.json)包含坐标、网络和层。两组均在本地导出过 Gerber，未下单、未打样、未测实板。

仅适用于两端针数相同、2–40 针、功能唯一的无源一一映射。通用 2.54 mm 单排针采用 40 mil 孔、60 mil 焊盘和 14 mil 走线。直通或相邻互换优先无过孔，其他排列用双层分列走线和每网两个过孔。四针接线规划页仍仅生成 I²C 原理图，要生成 PCB 请使用多针扫描。纯网表模板不复刻原连接器。

## 0.9.0 原封装与复核边界

- 在 EDA 中选「当前原理图」，从工程库按封装 UUID 读取原图元。跨板可附同版本 `.epcb2`，和对应的 `.enet` 一起选择。只有网表或使用网页样例时采用通用排针。原封装模式下，缺一端、同编号内容不一致或焊盘不合要求会停止生成。
- 选择一对接口，查看排针、排母、磁吸或 FPC / FFC 类型、焊盘和 1 脚。类型根据名称识别，封装按编号绑定。支持 2–40 个连续编号、正交、单排、中心距至少 15 mil 的顶层或通孔焊盘。带固定脚、多排、共用地或未接脚的接口可能只支持检查。原理图使用通用转接符号。复用原板封装并不能确定对插料号。
- 独立标注的 IO18、IO_18、GPIO18 会归为同一编号。带板名的网络不自动去掉前缀。源图错误、短接或悬空警告、未知警告、DRC 失败却无明细都会阻止生成，即使未定位到目标。仅有 ATTRMATCHCODE 属性警告时可生成复核板。供电电压缺失时，仅允许已执行源图 DRC、同一原理图内、已有同名网络逐针唯一对应且无其他冲突的复核板。PinBridge 为复核板标记 TEST ONLY 并阻止 Gerber 导出。
- 生成后在扩展切换顶层、底层及网络。预览只表示焊盘与布线，未检查外壳、插拔空间、翻面和防呆。复核板不得投产或上电。离线模式没有执行 EDA DRC。请使用同版 Agent 回读工程。
- 配对时本机 Agent 会接收网表、源图检查明细和封装。扫描报告、ZIP 和工程可能含原封装图元与工程元数据，分享前请核实授权。模型输入不含封装源文件。
请单独审核封装尺寸、插合方向、防呆、供电、电流、上拉、电平和信号完整性。修改 PCB 后应重新核对设计和制造文件。

## 0.10.0 副本修复

在源码根目录运行 `node tools/repair-demo.js`，将构造两处断线并列出修改计划。已配置嘉立创 EDA 专业版 CLI 时加 `--live`，检查 `runs/repair-*/repair.json`。故障样例位于 before，通过复验的副本记录 accepted 为 true。失败目录仅供排错。

已有转接工程时，保留首次下载的原始 ZIP，解压到 baseline。将改过的两份图页放在 edited 中。仅选择实际改动的图页。

```sh
node tools/repair.js baseline edited/P1.esch2 edited/PCB1.epcb2
node tools/repair.js baseline edited/P1.esch2 edited/PCB1.epcb2 --live
```

第一条只诊断，第二条成功后打印独立修复包路径。Windows 便携包内使用 runtime/node.exe 替代 node。请仅使用自己的可信基准，保留原文件。支持恢复原位置缺失的线段、同一直线上被缩短的线段及缺失过孔。编辑器重排记录、换网和其他改动可能无法自动处理。不会降低规则或更改电气设计。

## 没有实板时从源码复现

在仓库根目录使用 Node.js 22.2 或更高版本，无需安装 npm 依赖。第二条命令需要可调用的嘉立创 EDA 专业版 CLI。仅执行第一条即可在 runs 下获得离线工程和验收页。

```sh
node src/generate.js evidence/scan.json P2 J9
node src/generate.js evidence/scan.json J1 CN8 --live --gerber
```

`--live` 在临时副本中回读原理图、焊盘、线段、过孔并执行两项 DRC。`--gerber` 隐含实时检查，通过后在本次目录另存 Gerber.zip，供人工复核。网页和扩展工程 ZIP 不附带生产文件。

把下方 RUN_ID 换成控制台输出的本次目录名。也可将路径替换为解压示例中的 routes.json。Windows Agent 包中可将 node 换成 `.\runtime\node.exe`。

```sh
node tools/check-board.js runs/RUN_ID/routes.json --simulate none
node tools/check-board.js runs/RUN_ID/routes.json --simulate open
node tools/check-board.js runs/RUN_ID/routes.json --simulate short
node tools/check-board.js runs/RUN_ID/routes.json measurements.json
```

前三次预期分别为 PASS、FAIL、FAIL，physical 均为 UNTESTED。最后一条读取自行导出的记录。工具比对生成的 PCB 文件和模板，按原始读数重算结果。通过返回 0，异常或未完成返回 2，文件、板号或格式错误返回 1。工具只用于原始模板工程，无法替代任意修改后的 DRC。

## 收到实板后

仅在无源板断电、断开所有外部设备后测量。依据仪表量程和项目要求确定导通上限与隔离下限，页面示例值只供演练。输入实物编号，逐对录入电阻值，只有确认量程覆盖隔离下限时才用 OL 表示超量程。检查覆盖同侧和跨侧的所有焊盘对。导通项应不高于上限，隔离项应不低于下限。漏测或未填写编号不能通过。

刷新或关闭页面前导出 JSON，可在同一工程验收页继续导入。重新生成工程会分配新板号。记录由用户手动提供，软件无法证明其来源或自动采集仪表读数。通断合格不能证明可安全上电或通信正常。物料、插接、I²C 和 SPI 的独立测试记录见[硬件验收表](hardware.md)。
