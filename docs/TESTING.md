# 测试与隔离环境

常规检查无需 npm install，开发测试使用 Node.js 22+：

```powershell
npm test
npm run check
```

core/runtime/connection 单元测试分别覆盖提示词与迁移、真实 index.js 的 DOM/时钟适配行为、独立请求和取消；release 测试覆盖打包白名单、已提交源码、开发索引不变、线性更新和版本/依赖拒绝。check 自动对项目、tests 和 scripts 中所有 JS/MJS 做语法检查，不执行测试模块。

## 一次性隔离集成

只允许使用本项目内的测试实例，禁止指向日常酒馆。运行入口为 tests/run-isolated.mjs；不再要求手动启动一个未知 localhost 服务。准备以下环境变量（路径使用本机已经安装的工具）：

```powershell
$env:ST_SOURCE = 'D:\User Program Files\SillyTavern'
$env:ST_PLAYWRIGHT_MODULE = 'D:\Development\Projects\AI-RP-Lite\app\node_modules\playwright'
$env:ST_CHROMIUM_PATH = 'D:\Development\Cache\playwright\chromium_headless_shell-1255\chrome-headless-shell-win64\chrome-headless-shell.exe'
npm run test:integration
```

ST_SOURCE 仅用于只读复制可信源码和依赖，目前目标固定为已核验的 1.19.1。脚本复制 Git 跟踪的程序文件、独立的 node_modules（Windows 使用 robocopy /E /XJ，绝不使用 /MIR；其他平台复制并解引用），不读取原 data 或 config.yaml，不运行 npm install，不更新日常酒馆。测试副本无指向日常依赖的目录联接。

运行时会：

1. 在 `.local/isolated-随机后缀/` 内准备程序、独立依赖、默认配置、虚构用户数据、TEMP/TMP/TMPDIR 及编译缓存。
2. 关闭可下载 tokenizer、服务端插件和自动更新，仅监听自己的回环端口；创建随机实例标记，只有持有相同标记的测试才能执行角色/设置写入。
3. 先跑原有 20 项浏览器回归（模型网络响应被模拟），再跑 independent.integration.mjs：浏览器调用真实原生代理，服务端实际连接本机模拟 OpenAI 兼容服务。
4. 新增检查正文配置和活动密钥保持、未连接正文、独立认证/参数、非法 JSON/空响应/认证错误、取消、超时、正文并发、无密钥、刷新及移动视口。
5. 最后核对隔离安装的五个运行文件与当前项目哈希一致，停止自有服务、关闭浏览器并清理整个生成环境。

测试框架用原生相同的 value/input 事件构造虚构草稿并断言前提，再点击真实按钮检查草稿行为；不将无头浏览器中文输入焦点时序当作插件逻辑。正文并发后等待实际收到消息和原生空闲状态，采用同步谓词检查，避免把消息已出现当作整个生成流程已结束。新增模拟凭据均以 synthetic 命名，不使用用户真实 API Key。

## 报告与收尾

报告及截图位于被 Git 忽略的 test-results/。失败时会留下仅含虚构资料的服务器日志/截图便于本轮排查；任务结束时清理无用的失败日志、截图和临时实例，只归档简要 JSON 结果。历史摘要位于 test-results/baseline-v0.1.1/integration.json。

正式测试源码保留在 tests/。任何递归清理前必须核对绝对路径在项目内；旧环境若有联接，先只删除联接自身，不能沿联接清理日常酒馆。脚本会拒绝清理存在异常链接的测试树。

## 安装/更新与发布

精简 release 的发布及真实 GitHub 云端安装模式见 [分支与发布流程](RELEASE.md)。设置 ST_EXTENSION_GIT_URL 后，隔离测试会经原生安装/更新接口检查 release 的六项文件，再运行既有功能集成。

原生 /api/extensions/install 只接受 HTTP(S) Git 地址。v0.1.1 已完成真实 GitHub 安装与更新验收。v0.2.0 的隔离文件安装及原生加载以本轮报告为准，发布后可对 GitHub 浅克隆做运行文件哈希校验；不得把文件克隆校验说成日常酒馆安装成功。

发布前检查 npm test、npm run check、适用隔离集成、git diff --check、待提交文件和凭据模式。manifest/package/README/UI 版本一致；不得移动已有 v0.1.1 标签。发布本版使用新的 v0.2.0 标签，详细状态以 HANDOVER.md 为准。
