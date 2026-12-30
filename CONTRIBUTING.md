# 贡献指南

用 Node.js 22.2 或更高版本检出仓库，项目无需安装 npm 依赖。视频已放在发布附件中，仅需当前源码时可用浅克隆。

```sh
git clone --depth 1 https://github.com/fngjuny/PinBridge.git
cd PinBridge
node --test
node tools/review.js
node tools/build-extension.js
```

- Windows PowerShell 可先设 `$env:PB_TEST_DPAPI='1'` 再运行测试。使用临时目录和虚拟密钥。Linux 跳过该平台专用测试。
- 改动规则时添加正例和拦截反例。与硬件有关的报告请区分模板校验、EDA 网表回读、DRC 和实板测试。第三方样例附固定版本、许可与转换说明。
- 新提交请使用独立分支，PR 写明解决的问题、验证命令、实际结果和未覆盖情形。CI 在两种系统上运行测试和离线验收，提供 LCOV 附件。
- 只提交有权公开的最小样例。请勿提交个人工程、运行目录、密钥、配对码、证书、下载模型和构建产物。漏洞走[私密报告](SECURITY.md)。
