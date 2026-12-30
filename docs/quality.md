# 回归与覆盖率

每次 push 和 pull request 在 Windows 与 Linux 的 Node.js 24 上运行[回归工作流](https://github.com/fngjuny/PinBridge/actions/workflows/ci.yml)。选择一次运行可下载 coverage-Windows 和 coverage-Linux 的 LCOV 附件，保留 14 天。Windows 设置 PB_TEST_DPAPI=1，Linux 跳过该平台专用测试。测试使用虚拟密钥，不需要仓库密钥或云模型。

## 本地覆盖率快照

对应[测试与实现提交 e68bc9e](https://github.com/fngjuny/PinBridge/commit/e68bc9e)，Windows x64、Node.js 26.15.0，70 个测试全部通过，离线验收 8/8。以下百分比只统计测试进程加载的 src/*.js 文件。CLI 子进程、浏览器面板、Windows 桌面 C#、未加载文件及实物均不计入。

|统计范围|行|分支|函数|
|---|---:|---:|---:|
|已加载的 src 模块|85.99%|78.61%|90.50%|
|discovery.js|100.00%|90.32%|100.00%|
|multipin.js|96.06%|88.10%|96.43%|
|scan.js|86.11%|76.19%|82.76%|
|generate.js|34.78%|66.67%|50.00%|

```powershell
$env:PB_TEST_DPAPI='1'
node --test --experimental-test-coverage --test-coverage-include="src/*.js"
node tools/review.js
```

## 真实设计网表

[OLIMEX ESP32-PoE Rev L 数据与转换说明](../test/fixtures/olimex/README.md)来自开源 KiCad 工程。保留 137 个器件、125 个网络和 439 个唯一器件脚。重复的同位号、同引脚、同网络记录已合并。没有猜测未出现在网表中的悬空脚或装配状态。

运行 `node --test test/hardware.test.js`，预期识别 UEXT1、BAT1、USB-UART1、LAN_CON1、MICRO_SD1、EXT1、EXT2，并核对 UEXT1 的 3.3 V、SCL、SDA。21 种同板组合均不应自动放行。此例验证识别和拦截，未进行实板实验。
