# 生成双层转接板，检查每一对焊盘

[观看 0.8.0 实操视频 · 02:22](https://fngjuny.github.io/PinBridge/demo/?v=pcb) · [下载 MP4](https://github.com/fngjuny/PinBridge/releases/download/v0.8.0-eda/pcb-080.mp4) · [章节与字幕](视频简介.md)

## 先用公开样例演练

1. 在[网页版](https://fngjuny.github.io/PinBridge/#scan)选示例，点击「开始识别与匹配」。也可以在 EDA 0.8.0 扩展中选择「内置示例」和「本地规则」，点击「读取并分析」。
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

仅适用于两端针数相同、2–40 针、功能唯一的无源一一映射。通用 2.54 mm 单排针采用 40 mil 孔、60 mil 焊盘和 14 mil 走线。直通或相邻互换优先无过孔，其他排列用双层分列走线和每网两个过孔。四针接线规划页仍仅生成 I²C 原理图，要生成 PCB 请使用多针扫描。模板不复刻原连接器。请单独审核封装尺寸、插合方向、防呆、供电、电流、上拉、电平和信号完整性。修改 PCB 后应重新核对设计和制造文件。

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
