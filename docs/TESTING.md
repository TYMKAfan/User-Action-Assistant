# 测试与隔离环境

常规检查（无需 npm install）：

```powershell
npm test
npm run check
```

`tests/runtime.test.js` 执行真实 index.js 的主体，替换 DOM、时钟和酒馆适配器；它不是浏览器或供应商集成测试。`tests/integration.mjs` 使用已有 Playwright 驱动真正的酒馆页面，原生生成方法不被替换，仅拦截模型网络响应；所有非测试源的浏览器请求均被阻止。

## 真实集成测试

只对隔离的酒馆运行。不要将脚本指向私人数据实例；它会创建或覆盖 `UAA_Isolated_Test` 虚构角色及该测试用户的偏好。酒馆服务端也须使用全新数据目录，关闭扩展自动更新和 tokenizer 下载，监听 127.0.0.1。启动时从可信本机源码复制受 Git 控制的程序文件，不复制 data、config.yaml 或第三方插件；依赖可只读复用。构建缓存应落到测试 dataRoot。

本次已获用户授权的布局：`.local/sillytavern`、`.local/st-data`，端口 18765。不要运行 npm install 或更新原酒馆依赖。扩展文件安装在隔离用户的 extensions/User-Action-Assistant，根 manifest/index/core/style 必须存在。

```powershell
# 在隔离酒馆目录启动服务；此处示例中的 dataRoot 应使用项目内绝对路径。
node server.js --dataRoot <隔离数据绝对路径> --port 18765 --listen false --autorun false

# 在本项目另一终端运行，路径按当前机器的现有安装填写。
$env:ST_TEST_URL = 'http://127.0.0.1:18765'
$env:ST_PLAYWRIGHT_MODULE = '<现有 Playwright 包目录>'
$env:ST_CHROMIUM_PATH = '<兼容 Chromium 可执行文件>'
npm run test:integration
```

测试报告及截图放 `test-results/`，隔离资料放 `.local/`，均被 Git 忽略。只提交不含私人数据的汇总记录。完成后关闭本次服务及浏览器；清理目录联接本身时不得递归删除指向原酒馆 node_modules 的目标。

## 安装/更新与发布

原生 `/api/extensions/install` 只接受 HTTP(S) Git 地址。可在隔离环境使用本机智能 HTTP Git 镜像验证克隆及更新；这不等于已从 GitHub 实际安装。成功推送后还应使用公开 HTTPS 仓库地址重复验证；本项目已于 2026-12-02 完成该验证，详见 HANDOVER.md。

发布检查：`npm test`、`npm run check`、适用集成检查；检查 `git diff --check`、待提交清单与整个历史，确认无 .local、报告、凭据或私人数据。manifest/package/README/UI 版本一致。不要改写 v0.1.0 历史；修复使用新的 0.1.1 标签。
