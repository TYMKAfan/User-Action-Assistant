# TASK-001 审计记录

日期：2026-12-02。扩展修复版：0.1.1。未重写原有结构，无运行时依赖，无额外服务端组件。

## 项目与环境

- 完整阅读 AGENTS.md、TASK-001.md、README.md，以及全部原有源码/样式/7 项测试。
- 移交目录没有 `.git`、忽略文件、HANDOVER.md 或版本记录。无法审计不存在的旧历史；新建 main，首个提交 `efe09cc` 保存九个原始文件，未创建 v0.1.0 标签。
- 已先检查开发环境清单；实际命令为 Node 26.13.1、npm 11.20.0、Git 2.56.1.windows.1。实际工具版本与旧清单有出入，本次未安装、升级或卸载工具。
- 本机酒馆：`D:\User Program Files\SillyTavern`，1.19.1，release 分支，提交 `82b64a45c34facbc98ff4b9f33c067d3ccab6a17`。原实例有一个未跟踪的启动脚本，本次未更改。
- 经用户明确许可，在本项目 `.local/sillytavern` 复制 1012 个受版本控制的程序文件；使用全新 `.local/st-data`、本机 18765 端口、虚构角色及聊天。未复制真实用户数据、私有配置和第三方插件。复用原 node_modules 的目录联接；构建及用户数据留在隔离目录。

## 原生接口核验

依据本机上述提交，并与[固定提交源码](https://github.com/SillyTavern/SillyTavern/tree/82b64a45c34facbc98ff4b9f33c067d3ccab6a17)及[官方扩展文档](https://docs.sillytavern.app/for-contributors/writing-extensions/)对照：

| 项目 | 已核实行为 |
| --- | --- |
| public/scripts/st-context.js | 提供 extensionSettings、saveSettingsDebounced、generateRaw、generateQuietPrompt、eventTypes、extensionPrompts、powerUserSettings 等 |
| public/script.js | generateQuietPrompt 对象签名位于 3084 行；generateRaw 位于 4122 行；两者均复用当前连接 |
| TempResponseLength | 4153 行起，临时修改共享输出长度，不能当作隔离的请求配置；独立模式停止传此参数 |
| isGenerating | script.js 604 行导出；检查单聊及群聊的真实生成标志。浏览器扩展通过相对路径导入 |
| 输入框 | 原生使用 #send_textarea 和冒泡 input 事件；插件只赋值并派发 input，不调用发送 |
| 事件 | events.js 中存在插件所用聊天、生成、群聊、消息、人设及连接事件；GENERATION_STARTED 有 type、options、dryRun 参数 |
| 总结 | memory/index.js 的 MODULE_NAME 为 1_memory；注入值及 extra.memory 后备均存在 |
| 安装与更新 | src/endpoints/extensions.js 的 /install 仅接受 HTTP(S)，以仓库路径名为目录、浅克隆默认或指定分支并读取根 manifest；/update 拉取当前分支的 origin |

## 缺陷与最小修复

1. 只有聊天内容指纹不足以识别 A→B→A：增加会话/配置修订计数，覆盖启停、编辑、正文启动、连接及人设变化。旧错误也不得覆盖新聊天的状态。
2. 原来在整个候选请求期间拦截正文发送及回车：移除拦截，同时独立生成不传会改共享状态的 responseLength。独立模式 token 上限随当前连接；上下文模式保留原生限制与忙碌行为。
3. 时间戳与停止按钮不足以覆盖非流式状态：读取已核实的原生 isGenerating。
4. 配置是 null/字符串/数组时可能加载失败：补充类型、枚举及边界迁移。
5. 外部资料经过宏替换可能触发第三方注册回调：插件只展开手写字段；最终预览/请求中的剩余宏括号转全角，避免原生再次解释。上下文模式的额外原生上下文仍由酒馆管理。
6. 删除原始异常的 console.error，保留长度受限的界面错误提示；所有展示继续使用 textContent/value。

## 测试结果

- 基线：`npm test` 7/7，index/core 语法检查通过。
- 修复：`npm test` 19/19；`npm run check` 五项语法检查通过，`git diff --check` 通过。
- 真实隔离浏览器：实际加载器、原生 generateRaw / generateQuietPrompt、input/确认对话框、设置保存及重载均被调用；网络响应模拟，不是仅替换 getContext 的桩函数。
- 已覆盖：固定/动态只填入、取消及确认覆盖、可选资料/总结/预览、失败恢复、过期结果、默认关闭及开启自动、玩家在 raw 请求未结束时发送正文、共享输出上限保持、390px 视口及页面异常检查。
- 自动事件部分同时包含原生正文生成和事件总线回放；群聊时序仅有入口回归测试。不能据此声称流式群聊和所有第三方扩展已通过。
- 最终真实浏览器检查 20/20，8 次模拟模型请求，零页面脚本异常；已人工检查移动截图。真实安装接口从本机智能 HTTP Git 镜像克隆 0.1.0，更新接口拉取到 0.1.1（4b5eaa1），随后浏览器整轮通过。GitHub 空仓库在首次成功推送前不可安装。

## 未验证与限制

- 未使用真实模型凭据或付费请求，未评价真实模型输出质量/服务商兼容性。
- 未进入或修改用户原酒馆的角色卡、预设、世界书及聊天。用户原实例未安装本次修改。
- 没有逐请求原生取消接口，失效请求可能继续运行；同一插件仍只保持一个在途请求。
- 上下文模式会继承原生预设、注入、宏及共享生成状态，无法承诺与正文完全隔离；默认推荐独立决策。
- 未加入许可证：选择发布许可属于产品/权利决策；公开仓库可供克隆不等于已授予开源许可。
- 隔离环境复用原依赖时，头像缩略图的 WASM 文件实际位置在测试 serverDirectory 外，原生服务端报告路径边界警告；扩展无页面脚本异常，但头像缩略图未通过验收。未为此修改酒馆或其他组件。

## 后续 SSH 发布验收

同日用户授权配置 SSH 并同步，使用仓库专用 Ed25519 部署密钥完成认证并推送 main 和 v0.1.1；私钥只保存在用户 .ssh 目录。真实 GitHub HTTPS 安装 0.1.1、原生更新检查及四个运行文件的哈希对照通过；从 GitHub 安装的副本再跑真实集成 20/20，8 次模型响应均模拟。版本标签保持指向 9caf393，后续 main 仅更新同步和交接文档。当前发布状态以 HANDOVER.md 为准。

## 后续环境清理

用户明确要求只在项目内隔离开发并清除已有多余文件。已移除旧隔离环境的依赖联接自身，再清理隔离源码、虚构数据、缓存和旧截图，共 1314 个文件、92,586,412 字节；日常酒馆的依赖目录保留。历史集成摘要移至 `test-results/baseline-v0.1.1/integration.json`，先前截图已删除。上文的目录布局和截图检查均为历史记录，不代表测试实例仍存在；未来运行依赖须在测试目录独立准备。
