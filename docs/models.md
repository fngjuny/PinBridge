# 模型兼容矩阵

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
