# PinBridge 对针 · EDA 扩展与本机 AI Agent

#嘉立创EDA AI生态热身赛

已有主控板和扩展板，只想找六针 SPI，怎么从多组接口里选对两端？扩展读取当前原理图，Agent 按中文目标找到候选。程序再从原始网表核对实际引脚、收发方向、电压标注和唯一性。用户确认后才生成独立转接图，原工程保留。AI 给出的解释和程序核对的结果分开显示。

## 0.9.0 原封装与复核边界

- 在 EDA 中选「当前原理图」，从工程库按封装 UUID 读取原图元。跨板可附同版本 `.epcb2`，和对应的 `.enet` 一起选择。只有网表或使用网页样例时采用通用排针。原封装模式下，缺一端、同编号内容不一致或焊盘不合要求会停止生成。
- 选择一对接口，查看排针、排母、磁吸或 FPC / FFC 类型、焊盘和 1 脚。类型根据名称识别，封装按编号绑定。支持 2–40 个连续编号、正交、单排、中心距至少 15 mil 的顶层或通孔焊盘。带固定脚、多排、共用地或未接脚的接口可能只支持检查。原理图使用通用转接符号。复用原板封装并不能确定对插料号。
- 独立标注的 IO18、IO_18、GPIO18 会归为同一编号。带板名的网络不自动去掉前缀。源图错误、短接或悬空警告、未知警告、DRC 失败却无明细都会阻止生成，即使未定位到目标。仅有 ATTRMATCHCODE 属性警告时可生成复核板。供电电压缺失时，仅允许已执行源图 DRC、同一原理图内、已有同名网络逐针唯一对应且无其他冲突的复核板。PinBridge 为复核板标记 TEST ONLY 并阻止 Gerber 导出。
- 生成后在扩展切换顶层、底层及网络。预览只表示焊盘与布线，未检查外壳、插拔空间、翻面和防呆。复核板不得投产或上电。离线模式没有执行 EDA DRC。请使用同版 Agent 回读工程。
- 配对时本机 Agent 会接收网表、源图检查明细和封装。扫描报告、ZIP 和工程可能含原封装图元与工程元数据，分享前请核实授权。模型输入不含封装源文件。

## 安装

**从旧版升级时需要同时更新扩展和 Agent。** 关闭旧的 Agent 启动窗口，再运行新包中的 `Start-Agent.cmd`。启动窗口应显示 0.9.1。已更新扩展时，直接从下一节开始。

1. 完整解压 Windows 包到可写目录。在嘉立创 EDA 专业版桌面客户端的「扩展管理器」中点「导入扩展」，选择包内的 `PinBridge-0.9.1.eext` 并启用。本次按专业版 4.1.140 验证。
2. 打开原理图页，从「高级」下找到「PinBridge 对针 → 引脚匹配与 AI Agent」。如勾选了顶部菜单显示，请直接在顶栏查找。菜单未刷新时重新打开编辑器窗口。
3. 先选「内置示例」和「本地规则」，点击「读取并分析」。应有 6 个接口、9 组候选。选 J1 → CN8，生成后应显示 8/8，可保存 ZIP。选 CN3 → P10，5 V 和 3.3 V 标注冲突，禁止生成。此模式无须账号、配对或外部交互权限。
4. 检查自己的图时可选「当前原理图」做图内比较。跨板请选择「当前图 + 另一板网表」，导入另一块板从嘉立创 EDA 导出的 JLCEDA 格式 .enet。也可直接导入一至两份网表。扩展以当前图页所属的原理图为范围，读取同属图页，不合并其他版本。无法识别所属原理图时会停止。需要跨版本核对时切换图纸重新扫描。读取会打开图页并回到原图页，执行源图 DRC，不写入或关闭原图。导入文件只检查网表。

## 连接本机 Agent

