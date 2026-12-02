# 测试与隔离环境

常规检查（无需 npm install）：

```powershell
npm test
npm run check
```

`tests/runtime.test.js` 执行真实 index.js 的主体，替换 DOM、时钟和酒馆适配器；它不是浏览器或供应商集成测试。`tests/integration.mjs` 使用已有 Playwright 驱动真正的酒馆页面，原生生成方法不被替换，仅拦截模型网络响应；所有非测试源的浏览器请求均被阻止。

## 真实集成测试

所有安装和运行只允许在本项目内的隔离测试目录。不要将脚本指向日常酒馆或私人数据实例；它会创建或覆盖 `UAA_Isolated_Test` 虚构角色及该测试用户的偏好。运行前确认目标服务的程序路径、dataRoot 和监听端口属于本项目隔离实例；仅检查 URL 是 localhost 不足以证明隔离。

酒馆服务端须使用全新数据目录，关闭扩展自动更新和 tokenizer 下载，监听 127.0.0.1。按需从可信本机源码只读复制受 Git 控制的程序文件，不复制日常 data、config.yaml 或第三方插件。测试副本的运行依赖独立复制或安装到项目测试目录，不使用指向日常酒馆 node_modules 的联接；不得运行任何会更新原酒馆或共享依赖的命令。构建缓存、浏览器临时资料以及测试进程的 TEMP/TMP 都应定位到本项目临时目录。

历史测试布局为 `.local/sillytavern`、`.local/st-data`，端口 18765；这些可重建文件现已清理，没有常驻测试酒馆。下一次测试按上述隔离要求按需准备。扩展文件仅安装到隔离用户的 extensions/User-Action-Assistant，根 manifest/index/core/style 必须存在。

```powershell
# 在隔离酒馆目录启动服务；此处示例中的 dataRoot 应使用项目内绝对路径。
node server.js --dataRoot <隔离数据绝对路径> --port 18765 --listen false --autorun false

# 在本项目另一终端运行，路径按当前机器的现有安装填写。
$env:ST_TEST_URL = 'http://127.0.0.1:18765'
$env:ST_PLAYWRIGHT_MODULE = '<现有 Playwright 包目录>'
$env:ST_CHROMIUM_PATH = '<兼容 Chromium 可执行文件>'
npm run test:integration
```

测试报告及截图放 `test-results/`，隔离资料放 `.local/`，均被 Git 忽略。只提交不含私人数据的汇总记录。任务结束时关闭服务及浏览器，删除可重建的隔离程序、虚构用户数据、缓存和无用截图，只保留确有审计用途的简要结果。历史 v0.1.1 的 20 项集成检查摘要归档于 `test-results/baseline-v0.1.1/integration.json`（1038 字节）。

清理前核对目标绝对路径在项目内；如果旧环境仍有目录联接，先核对目标并仅移除联接自身，确认无重解析点后才递归清理。正式测试源码保留在 `tests/`，不能按生成产物删除。

## 安装/更新与发布

原生 `/api/extensions/install` 只接受 HTTP(S) Git 地址。可在隔离环境使用本机智能 HTTP Git 镜像验证克隆及更新；这不等于已从 GitHub 实际安装。成功推送后还应使用公开 HTTPS 仓库地址重复验证；本项目已于 2026-12-02 完成该验证，详见 HANDOVER.md。

发布检查：`npm test`、`npm run check`、适用集成检查；检查 `git diff --check`、待提交清单与整个历史，确认无 .local、报告、凭据或私人数据。manifest/package/README/UI 版本一致。不要改写 v0.1.0 历史；修复使用新的 0.1.1 标签。
