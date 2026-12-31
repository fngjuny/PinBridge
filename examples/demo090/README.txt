PinBridge 0.9.0 四针演示样例
#嘉立创EDA AI生态热身赛

样例为公开合成数据。封装尺寸仅用于演示，不对应可采购的特定器件。没有实板测量或通信结论。
视频 https://fngjuny.github.io/PinBridge/demo/?v=pads
安装 https://github.com/fngjuny/PinBridge/releases/tag/v0.9.0-eda

1. 解压 Windows 完整包，在嘉立创 EDA 专业版中安装并启用 0.9.0 扩展，启动同版 Start-Agent.cmd。
2. 在原理图页打开 PinBridge，选择「导入 1 或 2 份网表」。同时选择 Demo.enet 和 Pads.epcb2。后者只含封装图元，供 PinBridge 读取，不是完整 PCB。
3. 选择「本机 Agent · 仅规则与 DRC」，填写本次配对码并分析。会看到 4 个接口、6 组候选。无需模型密钥。
4. J3 → FPC1 的第 4 焊盘偏离主排，预期只允许预览。选择 J1 → J2，核对 1→4、2→3、3→2、4→1。IO7 对应 GPIO7，IO12 对应 GPIO12。
5. 点击生成，核对转接工程 DRC 与分层预览。预期为 4/4、双层、8 个焊盘、28 段走线、8 个过孔。保存 ZIP 并解压，使用 adapter/PinBridge.eprj3 打开独立工程。离线规则模式仅做模板复核。
6. DRC.json 是视频末段的模拟源图诊断，导入文件时不读取它。复现分级逻辑时，下载 0.9.0 源码，使用 Node.js 22.2 以上版本，在含 package.json 的目录运行 node "样例目录/check-demo.cjs"。脚本只在本地运行，不需要 EDA 或密钥。预期显示 PASS，错误拦截，属性警告限复核。视频主体的转接工程 DRC 由本机 Agent 调用真实嘉立创 EDA 完成。

请核实对插器件、插合方向、电压、供电方向、电平、电流及制造条件，不得将演示样例直接用于生产或上电。封装模板许可见 NOTICE.txt。
