# Code signing policy

## 发布状态

[PinBridge 发行页](https://github.com/fngjuny/PinBridge/releases)目前提供未附加公开代码签名的 Windows 下载。项目尚未获 SignPath Foundation 签名资格。测试证书仅供开发者本地验证，用户无需安装或信任它。

## 维护和审批

- [fngjuny](https://github.com/fngjuny) 维护源代码、审核外部贡献、维护构建脚本并负责发行审批。外部贡献通过拉取请求审核，重点检查依赖、打包内容、网络请求与文件访问。
- 参与正式签名的成员须先为代码托管和签名账户启用多因素认证。签名前，由维护者确认提交、构建记录、测试结果和待签 EXE，逐次人工批准。构建工作流没有签名权限。
- 正式签名仅限从本仓库源码构建的 PinBridge.exe。Node.js、WebView2 组件等第三方文件保留原有许可及签名。正式签名后须重新核验发布者、受信任证书链和时间戳，重新计算最终发行文件的 SHA-256。不得将候选包的摘要当作签署后的摘要。
- 对可疑文件或签名，可通过[项目问题页](https://github.com/fngjuny/PinBridge/issues)提供版本、下载地址和文件散列。请勿公开私有工程、账号令牌或个人资料。

## 隐私与数据流向

浏览器规则模式在本地计算，下载链接会访问 GitHub。桌面版启动仅监听 127.0.0.1 的本地服务。分析结果会保存在本机，桌面版默认放在用户的 PinBridge 数据目录。程序没有内置遥测或自动上传分析报告的功能。

- 主动选择 AI 时，程序会把接线需求、器件和引脚网络摘要发送至用户选择的 Codex CLI 或兼容 API 服务。具体保留和处理规则由所选服务及账户配置决定。使用前请确认有权提供这些数据。[OpenAI 隐私政策](https://openai.com/policies/privacy-policy/)
- 主动读取 .eprj3 或执行 DRC 时，程序通过本机嘉立创 EDA CLI 在离线会话中检查工程副本。客户端和 WebView2 的独立联网行为由各自设置和服务政策管理。[嘉立创 EDA](https://lceda.cn/) · [Microsoft 隐私声明](https://privacy.microsoft.com/privacystatement)
- 公开仓库中的示例演示和存档验证记录随程序提供。自动构建仅从 Git 检出内容和已锁定的官方依赖生成文件，不读取开发者的本地测试证书、个人工程或运行目录。

## 正式签名前的核对

1. 对照 [SignPath Foundation 条款](https://signpath.org/terms)确认团队职责、多因素认证、开源依赖和可复核的构建来源。当前回归工作流只生成测试报告，不产出可签名 EXE。正式接入仍需独立的受控构建和人工批准。
2. 如改用 Microsoft Artifact Signing，请先按[公开信任的资格说明](https://learn.microsoft.com/en-us/azure/artifact-signing/quickstart)确认申请主体和所在地。当前没有已验证的签名账户，未订购服务。
3. 正式签署后核实发布者、时间戳和文件版本。对最终分发的文件重新生成 SHA-256，保留审批与构建记录。签名不保证 SmartScreen 一定放行。

漏洞请通过[私密通道](https://github.com/fngjuny/PinBridge/security/advisories/new)报告。
