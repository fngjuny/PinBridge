# 扩展外部 API

0.10.0 保留以下只读检查和面板入口。规划和修复在配对面板中操作。内部协议 10 的 decide 每次成功更新会话凭证，build 使用最新决策与目标，repair 仅接收本次生成板的图页文本和板号，不接收本机路径。请勿将配对码写入脚本或日志。

在支持外部 API 的嘉立创 EDA 专业版会话中启用扩展并打开原理图。以下表达式用于能访问该会话 external 命名空间的调用环境。普通网页和 Node.js 没有这个全局对象。

```js
const summary = await external.pinbridge.inspect()
console.log(summary.pages, summary.connectors, summary.pairs)
const opened = await external.pinbridge.open()
```

|方法|返回值|用途|
|---|---|---|
|inspect()|Promise&lt;object&gt;|只读当前原理图，执行本地接口识别和比较，不调用模型|
|open()|Promise&lt;boolean&gt;|请求打开扩展面板，不执行扫描、生成或保存|

inspect 的 pages 和 components 是数量，drc 为源图检查结果。connectors 含 ref 和 pins 数量。pairs 含 left、right、matched、status 和 issues。CANDIDATE 表示可以人工复核，PARTIAL 表示不完整，REVIEW 表示需要确认，BLOCK 表示已知冲突。从 0.9.0 起，connectors 还提供 kind 和 hasFootprint。pairs 的 risk.details 列出诊断、关联范围与是否阻断。只有 ATTRMATCHCODE 警告时仍可能为 CANDIDATE，但 risk.review=true，生成计划标为 testOnly。源图错误、其他警告或失败却无明细时 risk.blocked=true，生成被拦截。status 描述功能匹配，不能单独作为生成许可。

读取失败会拒绝 Promise。请捕获异常，检查当前页及其所属原理图并重新读取。接口没有写图权限参数，不接受模型密钥。可对照[实测返回值](../evidence/extension/inspect.json)与[注册代码](../extension/index.js)。
