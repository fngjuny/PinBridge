# 模型兼容矩阵

## 0.10.0 扩展面板补录

[观看双模型演示](https://fngjuny.github.io/PinBridge/demo/?v=dual) · [本次面板记录](../evidence/models/0.10.0/panel-video.json)

Codex 取自 0.10.0 既有实测，Qwen3-4B-Instruct-2507 为本次本地复测。两段使用相同公开样例，提问措辞略有差异。浏览器测试环境操作真实扩展面板，按操作截屏剪辑并缩短等待，中文合成配音。嘉立创 EDA 专业版执行工程回读与 DRC，未做实板测试。

本地 Qwen3 首次连接测试成功，扫描却返回了 J1.3 → J9.4 这样的引脚编号，面板未自动选中接口。重启本地推理服务，保留相同输入复扫后选中 P2 → J9。模型输出有波动，重启不能保证解决问题，请逐针核对。

本次补录使用下方多轮测试的 policy.jinja。以下同输入对照及命令行测试保留原记录。

## 0.10.0 模型对照

[原始记录和核验脚本](../evidence/models/0.10.0) · [本版复现方法](#复现方法)

两家模型使用相同代码、输入网表、中文目标和本地验收条件。应用使用完整摘要模式，未启用仅选候选。推理端各自使用适配的输出格式。计入的是 OpenAI 和 Qwen 两家，llama.cpp 是推理工具，Unsloth 提供量化文件。

|模型与配置|目标、针序与冲突|独立转接工程|结果|
|---|---|---|---|
|OpenAI gpt-6.3-astra · Codex CLI v0.180.0-alpha.5.1|P2 → J9，2 1 4 3 6 5，BLOCK|6/6，原理图与 PCB DRC 通过|[通过](../evidence/models/0.10.0/codex.json)|
|Qwen3-4B-Instruct-2507 · 本地 Q4_K_M，使用字段模板|同上|6/6，原理图与 PCB DRC 通过|[通过](../evidence/models/0.10.0/qwen3.json)|
|同一 Qwen3 权重，默认模板|本机 CPU 在 100 秒内未返回完整结果|未进入建板|[超时](../evidence/models/0.10.0/qwen3-default.json)|
|Qwen2.5-1.5B-Instruct · 本地 Q4_K_M，默认模板|目标接口或理由缺失，未通过结构校验|未执行 EDA|[未通过](../evidence/models/0.10.0/qwen25.json)|

Qwen3 测试通过本机 Chat Completions 服务进行，不能据此认定通义千问云端已验证。与 Codex 原生结构化输出不同，本版兼容 API 请求只指定 JSON 对象。为减少重复输出和错误字段，本机服务加载 [schema.jinja](../evidence/models/0.10.0/schema.jinja)，补充 `src/scan.js` 声明的字段、类型和简洁输出要求。模板不包含测试位号、目标针序或验收结论。保留应用的 100 秒请求超时和全部原校验。早期 1.5B 在几种字段说明下也曾选错目标，未纳入通过数。

## 0.10.0 同版实测环境

两份输入均为仓库公开示例 `examples/mainboard/mainboard.enet` 与 `examples/expansion/expansion.enet`。用 [4646c84](https://github.com/fngjuny/PinBridge/commit/4646c84424488baf6a115efe46bfcd074efba51a) 测试。与 [0.10.0 标签](https://github.com/fngjuny/PinBridge/releases/tag/v0.10.0-eda) 之间只有说明文档变化。运行记录中的 samples 字段列出原始网表的 SHA-256。公开的测试脚本和记录随本次文档提交补充，复跑时 build 为本地实际提交号。

Windows x64、Node.js 26.15.0、嘉立创 EDA 专业版 4.1.140。真实回读需要本机安装并启用 CLI。公开输入已有网表，源板未在该命令中重新执行 DRC。模型负责读取整图摘要、给出目标，软件根据原始网络复算映射、拦截电压冲突、生成独立工程并调用 EDA。通过条件为目标 P2 → J9、右侧针序 2 1 4 3 6 5、CN3 → P10 被拦截、回读 6/6、12 个焊盘、18 段铜线及两项 DRC 均通过。该单样例结果不代表任意电路和任意模型均可复现。

### 复现方法

在最新源码根目录使用 PowerShell。已保存的记录可直接离线核对。实时验证 Codex 需已登录，可能消耗额度。

```powershell
node evidence/models/0.10.0/verify.cjs
node tools/prove-agent.js codex --live
```

第二家使用 Qwen 团队的 [Qwen3-4B-Instruct-2507](https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507)，本地加载 [Unsloth Q4_K_M 量化文件](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/blob/a06e946bb6b655725eafa393f4a9745d460374c9/Qwen3-4B-Instruct-2507-Q4_K_M.gguf)。推理服务为 [llama.cpp b13815](https://github.com/ggml-org/llama.cpp/releases/tag/b13815) Windows CPU x64 版。权重 2,497,281,120 字节，SHA-256 为 `3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597`。权重和推理程序另行下载，不包含在仓库或 Windows 完整包中。

第一个终端将两个文件路径改为本机实际位置。使用回环地址，演示结束按 Ctrl+C 退出。

```powershell
$server = 'D:\models\llama\llama-server.exe'
$weights = 'D:\models\Qwen3-4B-Instruct-2507-Q4_K_M.gguf'
(Get-FileHash $weights -Algorithm SHA256).Hash
& $server -m $weights --host 127.0.0.1 --port 8080 --no-webui --parallel 1 -c 8192 -t 6 --seed 42 --temp 0 --alias Qwen3-4B-Instruct-2507-Q4_K_M --chat-template-file evidence/models/0.10.0/schema.jinja
```

第二个终端也在源码根目录执行。测试时不需要云端密钥。复现用固定端口，本次实测在本机自动分配端口。

```powershell
$env:PB_BASE_URL='http://127.0.0.1:8080/v1'
$env:PB_MODEL='Qwen3-4B-Instruct-2507-Q4_K_M'
$env:PB_API_KEY=$null
$env:PB_FOCUS_ONLY='0'
node tools/prove-agent.js api --live
```

看到 `ok: true` 后，核对 model、mode、pair、order、conflict 和 result。不要把单独的模型列表、连接测试或规则结果当作完整通过。要在扩展中使用该服务，可选自定义兼容服务，使用上述地址与模型名，启用 JSON 模式，保持模型服务窗口开启。

### 多轮对话和断线复验

在同一份公开 SPI 样例上另外运行 [本机 Agent 回放脚本](../evidence/models/0.10.0/replay.cjs)。它通过本机配对接口发送与 [Codex 两轮决策](../evidence/agent100/decision.json)相同的目标、两条消息和初始权限。每一轮均允许模型自行收紧限制，不手工取消换线。未改 0.10.0 代码。模型选择有波动，以下为三次调整推理端设置的观测，不据此估计成功率。

|llama.cpp 端模板|第一轮|追加线缆限制后|处理|
|---|---|---|---|
|[字段格式](../evidence/models/0.10.0/schema.jinja)|REWIRE|STOP，误禁新增转接板|[停止，未建板](../evidence/models/0.10.0/dialogue-stop.json)|
|[区分两项权限](../evidence/models/0.10.0/permissions.jinja)|REWIRE|ASK，将新限制视为冲突|[追问，未建板](../evidence/models/0.10.0/dialogue-ask.json)|
|[权限与历史偏好](../evidence/models/0.10.0/policy.jinja)|REWIRE|ADAPTER，禁止换线且允许新增转接板|[建板与断线复验](../evidence/models/0.10.0/conversation.json)|

多轮实测请把上面推理命令末尾的 `schema.jinja` 改为 `policy.jinja` 并重启模型服务。保留第二个终端的四个环境变量，在完整源码根目录运行以下命令。

```powershell
node evidence/models/0.10.0/replay.cjs
```

policy.jinja 在整图扫描时与 schema.jinja 相同。对话阶段额外解释两项权限，以及新要求可以替换旧偏好但不能放宽已锁定权限。模板不写入目标或指定返回哪个动作。回放脚本从样例中只取目标、两次用户输入传给 Agent，预期值用于事后断言。脚本只接受无密钥的本机回环服务。运行耗时取决于推理和 EDA 启动时间。

预期先建议换线，再限制换线并选择独立转接板。初次回读 6/6。在生成副本上人为缩短 SCK 引线并删除一段 GND 铜线，5/6 且双项 DRC 失败。按基准恢复后 6/6，铜线一致、双项 DRC 通过。故障由测试脚本注入，修复与复验均由本机程序执行。此处测试的是本机 Agent 接口，不包含图形界面点击、实物或云端千问。

**观察到的限制**　完整模式指模型收到两个样例的完整器件和引脚摘要。此次 Qwen3 的原始提名仅覆盖 6 个连接器中的 3 个（A 板 J1、P2 和 B 板 J9）。它正确选出了目标，其他接口由本地规则补识别，不能据此宣称模型独立识别了所有连接器。

## 早期兼容性记录

同一目标为「只找六针 SPI，核对片选和时钟」。两份公开网表包含 6 个接口。通过要求为选出 P2 → J9，规则核对出 2、1、4、3、6、5 的针序，并拒绝 CN3 → P10 的电压冲突。每项记录一次具体运行，不代表供应商整体表现或成功率。

|环境|模型列表与 JSON 测试|完整分析|仅选候选（main）|
|---|---|---|---|
|[Codex CLI](../evidence/extension/agent.json)|使用 CLI 登录|通过，另有 EDA 回读 6/6 和 DRC|不适用|
|Qwen2.5 1.5B Instruct Q4_K_M|通过|输出未满足结构要求|选对，映射和冲突检查通过|
|SmolLM2 1.7B Instruct Q4_K_M|通过|请求超时|误选 8 针组合，与 SPI 不符，被本地规则拒绝|
|DeepSeek、通义千问云端、OpenAI API、GLM、豆包、Gemini、Ollama|未逐项实测|未验证|未验证|

两款本地模型均通过同一个 llama.cpp 兼容端点分别测试。通义千问云端与本地权重是不同环境。模拟服务另测了 401、错误响应、加密保存与切换，不能据此判断厂商可用性。

## 同一版本、同一目标

在干净源码目录执行 `node tools/prove-agent.js codex --live`。真实调用使用当前登录账号，仅发送两份公开网表的摘要和本页目标。预期 P2 → J9、2 1 4 3 6 5、冲突 BLOCK，且原理图和 PCB DRC 均通过。兼容 API 按下方启动本地模型，设置对应变量后执行 `node tools/prove-agent.js api`，可附加 --live。未指定 --live 时仅检查模板。记录中的 build 为测试所用代码提交，后续可能追加证据。模型选目标，映射和拦截由本地规则执行，候选模式不等同于完整分析。

### 0.9.1 结果

[四份原始记录](../evidence/models/0.9.1)对应实现提交 [6af4bd1](https://github.com/fngjuny/PinBridge/commit/6af4bd1b4b509a24509dedc3aa68df5afa0908de)。同一目标与两份网表摘要均可核对。Codex 的该次进程未能读取 Git，故原始 build 保留 null，提交号由运行前后的工作区核对。gpt-6.3-astra 经 Codex CLI 完整分析并通过 EDA 双项 DRC。Qwen2.5-1.5B 的候选模式通过，完整分析输出不合格。SmolLM2-1.7B 的候选模式触发协议拦截。两个本地模型用下方环境及各自的模型别名执行 `node tools/prove-agent.js api`，未对其执行 EDA。单次结果不代表稳定性。

## 重放

[测试结果与运行参数](../evidence/models/local.json)包含两个本地模型的精确版本。用 [llama.cpp b13815](https://github.com/ggml-org/llama.cpp/releases/tag/b13815) 的 Windows CPU 版，每次运行一个模型。示例中的文件路径需指向下载好的 GGUF，模型名与服务别名保持一致。

```powershell
.\llama-server.exe -m .\qwen2.5-1.5b-instruct-q4_k_m.gguf --host 127.0.0.1 --port 8080 --no-webui --parallel 1 -c 4096 -t 5 --seed 42 --temp 0 --alias Qwen2.5-1.5B-Instruct
```

在仓库根目录另开 PowerShell 运行。请用没有设置云端密钥的新会话。测试仅用公开样例，调用收费服务会消耗额度。

```powershell
$env:PB_BASE_URL='http://127.0.0.1:8080/v1'
$env:PB_MODEL='Qwen2.5-1.5B-Instruct'
$env:PB_API_KEY=$null
$env:PB_FOCUS_ONLY='0'
node tools/check-model.js
$env:PB_FOCUS_ONLY='1'
node tools/check-model.js
```

模型列表可选，其他项未通过时命令以非零状态退出。mapping 和 conflict 是本地规则的参考检查，focus 单独记录模型是否选对，不能用参考检查代替模型成绩。运行时不打印原始响应、地址或密钥。若改用远程服务，请在私密终端设置对应的 PB_API_KEY。

## 仅选候选的边界

0.8.0 起支持此选项。设好 `PB_FOCUS_ONLY=1` 后启动 `node src/extension-agent.js`，在扩展选择自选模型或兼容 API，输入明确的接口需求。配对后，API 模型只接收用户需求、临时候选编号、针数、协议提示和共有信号角色。它无法补认本地遗漏的连接器或引脚。返回的编号必须来自本轮清单，接线仍由本地规则复核。只在明确提到单一 SPI、UART、I2C 或 SWD 缩写时做额外的协议检查，省略部分信号的接口可能需要人工核对。

此变量不改变 Codex、四针分析或没有 goal 的整图扫描。关闭时将其设为 0 并重启 Agent。
