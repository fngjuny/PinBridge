# PinBridge 对针 · 嘉立创 EDA 扩展与跨板接线 AI Agent

#嘉立创EDA AI生态热身赛

[![Windows 与 Linux 回归](https://github.com/fngjuny/PinBridge/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/fngjuny/PinBridge/actions/workflows/ci.yml) · [English](README.en.md) · [更新记录](CHANGELOG.md) · [目标验收表](docs/验收.md) · [开发记录](https://github.com/fngjuny/PinBridge/commits/main/)

两块板上各有三个接口，哪一组是六针 SPI？PinBridge 读取网表，让模型按中文需求选择接口，再用本地规则逐针复核。公开样例中 P2 与 J9 的电源、地、数据线、时钟和片选都需换序。确认后生成独立转接原理图与双层 PCB，原工程保持不变。

**[▶ 0.10.0 Codex 与本地 Qwen3 双模型对比 · 04:31](https://fngjuny.github.io/PinBridge/demo/?v=dual)** · [MP4](https://github.com/fngjuny/PinBridge/releases/download/v0.10.0-eda/dual-0100.mp4) · [中文字幕](https://github.com/fngjuny/PinBridge/releases/download/v0.10.0-eda/dual-0100.srt) · [校验清单](https://github.com/fngjuny/PinBridge/releases/download/v0.10.0-eda/SHA256SUMS-Dual-0100.txt) · [模型复现步骤](docs/models.md)

**[▶ 0.10.0 AI Agent 自主决策与 DRC 自动修复 · 03:03](https://fngjuny.github.io/PinBridge/demo/?v=repair)** · [MP4](https://github.com/fngjuny/PinBridge/releases/download/v0.10.0-eda/agent-0100.mp4) · [中文字幕](https://github.com/fngjuny/PinBridge/releases/download/v0.10.0-eda/agent-0100.srt) · [断线复现包](https://github.com/fngjuny/PinBridge/releases/download/v0.10.0-eda/Demo-0100.zip) · [视频与样例校验](https://github.com/fngjuny/PinBridge/releases/download/v0.10.0-eda/SHA256SUMS-Video-0100.txt)

**[▶ 0.9.0 原封装复用与 PCB 分层预览 · 02:17](https://fngjuny.github.io/PinBridge/demo/?v=pads)** · [四针复现样例](https://github.com/fngjuny/PinBridge/releases/download/v0.9.0-eda/Demo-090.zip) · [MP4](https://github.com/fngjuny/PinBridge/releases/download/v0.9.0-eda/pads-090.mp4) · [中文字幕](https://github.com/fngjuny/PinBridge/releases/download/v0.9.0-eda/pads-090.srt)

**[▶ 0.8.0 自动生成 PCB 与通断验收 · 02:22](https://fngjuny.github.io/PinBridge/demo/?v=pcb)** · [多模型与引脚检查 · 01:46](https://fngjuny.github.io/PinBridge/demo/?v=agent) · [完整参赛演示 · 04:02](https://fngjuny.github.io/PinBridge/demo/) · [视频章节与下载](docs/视频简介.md)

**0.10.0 双模型实测**　OpenAI Codex 与本地 Qwen3-4B-Instruct-2507 在同一组公开六针 SPI 样例中都选中 P2 → J9，针序 2、1、4、3、6、5，独立工程回读 6/6，双项 DRC 通过。Qwen3 使用服务端模板，默认配置在本机超时。[复现命令与失败记录](docs/models.md) · [原始证据](evidence/models/0.10.0)

**0.10.0 多轮决策与断线修复**　[使用步骤](docs/extension.md) · [公开样例实测](docs/验收.md)　先说“优先换线”，再补充“线缆已灌胶”。Agent 会保留限制、重新选择可行方案。本轮授权后可自动生成独立工程。对生成后出现断线的副本，可按基准恢复线段或过孔，再用 EDA 复验。不改原板，不处理任意源图 DRC。

**0.9.0 新增** [原封装复用和分层预览](docs/pcb.md)。可识别排针、排母、磁吸和 FPC / FFC，按目标接口展示源图风险，支持 IO 与 GPIO 编号匹配。附加固定脚或非单排封装仅供检查。

**评审入口**　[立项 A–E 与真实 Agent 完整演示](https://fngjuny.github.io/PinBridge/demo/) · [目标与断线复验](docs/验收.md#立项目标与扩展场景) · [四针复现文件](examples/demo090) · [模型对照命令](docs/models.md)

## 选择版本

|用途|版本与入口|
|---|---|
|在 EDA 使用 AI|**0.10.0** · [EDA 预览版 v0.10.0-eda](https://github.com/fngjuny/PinBridge/releases/tag/v0.10.0-eda) · [Windows 扩展与 Agent 完整包](https://github.com/fngjuny/PinBridge/releases/download/v0.10.0-eda/PinBridge-Agent-Windows-x64.zip) · [校验清单](https://github.com/fngjuny/PinBridge/releases/download/v0.10.0-eda/SHA256SUMS-Agent.txt)|
|只试离线规则|[直接打开网页版](https://fngjuny.github.io/PinBridge/#scan) · [单独下载 0.10.0 扩展](https://github.com/fngjuny/PinBridge/releases/download/v0.10.0-eda/PinBridge-0.10.0.eext)|
|独立 Windows 桌面程序|[0.5.0 稳定版 EXE](https://github.com/fngjuny/PinBridge/releases/download/v0.5.0/PinBridge.exe) · [校验清单](https://github.com/fngjuny/PinBridge/releases/download/v0.5.0/SHA256SUMS.txt) · [尚无正式签名](docs/signing.md)|

**没有实板也可以试。** 在网页版选内置示例，点击「开始识别与匹配」，选择 P2 → J9，生成原理图与 PCB。解压工程包后打开 `board-check.html`，选择「模拟 · 断路」查看故障位置。演练不会计为实测。

[六针工程 ZIP](https://github.com/fngjuny/PinBridge/releases/download/v0.8.0-eda/PinBridge-6pin-PCB.zip) · [八针工程 ZIP](https://github.com/fngjuny/PinBridge/releases/download/v0.8.0-eda/PinBridge-8pin-PCB.zip) · [PCB 与通断验收教程](docs/pcb.md) · [更新记录](CHANGELOG.md)

## 在 EDA 中检查六针 SPI

1. 完整解压 Windows 包，在嘉立创 EDA 专业版导入 `PinBridge-0.10.0.eext`。启用扩展，打开原理图中的「PinBridge 对针」。从旧版升级时请同时更新本机 Agent。
2. 选择「内置示例」。离线规则可直接分析。使用 AI 时开启扩展外部交互，运行 `Start-Agent.cmd` 并配对。选择已登录的 Codex，或在「模型设置」填写服务、密钥和模型 ID，测试后保存。
3. 输入「只找六针 SPI，核对片选和时钟」。确认有权发送引脚摘要，再点击分析。预期选中 **P2 → J9**，针序为 **2、1、4、3、6、5**。核对后可生成独立工程。对比 CN3 → P10，5 V 和 3.3 V 标注冲突会拦截生成。

[安装与模型设置](docs/extension.md) · [兼容矩阵](docs/models.md) · [实测报告](evidence/extension/agent.json) · [转接图](evidence/extension/preview.png) · [数据流向](SECURITY.md)

## 从源码试跑

安装 [Node.js](https://nodejs.org/) 22.2 或更高版本，完整解压[源码 ZIP](https://github.com/fngjuny/PinBridge/archive/refs/heads/main.zip)。在含 package.json 的目录运行以下命令，无需 npm 安装、模型账号或 EDA。

```sh
node tools/review.js
node examples/demo090/check-demo.cjs
node --test
```

预期离线验收 **8/8 通过**。Windows 下可先设置 `$env:PB_TEST_DPAPI='1'` 以测试密钥加密。其他平台跳过该项。[查看覆盖率与开源板回归](docs/quality.md)。

## 可运行案例与预期结果

|命令|预期|
|---|---|
|`node src/cli.js --case A --engine rules`|直连 DIRECT，1→1、2→2、3→3、4→4|
|`node src/cli.js --case B --engine rules`|调整线序 REWIRE，1→1、2→2、3→4、4→3|
|`node src/cli.js --case C --engine rules --negative`|新增转接板 ADAPTER，生成独立工程，本地模板检查通过，断开 J2.4 后报告 SDA 故障|
|`node src/cli.js --case D --engine rules`|电气冲突 BLOCK，J1.2 的 5 V 超出 J2.2 允许的 3.0–3.6 V，不提供接线方案|
|`node src/cli.js --case E --engine rules`|待确认 ASK，追问模块输入电压及依据，不生成转接工程|

[完整案例与预期](docs/guide.md#可运行案例与预期结果) · [工作台与自有工程](docs/guide.md) · [插接方向核对](docs/hardware.md)

## 真实 Agent 与 EDA 环境

```mermaid
flowchart LR
  A[EDA 扩展或工作台] --> B[本地规则核对]
  A -->|配对| C[本机 Agent]
  C -->|用户同意| D[Codex 或兼容 API]
  D -->|候选和依据| B
  B -->|冲突或缺参数| E[拦截或人工确认]
  B -->|唯一匹配并人工确认| F[生成独立原理图与双层 PCB]
  F --> G[模板复核或 EDA 回读与 DRC]
```

四针接线规划限 I²C。多针转接支持两端等针数、2–40 针、功能唯一且有网表证据的场景。支持符合条件的单排原封装，纯网表采用通用 2.54 mm 单排针，无防呆和电平转换。网页执行模板复核，配对新版 Agent 后可执行原理图和 PCB 回读及 DRC。**尚未打样或做实板通信验证。** 请另行核对供电、逻辑电平、方向及机械配合。

[环境与构建](docs/guide.md#真实-agent-与-eda-环境) · [扩展 API](docs/api.md) · [路线图](ROADMAP.md) · [贡献指南](CONTRIBUTING.md) · [私密漏洞报告](https://github.com/fngjuny/PinBridge/security/advisories/new)

自有代码采用 [MIT](LICENSE)，署名 fngjuny。另见[模板许可](examples/NOTICE.txt)与[OLIMEX 测试数据来源和许可](test/fixtures/olimex/README.md)。
