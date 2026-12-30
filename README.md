# PinBridge 对针 · 嘉立创 EDA 扩展与跨板接线 AI Agent

#嘉立创EDA AI生态热身赛

[![Windows 与 Linux 回归](https://github.com/fngjuny/PinBridge/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/fngjuny/PinBridge/actions/workflows/ci.yml) · [更新记录](CHANGELOG.md)

**当前源码与 EDA 扩展版本为 0.7.0**（预览标签 `v0.7.0-eda`）。单独的 Windows 桌面 EXE 仍为 0.5.0，未附正式签名。

**[▶ 多模型配置与 AI Agent 引脚检查 · 01:46](https://fngjuny.github.io/PinBridge/demo/?v=agent)** · [完整参赛演示 · 04:02](https://fngjuny.github.io/PinBridge/demo/) · [视频简介与章节](docs/视频简介.md) · [目标验收表](docs/验收.md) · [从源码试跑](#从源码试跑) · [分案例命令和预期](#可运行案例与预期结果) · [开发记录](https://github.com/fngjuny/PinBridge/commits/main/)

**[下载 0.7.0 多模型版 · EDA 扩展 + Windows Agent](https://github.com/fngjuny/PinBridge/releases/download/v0.7.0-eda/PinBridge-Agent-Windows-x64.zip)** · [单独下载 .eext](https://github.com/fngjuny/PinBridge/releases/download/v0.7.0-eda/PinBridge-0.7.0.eext) · [安装与权限说明](docs/extension.md) · [Agent 实测报告](evidence/extension/agent.json)

## 0.7.0 · 在 EDA 里选择模型

从 0.6.x 升级时，请同时更新扩展和本机 Agent。完整解压 Windows 包，导入 `PinBridge-0.7.0.eext`，关闭旧版服务并运行新版 `Start-Agent.cmd`。在原理图的「PinBridge 对针」中点击右上角「模型设置」，粘贴配对码。

选择服务商后，填写密钥，获取模型列表或手动填写模型 ID。点击「测试连接」验证 JSON 输出，再点「保存并使用」。Windows 按当前用户加密保存多套配置。连接测试仅发送固定短消息，不读取图纸。

[模型配置说明](docs/extension.md#在扩展里配置模型) · [版本说明](https://github.com/fngjuny/PinBridge/releases/tag/v0.7.0-eda) · [下载 SHA-256 校验清单](https://github.com/fngjuny/PinBridge/releases/download/v0.7.0-eda/SHA256SUMS-Agent.txt)

<details>
<summary>查看多模型配置界面（本机模拟服务）</summary>

![PinBridge 模型设置，展示已保存模型、服务地址、密钥、模型列表和连接测试](docs/model-settings.png)

</details>

## 核心演示 · 从一句话到六针转接图

> 两块板都保留，只找六针 SPI，优先核对片选、时钟和数据线。

在嘉立创 EDA 原理图菜单打开「PinBridge 对针」。从当前主板和第二块板网表找到 6 个接口、9 组候选。Codex 依据同网器件脚选出 **P2 → J9**，本地程序核对左右针号。片选和时钟要换序，**电源和地也对调了**。确认后生成独立工程，实测 EDA 网表回读 **6/6** 且原理图 DRC 通过。切换到有 5 V 与 3.3 V 冲突的 CN3 → P10 时禁止生成。

- 直接在 EDA 中使用，导入扩展后可选「内置示例」离线试用。AI 和实时回读需运行包内 `Start-Agent.cmd` 并配对，模型使用自己的账号。
- 其他 Agent 可调用 `external.pinbridge.inspect()` 读取当前图的连接器与冲突，或用 `external.pinbridge.open()` 打开面板。查看 [EDA 会话返回值](evidence/extension/inspect.json) 和 [六针转接原理图](evidence/extension/preview.png)。
- 开头的扩展面板在浏览器测试环境中录制，使用公开示例、真实 Codex 和嘉立创 EDA 回读。编辑器内的安装、接口调用和面板打开另行验证。 支持 2–40 针等针数唯一映射。不能依据通过 DRC 直接判定可以上电。

## 其他使用入口

两块板都已打样，手上的线能直接用吗？PinBridge 沿网表核对针脚，结合用户能否改线的要求，给出直连、换线或转接原理图。供电冲突时拦截，缺少关键参数时先追问。

**[下载 PinBridge.exe 桌面版](https://github.com/fngjuny/PinBridge/releases/download/v0.5.0/PinBridge.exe)**　·　**[直接打开网页版](https://fngjuny.github.io/PinBridge/)**　·　[下载命令行与浏览器工作台 ZIP](https://github.com/fngjuny/PinBridge/releases/download/v0.5.0/PinBridge-Windows-x64.zip)　·　[下载离线 HTML](https://github.com/fngjuny/PinBridge/releases/download/v0.5.0/PinBridge.html)

|使用方式|怎么开始|可以做什么|
|---|---|---|
|手机或电脑浏览器|点开网页，选 B 体验换线，选 M 自定义自己的四针接口|在浏览器中进行规则判断和模板复核，下载报告及转接原理图。输入不上传。|
|离线 HTML|下载 PinBridge.html，用浏览器打开|断网可用，功能与网页版相同。|
|Windows 10/11 x64 桌面版|双击 PinBridge.exe|独立窗口，默认离线规则。可选 AI 和本机 EDA，内置 Node.js。|
|Windows ZIP|完整解压 ZIP，双击 Start-PinBridge.cmd，保留启动窗口|默认使用离线规则。可选用自己的模型账号和本机 EDA 客户端读取工程、执行 DRC。无需单独安装 Node.js。|

网页版和离线 HTML 不调用 AI。蓝色提示标明已保存的实测记录。Windows 用户可直接打开压缩包内的 PinBridge.html 手填针号。使用 AI 或真实 EDA 工程时，再按下方说明配置完整工作台。

## 许可与发布

PinBridge 自有代码采用 [MIT 许可](LICENSE)，署名 fngjuny。原理图模板的许可见 [NOTICE](examples/NOTICE.txt)。Node.js 和 WebView2 组件附带各自的许可文件。

[Code signing policy](docs/signing.md) · [构建与校验](tools/build-release.ps1)


## Windows 桌面版

1. 下载单个 `PinBridge.exe`，双击即可。首次启动会在 `%LOCALAPPDATA%\PinBridge` 准备组件，后续启动会复用并校验它们。无需管理员权限。运行环境为 Windows x64、.NET Framework 4.8 和 [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。
2. 默认进入「整图匹配」。用双板示例开始识别，选择 J1 → CN8，点击「生成转接原理图」。可切换到「四针检查」。打开自己的 .eprj3 和调用 DRC 需另行配置嘉立创 EDA，实时 AI 需自己的模型账号。
3. 顶部「工程目录」打开 `%LOCALAPPDATA%\PinBridge\runs`，按运行编号找到 `adapter/PinBridge.eprj3`。「下载目录」打开 `%LOCALAPPDATA%\PinBridge\exports`，保存导出的 ZIP 和报告。关闭窗口会停止本地服务，请等生成完成再退出。升级替换 EXE 时工程独立保留。
4. 桌面版未附加代码签名。下载后可运行 `Get-FileHash .\PinBridge.exe` 与同一版本的 SHA256SUMS.txt 核对。如需命令行操作，请用 ZIP 版。

构建桌面版使用 [WebView2 SDK 1.0.3405.78](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.3405.78)、官方 Node.js v26.15.0 Windows x64 压缩包中的 node.exe 与 LICENSE。在 Windows 的源码仓库根目录执行以下命令。脚本校验依赖，打包运行组件及许可，输出 `dist/PinBridge.exe`。

```powershell
.\tools\build-desktop.ps1 -Runtime .\node.exe -License .\LICENSE -WebViewSDK .\microsoft.web.webview2.1.0.3405.78.nupkg
```

## 多针转接原理图

1. [打开整图匹配](https://fngjuny.github.io/PinBridge/?v=040#scan)，保留「双板示例」，点击「开始识别与匹配」。也可以导入自己的 .enet 网表，Windows 工作台还可直接读取 .eprj3。
2. 选择 J1 → CN8（8 针）或者 P2 → J9（6 针）。检查功能、针号与方向，点击「生成转接原理图」。Windows 版可选嘉立创 EDA 网表回读与 DRC。浏览器仅检查模板端点。
3. 下载并完整解压 ZIP，用嘉立创 EDA 专业版打开 `adapter/PinBridge.eprj3`，保留同目录下的 sch 文件夹。原工程不会改动。`routes.json` 记录原接口位号、针脚、网络、转接板针号和目标针脚。

两端各 **2–40 针**、针数相同、至少有一条可区分的信号且每条路径都唯一时才生成。支持 UART 收发交叉和 DATA0、GPIO1 等编号信号。同分候选、重复地线、NC、无法确认的功能、仅由 AI 推断的引脚、供电电压未知或冲突等情形会列出原因，保留人工复核。

转接图采用两个通用 2.54 mm 单排针。按两侧原脚号自然排序，分别映射到 J1、J2 的 1 至 N 脚。例如 8 针样例把 J1.3 的 SDA 接到 J2.4，J1.5 的 TX 接到 J2.6 的 RX。两侧假定按对应顺序接入，不复刻原连接器封装。请按实物核对插接方向、供电方向、信号电平和复用。原理图检查无法验证这些条件。

[8 针原理图预览](evidence/multi/8pin/preview.png) · [6 针原理图预览](evidence/multi/6pin/preview.png) · [复核记录](evidence/multi) · [断线测试](evidence/multi/8pin/fault.json)

```sh
node src/generate.js evidence/scan.json J1 CN8 --live
node src/generate.js evidence/scan.json P2 J9
node src/verify.js evidence/multi/8pin/routes.json evidence/multi/8pin/adapter.enet
```

加 `--live` 调用嘉立创 EDA。复查改动时，可将最后一个实参换成修改后的 .eprj3 文件，保留原始 routes.json 作为基准。预置模板已随项目提供，重建时执行 `node tools/build-headers.js <easyeda-eprj3-skill 的 scripts/build.js 路径>`。

## 整图匹配

[打开整图匹配](https://fngjuny.github.io/PinBridge/#scan) · [查看实际 AI 报告](evidence/scan.json)

**从原理图直接识别连接器**　Windows 版打开「整图匹配」，选择「选择两份 .eprj3 工程」和「Codex · AI 识别」。点击「开始 AI 识别」后，依次在系统文件窗口中选择两份本地工程的 .eprj3 文件。只分析同图的接口时选一份。请先保存图页，保留工程文件夹结构，并配置下文所列的 EDA CLI 和模型。兼容 API 也可选，尚未做第二家模型实测。

**无需安装的用法**　网页版可直接体验两块示例板、回看 AI 实测，或选择「导入整图网表」一次选取一份或两份 JLCEDA 格式 .enet。规则在浏览器本地执行。自行打开网页时无法读取电脑里的原始 .eprj3 或调用桌面 AI。已有网表也可以导入 Windows 版再选择 AI 识别。

1. 每个输入支持一个原理图、多个图页。程序在独立的完全离线 EDA 会话中打开副本，等待所有图页同步，做原理图 DRC 并导出网表。以导出的器件清单为准，不处理 PDF、截图、PCB 或缺失图页的工程。单图比较不同连接器，双图比较板间的每一对。
2. 根据位号、器件名称、封装、网络名与同网器件引脚追踪功能。AI 模式将**全图器件和网络摘要**发送给所选模型，包括位号、器件名称、封装、引脚名称、脚号、网名。只在获准发送时使用。网表中的文本按数据处理。模型仅可对现有元件、针脚给出推断和接口建议，不能添加不存在的针脚。
3. 逐针对照表按功能比较 I²C、UART、SPI、SWD、供电与常见信号。UART 收发按 TX 与 RX 对应。重复 GND、未知针脚、标注矛盾或同分候选保留人工确认。数字表示已对应针数与两端较大的有效针数，NC 不计。功能对应不保证电气或机械兼容，务必核实电源方向、允许电平、主从关系和接口朝向。
4. 选择候选查看对照表，展开下方接口查看引脚和同网器件，点击「下载报告」保存 JSON。未收录的非常规命名可能漏检，元件复用功能与多单元同位号需人工确认。支持不同针数，不限制为 4 针。针数不同的候选仅展示逐针对照。

**复现实测**　根目录下执行以下命令。在解压的 Windows 免安装包内，将 node 替换为 `.\runtime\node.exe`。

```sh
node src/scan.js --engine codex examples/mainboard/mainboard.eprj3 examples/expansion/expansion.eprj3
node src/scan.js --engine rules examples/mainboard/mainboard.enet examples/expansion/expansion.enet
node src/scan.js --engine rules examples/mainboard/mainboard.enet
```

两份演示图均为专用接口示例，共 12 个器件，含 6 个连接器。实测回读后两图 DRC 均通过。九组跨板比较中，J1 与 CN8 对应 8/8，P2 与 J9 对应 6/6。CN3 的 5 V 与 P10 的 3.3 V 标注冲突。第三条单图命令比较 3 组。命令行输出在 runs 下。网页导入上限合计 20 MB。单次 AI 摘要预算 16 万字符，候选不超过 1 万组，另有端点总量保护。过大的工程请拆分。完整模型回放见 evidence/scan.json。

![整图接口识别实测](docs/scan.png)

## 四针互连与转接原理图

**主控和传感器都打样了，手里的直通线能用吗？** 在示例 B 中，主控的 IO_A 和 IO_B 分别连到 PB7、PB6。按直通线插接，SDA 会接到 SCL。对针沿网表找到器件脚号，给出 **3→4、4→3** 的换线表。如果两端已灌胶，Agent 可单独生成转接原理图，调用嘉立创 EDA 回读连接，并用故意断开的副本检查能否发现故障。

[下载演示 MP4](https://raw.githubusercontent.com/fngjuny/PinBridge/main/docs/demo.mp4) · [目标验收表](docs/验收.md) · [七组实测记录](evidence/suite.json) · [转接原理图](evidence/C/preview.png)

![案例 C 的真实运行界面，转接方案四条路径通过并拦截副本断线](docs/workbench.png)

## 从源码试跑

安装 [Node.js](https://nodejs.org/) 22.2 或以上版本（本次使用 26.15.0）。[下载源码 ZIP](https://github.com/fngjuny/PinBridge/archive/refs/heads/main.zip) 后完整解压，在含有 package.json 的目录运行下列命令。项目仅使用 Node.js 自带模块，无需安装 npm 包。

```sh
node --version
node tools/review.js
```

预期最后显示 **8/8 通过**。前五项实际运行案例 A–E，第六项验证故障网表能否被拦截，最后两项复核 6 针及 8 针网表。命令打印本次 `runs/review-*` 报告目录，失败会返回非零退出码。离线验收无需 AI 账号或本机 EDA。需要重新调用 Agent 和运行原理图 DRC 时，见[真实环境配置](#真实-agent-与-eda-环境)。

如需执行全部单元测试并打开交互工作台，继续运行下列命令。

```sh
node --test
node src/server.js
```

打开 http://127.0.0.1:4177 。Windows 也可双击 **Start-PinBridge.cmd**，窗口保留期间可使用工作台，按 Ctrl+C 停止。

**直接查看实测结果**　点击「查看案例 C 实测记录」即可回看已保存的 Codex 计划与嘉立创 EDA 结果。蓝色提示表示本次未调用模型、未重新读取工程。当前工作台还可下载完整转接工程 ZIP。请完整解压后再打开 adapter/PinBridge.eprj3，保留同目录下的 sch 文件夹。

1. 首先选 **B 允许换线**，将决策方式切为 **离线规则**，保持实时读取关闭，点击检查。切换「现有线序」和「换线后」，红色虚线标记错接。将鼠标移到表格某一行，或按 Tab 聚焦，查看单条路径。点击「填入建议线序」，确认 `1 2 4 3` 后再次检查，应可沿用线缆。填入只更新输入框，不会自动发起模型请求。
2. 切到 **C 锁定线缆**，保留断线测试。结果中的工程位置指向新建的文件夹，连同 sch 子目录一起保留。离线模式使用已导出的网表和固定模板，结果标明未运行 DRC。
3. 配好下面的两个客户端后，选择 **Codex · AI Agent**，勾选实时读取，再检查 C。查看模型结论、逐针证据、运行记录、回读网表和原理图。实时任务可能需要数分钟。

### 怎么看错接提示

- 图中数字为连接器针号。「现有线序」展示原线缆到达的模块端点，「转接后」展示主控到模块的最终对应关系。转接板自身的输入和输出针号在表格最后一列。
- 线序允许输入 `1 2 4 3`、`1，2，4，3` 或 `1243`，四个针号各出现一次才可检查。电源或地线错位会单独标红。请核对真实线序、连接器朝向及供电资料。
- 缺少网名或不同资料对同一器件脚号给出矛盾定义时，程序会指出待核对的引脚。实际共用网名会报告对应的两个针号。资料空白无法作为判断依据。

## 真实 Agent 与 EDA 环境

本次实测为 Windows、Node.js 26.15.0、嘉立创 EDA 专业版 4.1.140、OpenAI Codex CLI v0.180.0-alpha.5.1。七条模型记录均由本机 CLI 回报为 `gpt-6.3-astra`。这是运行时标识，其他账号或版本可能提供不同模型。复测可使用当前账号可用的模型，保留报告中的实际名称。

- 按[嘉立创 EDA CLI 文档](https://prodocs.lceda.cn/cn/api/guide/cli.html)配置本地客户端，启用 CLI，确认能打开本地文件夹工程。运行 `lceda-pro.exe doctor`。找不到程序时，在 PowerShell 设置 `$env:EDA_CLI='D:\EDA\lceda-pro\lceda-pro.exe'`，按实际位置修改。
- 安装支持结构化输出的 Codex CLI，完成登录，用 `codex login status` 确认。可用 `PB_CODEX` 指定可执行文件完整路径，用 `PB_MODEL` 指定模型。较早 CLI 可能缺少本项目所用选项，参见 [src/model.js](src/model.js)。
- 另有 `--engine api` 可连兼容 Chat Completions 和 JSON 输出的服务。设置环境变量 `PB_BASE_URL`（例如服务的 /v1 地址）、`PB_MODEL` 及服务需要的 `PB_API_KEY`。此适配器未计入本次厂商实测。切勿把密钥写入仓库。
- 模型模式会发送文字描述及接口摘要，含位号、网名、器件和引脚证据等。使用前确认可向对应服务提供这些信息。离线规则不调用模型，也不理解自然语言，按勾选项和参数执行。调用失败时不会静默切换模式。

## 可运行案例与预期结果

在项目根目录分别执行。前五条使用快照，可在未安装 EDA 和模型的环境运行。终端显示中文结论，英文动作码见最后一行指向的 `result.json` 中的 `decision.action`。

|命令|预期|
|---|---|
|`node src/cli.js --case A --engine rules`|直连 DIRECT，1→1、2→2、3→3、4→4|
|`node src/cli.js --case B --engine rules`|调整线序 REWIRE，1→1、2→2、3→4、4→3|
|`node src/cli.js --case C --engine rules --negative`|新增转接板 ADAPTER，生成独立工程，本地模板检查通过，断开 J2.4 后报告 SDA 故障|
|`node src/cli.js --case D --engine rules`|电气冲突 BLOCK，J1.2 的 5 V 超出 J2.2 允许的 3.0–3.6 V，不提供接线方案|
|`node src/cli.js --case E --engine rules`|待确认 ASK，追问模块输入电压及依据，不生成转接工程|
|`node src/cli.js --case C --engine codex --live --negative`|模型选择转接，EDA 回读四条路径，正常图 DRC 通过，故障副本被拦截|
|`node tools/bench.js codex --live`|对 A–G 做同一轮验收，F 补充电压，G 仅靠自然语言禁止重排线缆|

完整规则回归用 `node tools/bench.js rules`。运行目录为 `runs/<编号>/`，套件汇总见 `runs/suite-<编号>/suite.json`。输出包含决策、模型输入和计划、证据、操作记录。需要转接时另存 `adapter/PinBridge.eprj3` 和图页。实时转接还导出 `adapter.enet` 和预览。断线测试只改 `broken/` 副本。单次负测如预期拦截，整次测试成功。

## 换成自己的两份工程

复制 [examples/job.json](examples/job.json)，填写经过核对的数据。可把 JSON 拖到 Windows 启动文件上，或运行以下任一命令。

```sh
node src/server.js --job examples/job.json
node src/cli.js --job examples/job.json --engine codex --live --negative
```

- 两端的 `project` 相对配置文件解析，指向单原理图的 .eprj3 文件夹工程。实时读取会复制相关项目文件到临时目录，操作独立会话。快照模式需要工程旁有同名 .enet 文件，改图后务必重新导出。
- `ref` 是连接器位号，针号须为 1–4。`sources` 给出相邻器件的位号、与网表一致的型号、脚号到功能的映射及依据。功能限 GND、VCC、SDA、SCL。模糊网名仅凭字面无法确证功能。
- `cable[i-1]` 是主控第 i 脚经过现有线缆到达的远端针号。`limits` 决定能否换线或加转接板，模型只能收紧限制。两项都允许时，可把需求改为“线缆两端已经灌胶，保留原线，用中间板处理”，观察模型选择。
- `electrical` 指定主控供电、模块受电、供电电压与模块输入范围、总线上拉与两侧逻辑容许范围，单位为 V。来源字段记录核对依据。不确定就留空，按提示补充后重查。
- 默认结果在当前目录的 runs 下。确保输出位置在两份输入工程之外，可用 `--out` 指定其他目录。私人资料请放在仓库外，或使用已忽略的 private 目录。

## 如何作出决定

1. [EDA 桥接](src/eda.js)打开临时副本，等待图页同步，检查原理图 DRC，导出 JLCEDA 网表。
2. [连接分析](src/core.js)从连接器追踪器件脚号，核对已提供的资料及电气上限，枚举 24 种排列。证据不足会追问，已知冲突直接拦截。
3. [模型规划](src/model.js)根据自然语言、现有线缆和证据提出结构化动作。执行前独立检查动作是否获准。两种改法都被禁止时返回 STOP。
4. [转接与复核](src/adapter.js)换算实际线缆后的针号，在独立模板中生成连接。实时模式回读网表，按原目标检查主控、线缆、转接件、模块的四条路径，同时要求 DRC 通过。可用 [独立复核命令](docs/验收.md)再检查编辑过的工程。

## 资料与边界

示例是便于复现的接口摘录。主控按 [ST STM32F103x8 LQFP48 引脚表](https://www.st.com/resource/en/datasheet/stm32f103c8.pdf#page=26)使用 23、24、42、43 脚，并假定 I²C1 未重映射。传感器按 [Sensirion SHTC3 表 7](https://sensirion.com/media/documents/643F9C8E/63A5A436/Datasheet_SHTC3.pdf#page=6)配置。示例模块 3.0–3.6 V 输入限制、上拉及逻辑容许范围由测试场景指定，不代表芯片完整规格或实测值。5 V 端是独立的模拟主板接口。示例工程构建所用模板的许可见 [NOTICE](examples/NOTICE.txt)。

四针转接模式仅覆盖两块板、单个四针 I²C 接口、已知一对一线序和直接相连的器件证据。资料由使用者核定，程序不自动查整本手册，不推断插接面左右方向，不跨串联器件追踪。只生成无源转接原理图。机械配合、上拉阻值、信号完整性、实板通信和 PCB 投产均需另外验证。

## 重新构建发布文件

在 Windows x64 上使用 PowerShell 7 和干净的 Git 检出目录。运行 `./tools/build-release.ps1`，脚本从 Node.js 和 NuGet 下载锁定的依赖，先校验摘要，再测试并生成桌面 EXE、免安装 ZIP、离线 HTML、6 针和 8 针样例、许可、签名政策、来源记录与校验清单。输出目录为 `dist/build-<标识>/candidate`。已有依赖时可使用本地文件。

```powershell
./tools/build-release.ps1 -NodeArchive ..\node-v26.15.0-win-x64.zip -WebViewSDK ..\microsoft.web.webview2.1.0.3405.78.nupkg
```

复查本地候选包时，在与构建提交一致的源码目录内运行 `./tools/verify-candidate.ps1 -Folder <解压目录> -Revision (git rev-parse HEAD)`。核对提交号、产品版本及文件摘要。校验清单本身无法证明发布者身份。脚本不上传文件、不调用签名服务，也不会创建 GitHub Release。

### 单独构建


- `node tools/build-web.js` 生成 dist/index.html。发布的 HTML 只含前端、共享规则、模板和公开示例，不读取 runs 或任何账号配置。
- Windows x64 发行包使用 [Node.js v26.15.0 Windows x64 官方压缩包](https://nodejs.org/dist/v26.15.0/node-v26.15.0-win-x64.zip) 内的 node.exe 和 LICENSE。先生成网页，再从 Git 工作目录运行 `./tools/build-windows.ps1 -Runtime 路径/node.exe -License 路径/LICENSE`。脚本检查散列值及签名，输出到 dist 目录。输出文件需为新文件。
