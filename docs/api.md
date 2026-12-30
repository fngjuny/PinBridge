# 扩展外部 API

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

inspect 的 pages 和 components 是数量，drc 为源图检查结果。connectors 含 ref 和 pins 数量。pairs 含 left、right、matched、status 和 issues。CANDIDATE 表示可以人工复核，PARTIAL 表示不完整，REVIEW 表示需要确认，BLOCK 表示已知冲突。源图 DRC 未通过时，除 BLOCK 外的组合都标记为 REVIEW。

读取失败会拒绝 Promise。请捕获异常，检查当前页及其所属原理图并重新读取。接口没有写图权限参数，不接受模型密钥。可对照[实测返回值](../evidence/extension/inspect.json)与[注册代码](../extension/index.js)。