1. 在同一台电脑上启用嘉立创 EDA 专业版的 CLI，确认 `lceda-pro doctor` 能连接客户端。需要时用环境变量 `EDA_CLI` 指定 lceda-pro.exe 的完整路径。为 PinBridge 扩展手动开启「外部交互」权限。
2. Windows 完整包已含 Node.js，运行 `Start-Agent.cmd` 并保持窗口打开。源码用户可安装 Node.js 22.2 或更高版本，在项目根目录执行 `node src/extension-agent.js`。运行时会生成临时配对码，粘贴到面板即可。勿分享该码、密钥或带有敏感信息的分析报告。
3. 使用「AI Agent · Codex」需安装支持结构化输出的 Codex CLI，使用自己的账号登录，以 `codex login status` 确认。自选模型请在右上角打开「模型设置」。原有环境变量 PB_BASE_URL、PB_MODEL 和 PB_API_KEY 仍可在「兼容 API · 环境变量」模式使用。若只需本地规则和真实 EDA 回读，选择「本机 Agent · 仅规则与 DRC」。
4. 选择内置示例，在 AI 模式输入「只找六针 SPI 接口。请优先核对片选、时钟和数据线，保留现有两块板。」确认同意发送摘要，点击分析。预期选中 P2 → J9，左侧 1 至 6 分别对应右侧 **2、1、4、3、6、5**。请按表核对电源和地也交换了位置。无法定位时补充位号或从候选列表手动选择。
5. 确认目标后点击「生成原理图与 PCB 并执行 DRC」。预期显示 **6/6** 且 DRC 通过。保存 ZIP，完整解压后打开 `adapter/PinBridge.eprj3`，保留 sch 和 pcb 子目录。打开同级验收页 `board-check.html` 可做故障演练或逐对录入测量值。详见 [PCB 验收教程](https://github.com/fngjuny/PinBridge/blob/main/docs/pcb.md)。也可导出 JSON 核查模型依据、目标和每条路径。工程保存在服务工作目录的 `runs` 下。按 Ctrl+C 退出服务。

## 在扩展里配置模型

1. 运行新版 Start-Agent.cmd，点击面板右上角「模型设置」，把配对码粘贴到弹窗，点击「连接并读取配置」。配对码与厂商 API 密钥是两种不同的凭据。
2. 选服务商。提供 DeepSeek、通义千问（北京）、OpenAI、智谱 GLM、豆包（火山方舟）、Gemini 和 Ollama 的地址预设。其他地区、网关或本机服务请选择「自定义 · OpenAI 兼容」。基础地址需包含所需版本路径，程序拼接 /models 或 /chat/completions。远端须使用 HTTPS。
3. 输入自己的密钥，点「获取模型列表」选择支持对话和 JSON 输出的模型。若服务未实现列表接口，直接在「模型 ID」填写控制台的模型或接入点 ID。Ollama 默认使用本机 11434 端口，无鉴权可留空。自定义地址和模型名中不要放入密钥。
4. 点击「测试连接」。程序发送固定测试消息，检查能否返回指定 JSON 对象，可能产生少量费用。此操作不读取图纸。若服务不支持 response_format 参数，取消「请求 JSON 模式」后重试。模型仍需输出有效 JSON。
5. 点「保存并使用」，切换到「AI Agent · 自选模型」。建议先用内置示例测试六针 SPI，再决定是否向该服务发送实际工程摘要。切换模型后需要重新确认发送范围。
6. 再次配对时打开「模型设置」，选择左侧配置并点「使用此模型」。点「添加模型」可以另存多套。取消「使用已有密钥」可更换密钥。服务地址变化后必须重新输入密钥。删除配置需二次点击确认。

Windows 使用当前账户的 DPAPI 加密配置库，位置为 `%LOCALAPPDATA%\PinBridge\models-v1.dpapi`。密钥不会返回配置列表，工程和分析报告也不包含配置库。请勿分享配对码或密钥。其他操作系统仅在本次 Agent 进程中保存配置。配置库不会自动导入环境变量里的密钥。

**测试边界**　连接测试通过说明该模型接受了测试请求，不能保证它能解析全部工程。模型设置使用本机模拟 API 与虚拟凭据做自动化测试，未逐一调用云厂商付费接口。预设使用 OpenAI 兼容 Chat Completions 协议，不能直接调用仅支持其他协议的服务。

## 给其他 Agent 调用

在已安装扩展的 EDA 原理图会话内，可通过编辑器脚本或 CLI 调用两个工具。示例使用 PowerShell，将 `$id` 设为当前原理图的会话编号，可通过 `lceda-pro session list` 查看。

```powershell
lceda-pro invoke --session $id --code 'return await external.pinbridge.inspect()'
lceda-pro invoke --session $id --code 'return await external.pinbridge.open()'
```

`inspect()` 在本地返回页数、源图 DRC、器件数、连接器位号及针数、图内配对和冲突。用公开主板示例应读到 J1 8 针、P2 6 针、CN3 2 针和两组冲突。`open()` 打开同一个扩展面板。两个工具均不自动调用模型、写入或上传图纸。

## 数据范围和限制

- 本机服务只监听 127.0.0.1 随机端口，每次启动更换配对码。配对分析传输网表、源图 DRC 明细及封装到本机服务。仅在选择 AI 且勾选确认后，通过配置的模型发送目标和器件、封装、针号、引脚名、网络摘要。请先核实有权分享相关数据。扩展包不包含模型凭据。
- 本地规则阻止源图错误或阻断警告、同分、共用网络、冲突、针数不等和仅凭 AI 猜测的针脚。切换候选会清空先前下载结果。重新分析或等待超过 15 分钟后，旧任务不能用于生成。无法连接时检查服务、配对码与外部交互权限。遇到模型错误会明确提示。
- 仅支持 2–40 针等针数、功能唯一的无源映射，通用 2.54 mm 单排针，一一对应线缆。模板复核、原理图和 PCB DRC 都不能证明机械适配、供电方向、逻辑电平或实板通信安全。实板尚未测试。
- 本次在 EDA 独立离线会话验证安装、扩展注册、inspect 和 open。面板交互另用浏览器测试环境接入本机服务，使用公开网表、真实 Codex 和真实 EDA CLI 验证。未在交互式编辑器中手动点完外部交互授权和系统保存弹窗。视频中的浏览器测试环境为所需的编辑器接口提供了适配。

## 从源码构建及核验

```sh
node tools/build-extension.js
node --test test/extension.test.js test/models.test.js
node src/verify.js evidence/extension/agent.json evidence/extension/adapter.enet
```

Windows 下可先在 PowerShell 设置 `$env:PB_TEST_DPAPI='1'`，同时验证临时配置库的加密、重启恢复和删除。预期在 dist 得到 .eext，扩展测试通过，留存网表复核返回 `ok: true` 与六条通过路径。此命令不重跑 DRC。真实检查结果见 [分析报告](https://github.com/fngjuny/PinBridge/blob/main/evidence/extension/agent.json)。Windows 完整包构建使用 PowerShell 7 和官方 Node.js v26.15.0 Windows x64 压缩包中原始 node.exe、LICENSE，输出文件须尚不存在。

```powershell
./tools/build-agent.ps1 -Runtime ./node.exe -License ./LICENSE-node
```

[官方扩展 SDK](https://github.com/easyeda/easyeda-api-sdk) · [内联窗口](https://prodocs.lceda.cn/cn/api/guide/inline-frame.html) · [扩展接口注册](https://prodocs.lceda.cn/cn/api/reference/pro-api.sys_externalapi.register.html)
