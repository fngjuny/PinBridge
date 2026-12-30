# PinBridge 对针 · EDA 扩展与本机 AI Agent

#嘉立创EDA AI生态热身赛

已有主控板和扩展板，只想找六针 SPI，怎么从多组接口里选对两端？扩展读取当前原理图，Agent 按中文目标找到候选。程序再从原始网表核对实际引脚、收发方向、电压标注和唯一性。用户确认后才生成独立转接图，原工程保留。AI 给出的解释和程序核对的结果分开显示。

## 安装

本地版 0.6.2 支持同一工程中的多张原理图。使用本地包时，优先导入包内的 PinBridge-0.6.2.eext。以下公开下载链接为 0.6.1，当前图读取只支持单原理图工程。

1. 在嘉立创 EDA 专业版桌面客户端中打开「扩展管理器」，点「导入扩展」，选择 [PinBridge-0.6.1.eext](https://github.com/fngjuny/PinBridge/releases/download/v0.6.1-eda/PinBridge-0.6.1.eext) 并启用。Windows 用户可直接[下载含扩展的完整包](https://github.com/fngjuny/PinBridge/releases/download/v0.6.1-eda/PinBridge-Agent-Windows-x64.zip)，完整解压到可写目录后导入其中的 .eext。本次按专业版 4.1.140 验证。
2. 打开原理图页，从「高级」下找到「PinBridge 对针 → 引脚匹配与 AI Agent」。如勾选了顶部菜单显示，请直接在顶栏查找。菜单未刷新时重新打开编辑器窗口。
3. 先选「内置示例」和「本地规则」，点击「读取并分析」。应有 6 个接口、9 组候选。选 J1 → CN8，生成后应显示 8/8，可保存 ZIP。选 CN3 → P10，5 V 和 3.3 V 标注冲突，禁止生成。此模式无须账号、配对或外部交互权限。
4. 检查自己的图时可选「当前原理图」做图内比较。跨板请选择「当前图 + 另一板网表」，导入另一块板从嘉立创 EDA 导出的 JLCEDA 格式 .enet。也可直接导入一至两份网表。0.6.2 以当前图页所属的原理图为范围，读取同属图页，不合并其他版本。无法识别所属原理图时会停止。需要跨版本核对时切换图纸重新扫描。读取会打开图页并回到原图页，执行源图 DRC，不写入或关闭原图。导入文件只检查网表。

## 连接本机 Agent

1. 在同一台电脑上启用嘉立创 EDA 专业版的 CLI，确认 `lceda-pro doctor` 能连接客户端。需要时用环境变量 `EDA_CLI` 指定 lceda-pro.exe 的完整路径。为 PinBridge 扩展手动开启「外部交互」权限。
2. Windows 完整包已含 Node.js，运行 `Start-Agent.cmd` 并保持窗口打开。源码用户可安装 Node.js 22.2 或更高版本，在项目根目录执行 `node src/extension-agent.js`。运行时会生成临时配对码，粘贴到面板即可。勿分享该码、密钥或带有敏感信息的分析报告。
3. 使用「AI Agent · Codex」需安装支持结构化输出的 Codex CLI，使用自己的账号登录，以 `codex login status` 确认。使用「AI Agent · 兼容 API」则在启动服务之前设置 `PB_BASE_URL`、`PB_MODEL` 和服务需要的 `PB_API_KEY`。API 模式未计入本次真实模型记录。若只需本地规则和真实 EDA 回读，选择「本机 Agent · 仅规则与 DRC」。
4. 选择内置示例，在 AI 模式输入「只找六针 SPI 接口。请优先核对片选、时钟和数据线，保留现有两块板。」确认同意发送摘要，点击分析。预期选中 P2 → J9，左侧 1 至 6 分别对应右侧 **2、1、4、3、6、5**。请按表核对电源和地也交换了位置。无法定位时补充位号或从候选列表手动选择。
5. 确认目标后点击「生成并执行 EDA 回读与 DRC」。预期显示 **6/6** 且 DRC 通过。保存 ZIP，完整解压后打开 `adapter/PinBridge.eprj3`，保留 sch 子目录。也可导出 JSON 核查模型依据、目标和每条路径。工程保存在服务工作目录的 `runs` 下。按 Ctrl+C 退出服务。

## 给其他 Agent 调用

在已安装扩展的 EDA 原理图会话内，可通过编辑器脚本或 CLI 调用两个工具。示例使用 PowerShell，将 `$id` 设为当前原理图的会话编号，可通过 `lceda-pro session list` 查看。

```powershell
lceda-pro invoke --session $id --code 'return await external.pinbridge.inspect()'
lceda-pro invoke --session $id --code 'return await external.pinbridge.open()'
```

`inspect()` 在本地返回页数、源图 DRC、器件数、连接器位号及针数、图内配对和冲突。用公开主板示例应读到 J1 8 针、P2 6 针、CN3 2 针和两组冲突。`open()` 打开同一个扩展面板。两个工具均不自动调用模型、写入或上传图纸。

## 数据范围和限制

- 本机服务只监听 127.0.0.1 随机端口，每次启动更换配对码。配对分析传输完整网表到本机服务。仅在选择 AI 且勾选确认后，通过配置的模型发送目标和器件、封装、针号、引脚名、网络摘要。请先核实有权分享相关数据。扩展包不包含模型凭据。
- 本地规则阻止源图 DRC 失败、同分、共用网络、冲突、针数不等和仅凭 AI 猜测的针脚。切换候选会清空先前下载结果。重新分析或等待超过 15 分钟后，旧任务不能用于生成。无法连接时检查服务、配对码与外部交互权限。遇到模型错误会明确提示。
- 仅支持 2–40 针等针数、功能唯一的无源映射，通用 2.54 mm 单排针，一一对应线缆。模板复核和原理图 DRC 都不能证明机械适配、供电方向、逻辑电平或实板通信安全。没有生成 PCB。
- 本次在 EDA 独立离线会话验证安装、扩展注册、inspect 和 open。面板交互另用浏览器测试环境接入本机服务，使用公开网表、真实 Codex 和真实 EDA CLI 验证。未在交互式编辑器中手动点完外部交互授权和系统保存弹窗。视频中的浏览器测试环境为所需的编辑器接口提供了适配。

## 从源码构建及核验

```sh
node tools/build-extension.js
node --test test/extension.test.js
node src/verify.js evidence/extension/agent.json evidence/extension/adapter.enet
```

预期在 dist 得到 .eext，扩展测试通过，留存网表复核返回 `ok: true` 与六条通过路径。此命令不重跑 DRC。真实检查结果见 [分析报告](https://github.com/fngjuny/PinBridge/blob/main/evidence/extension/agent.json)。Windows 完整包构建使用 PowerShell 7 和官方 Node.js v26.15.0 Windows x64 压缩包中原始 node.exe、LICENSE，输出文件须尚不存在。

```powershell
./tools/build-agent.ps1 -Runtime ./node.exe -License ./LICENSE-node
```

[官方扩展 SDK](https://github.com/easyeda/easyeda-api-sdk) · [内联窗口](https://prodocs.lceda.cn/cn/api/guide/inline-frame.html) · [扩展接口注册](https://prodocs.lceda.cn/cn/api/reference/pro-api.sys_externalapi.register.html)
