# 更新记录

## [0.10.0](https://github.com/fngjuny/PinBridge/releases/tag/v0.10.0-eda) · 多轮决策与断线修复

- 允许追加接线约束，按轮记录决策。只有允许转接且本轮明确授权，才会自动生成独立副本。
- 基于本次生成的基准恢复缺失线段、缩短的线段和缺失过孔。修复前后回读原理图和 PCB，未通过复核禁止导出。
- 配对协议改为 10，扩展和本机 Agent 需要一起更新。

## [0.9.1](https://github.com/fngjuny/PinBridge/releases/tag/v0.9.1-eda) · 评审复现

- 加入四针封装、模拟诊断、焊盘与铜线回读证据，并纳入自动回归。
- 增加同输入的模型验证命令，记录源码提交与网表摘要，修正 DRC 风险分级和封装文档。

## [0.9.0](https://github.com/fngjuny/PinBridge/releases/tag/v0.9.0-eda) · EDA 预览

- 支持从工程库或同版 PCB 读取原封装，识别磁吸、FPC / FFC、排针和排母。满足条件的单排焊盘可以复用。
- 按目标接口区分源图警告和错误，支持 IO / GPIO 编号匹配。仅供复核的工程加标识并拦截 Gerber 导出。
- 增加焊盘示意图、分层及单网络 PCB 预览。需同步升级本机 Agent。详见[支持范围](docs/pcb.md)。

## [0.8.0](https://github.com/fngjuny/PinBridge/releases/tag/v0.8.0-eda) · EDA 预览

- 多针模式生成独立双层 PCB、原理图、映射表和离线通断验收页。支持等针数的 2–40 针通用 2.54 mm 单排针。
- 新版 Agent 复核焊盘、过孔与走线，并执行原理图及 PCB DRC。命令行可额外导出 Gerber。
- 增加全测点电阻记录、错板和漏测检查、断路与短路演练。尚无实板测量或通信数据。请同步升级扩展和 Agent，原桌面稳定版不变。

- 增加仅选同针数候选的 API 模式，附两款本地模型的成功和失败记录。
- 修复复数 Connectors 封装库名漏识别，加入 OLIMEX 网表回归、插接线序检查和 UART、SPI、SWD 模板测试。
- 主分支将 npm 包、扩展和桌面构建元数据对齐到 0.8.0。已发布标签和二进制保持原样。
- 新增 Windows 与 Linux 回归检查、LCOV 报告和 Windows DPAPI 实测。演示视频另存于 Release 及 Pages。

## [0.7.0](https://github.com/fngjuny/PinBridge/releases/tag/v0.7.0-eda) · EDA 预览

扩展内选择服务、获取模型列表、测试 JSON、保存和切换模型。Windows 使用当前账户保护密钥。支持选择当前图页所在原理图。

## [0.6.1](https://github.com/fngjuny/PinBridge/releases/tag/v0.6.1-eda) · EDA 预览

新增原理图助手、Agent 配对、中文目标选择及转接图回读。

## [0.5.0](https://github.com/fngjuny/PinBridge/releases/tag/v0.5.0) · 桌面稳定版

提供独立 Windows 桌面程序。后续 0.5.1 为开发编号，没有发行对应的 EXE。

## 更早版本

- [0.4.0](https://github.com/fngjuny/PinBridge/releases/tag/v0.4.0) 支持 2–40 针等针数转接。
- [0.3.0](https://github.com/fngjuny/PinBridge/releases/tag/v0.3.0) 增加整图接口匹配。
- [0.2.0](https://github.com/fngjuny/PinBridge/releases/tag/v0.2.0) 提供网页和 Windows 免安装入口。
