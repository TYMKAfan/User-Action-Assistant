# 开发交接

更新：2026-12-02。当前版本 0.2.0 已完成测试并同步 GitHub；上一发布版为 0.1.1。移交基线 0.1.0 保存在 `efe09cc`，没有可恢复的旧 Git 历史。

## 换机同步与 main/release

- 用户决定使用通用 API 协作，但已明确暂不接入，优先同步并转移开发设备；没有提供 API 参数，不需要在新设备重试 Coding Plan。
- 增加精简发布脚本和 docs/INSTALL.md 模板，release 固定为五个运行文件加 README，源自已提交 main。保留 release 线性历史，不切换 main 工作树；main 推送不会自动发布，验收后按 docs/RELEASE.md 准备并推送 release。
- main 与 release 已通过 SSH 推送；首次 release 为 764862f，源提交 b8d71d7。GitHub 远端 HEAD 已指向 release，默认切换已生效；公开 REST 查询当时受匿名限流，未将该查询登记为通过。
- 本地单测 33/33、语法检查 14 项通过；插件运行代码和版本未变。在项目内隔离 SillyTavern 1.19.1 中，原生云端安装不填分支，实际安装 release，仅六项 Git 跟踪文件，面板加载成功，更新接口 200 且已最新；这是更新检查，不是拉取新提交。随后原有功能集成 20/20、独立代理集成 27/27、五个运行文件哈希比对均通过，未调用付费模型。
- 隔离服务器、模拟 API 和测试浏览器均已退出，程序/依赖副本及临时数据已清理；保留简要报告到 test-results/release（被 Git 忽略）。桌面酒馆及 AutoClaw 配置未改动。
- 后续 release 已正常推送到 e86aa30，打包源为 main 的 bb266d9；五个运行文件与通过集成测试的版本相同，仅 README 更新安装说明与源提交。项目内旧 HTTPS 浅克隆已实际从 764862f 快进到 e86aa30，六项文件和五项运行哈希核对通过；该测试是 GitHub Git 拉取，不冒充原生更新接口曾拉取新提交。
- 本轮最后的 main 交接提交仅补充验收记录，不再改动安装包。release 默认分支已生效；本地 origin/HEAD 也已刷新至 origin/release。新设备以远端 main 最新提交和 release README 的源提交为准，不要求两个分支提交号相同。
- 新设备必须 `git clone --branch main ...`，先读 AGENTS.md、本文件、docs/RELEASE.md，再配置自己的提交身份和 SSH。不要复制旧设备私钥、.local、AutoClaw 凭据或私人酒馆数据。

## AutoClaw 协作接入：未跑通

- 本机 AutoClaw 2.6.0.530 随附 ZCode CLI 0.17.1，help/version 和独立 OAuth 授权已验证。私有状态全部保留在项目 `.local/autoclaw`；不共享至 GitHub 或其他设备。
- CLI 自动选择 BigModel Individual Coding Plan / GLM-5.3；两次真实请求尝试均被 1113（资源不足）拒绝。无头 `--prompt '/model'` 也会请求模型，不能作为只读管理命令。未取得成功 JSON，尚未验收续接、审批和文件修改。
- 用户选择先由 AutoClaw 核查桌面额度的正式调用入口；不能把同账号登录当作共用额度的证据，也不购买套餐或搬运桌面凭据。待转交任务及完整边界见 docs/AUTOCLAW-VALIDATION.md。没有已完成的跨设备协作工作流。
- 后续反馈已收到：AutoClaw 报告桌面使用 zwork-managed / GLM-5.3-Flash，未找到正式本地托管积分入口。其“CLI 未登录”来自默认目录检查，已按本项目隔离授权路径纠正；官方 ZCode 文档只支持关联 Coding Plan 的额度说明，不能推出桌面托管积分共用。用户已选通用 API 但暂缓到换机之后；尚未执行遥控/Bot 接入或另一项目中的示例。
- 本轮仅更新开发记录，不修改插件代码、manifest、版本标签、GitHub 默认分支或日常酒馆。重新执行 npm test 30/30、npm run check 11 项语法检查及差异检查通过；因运行代码未变，未重跑酒馆集成。
- 原始回包、OAuth 输出、失败数据库/rollout、日志、缓存和临时启动器已清理，临时进程已退出；只保留后续验证需要的本机加密授权状态及口令文件，并在本地 README 说明用途。摘要 test-results/autoclaw-interface-check.json 被 Git 忽略，不含账号、Cookie 或临时授权链接。文档同步以远端提交核对为准。

## v0.2.0 本轮开发

- 已实现独立 OpenAI 兼容 API 地址、模型、temperature、输出上限、超时、会话认证和明确的无密钥模式；无需已有酒馆连接配置或额外服务端组件。
- 使用原生 ChatCompletionService/custom 代理传逐请求参数，保持正文模型、采样及活动 Key；Key 只在页面内存中，不调用原生保存/轮换接口。原生保存会激活新 Key，安全持久化本轮暂缓。普通配置 schema 2 兼容旧设置。
- 新增只发固定文字、最多输出 16 token 的手动连接测试，以及取消、超时、聊天/设置/正文变化时中断本插件请求。独立连接配 quiet 明确拒绝，跟随当前连接保留旧 raw/quiet。
- 修复设置对象被宿主替换后的字段写入、独立字段隐藏样式，忙碌检测以原生标志及群聊事件为准；错误提示不回显服务端原文。
- 本轮 `npm test` 30/30，`npm run check` 11 个 JS/MJS 语法检查通过。真实隔离集成：旧功能 20/20，独立代理链路 27/27，零页面脚本异常；隔离安装的五个运行文件与当前源码哈希一致。
- 新增链路为浏览器 → 原生酒馆代理 → 本地模拟 OpenAI API，验证参数/凭据隔离、正文未连接、认证/格式错误、取消/超时、正文并发、无密钥和刷新行为；未使用真实供应商或付费模型。
- 新测试入口 `npm run test:integration` 会按需复制公开源码及独立依赖，使用随机实例标记验证自有目标，将数据/TEMP/缓存限制在项目内，结束自动停止进程并删除 `.local`。未触碰日常酒馆安装、配置或数据，未复用指向其依赖的联接。
- 已删除本轮排查日志和截图，仅归档 `test-results/v0.2.0/compatibility.json` 与 `independent-api.json`；旧 0.1.1 简要结果继续保留。真实模型联调待用户后续提供 API 和额度；安全持久化 Key、原生连接配置选择、按角色偏好均未实现。

## 当前 GitHub 发布：0.2.0

- 功能提交为 `829a869`，已通过 SSH 推送 main。又从公开 HTTPS 地址浅克隆该提交，确认 manifest 为 0.2.0，manifest/index/core/connection/style 五个运行文件 SHA-256 全部匹配已测试源码。该验证是发布源文件核验，不等同于在日常酒馆安装。
- 新版本使用 v0.2.0 标签，随本轮最终文档提交推送；不移动已有 v0.1.1 标签。main 的运行文件与上述功能提交相同，后续本轮提交仅记录验证结果。
- 本轮测试结论：30 项单元/入口回归、20 项原有功能集成、27 项独立 API 原生代理集成、11 个 JS/MJS 语法检查及差异/凭据检查通过；真实供应商未验证。
- `.local`、自有服务器、模拟 API 和浏览器临时数据均已清理；截图与排查日志已删除。仅保留被 Git 忽略的 v0.2.0 两份集成摘要及 github-source.json，还有旧 0.1.1 摘要。没有向日常酒馆安装插件或修改其配置/数据/依赖。

下方 0.1.x 审计/发布记录为历史，保留其提交和测试事实。

## 历史：0.1.x 已完成

- 源码/资料审计，本机 SillyTavern 1.19.1（82b64a45）原生接口核验。
- 最小修复与新增入口、配置、安全边界回归测试；真实隔离酒馆的模拟网络集成测试。
- README、AGENTS、CHANGELOG、审计、测试说明与 v0.2.0 设计。
- 新建本地 main；SSH origin：`git@github.com:TYMKAfan/User-Action-Assistant.git`。

## 历史：0.1.x 验证记录

- 基线单测 7/7；修复版 `npm test` 19/19；`npm run check` 五个 JS/MJS 文件语法检查通过，`git diff --check` 通过。
- 隔离集成已覆盖真实加载、两种原生生成接口、草稿、确认、失败恢复、持久化、自动开关、正文并发、移动视口；模型响应全部模拟。
- 最终真实隔离集成 20/20（8 次模拟模型请求，零页面脚本异常）。已人工检查移动视口截图。
- 经真实 `/api/extensions/install` 从本机智能 HTTP Git 镜像安装 0.1.0，再经 `/api/extensions/update` 更新到 0.1.1（4b5eaa1），随后整轮集成通过。这验证了原生云端安装/更新流程，不代表已从 GitHub 安装。
- 未使用或修改用户原酒馆 data、配置、角色卡、预设、世界书和聊天；未发起付费模型请求。
- 测试服务器、本机 Git HTTP 镜像及浏览器均已关闭。按用户后续清理要求，旧 `.local/sillytavern`、`.local/st-data`、生成缓存和旧截图已删除；仅归档 `test-results/baseline-v0.1.1/integration.json` 作为简要审计证据。旧环境指向日常酒馆 node_modules 的联接已先单独解除，原依赖目录保留。后续测试副本的运行依赖必须独立，不再采用该联接方式。
- 复用依赖时，酒馆原生头像缩略图的 WASM 加载出现服务器目录边界警告；未修改原生代码绕过它。测试范围为扩展与生成链路，不将头像缩略图计为通过。

## 历史：0.1.x GitHub 发布状态

目标：[TYMKAfan/User-Action-Assistant](https://github.com/TYMKAfan/User-Action-Assistant)，已通过 GitHub API 确认是现有公开仓库，默认 main；接管时远程为空、无 HEAD。

已于 2026-12-02 通过 SSH 发布 main 和 v0.1.1。发布标签指向 `9caf39315c3cd86f5fc9bce18de79ca21fde9dba`，未移动标签；首次推送的 main 为 `8617c6834fed10a436622b34f4a9a2c7abfa55b9`，后续提交仅补充发布及交接记录。Git 已设置 main 跟踪 origin/main。

用户明确要求配置 SSH 并同步：已创建本项目专用 Ed25519 密钥、限制私钥 Windows 文件权限，并设置仓库本地 core.sshCommand 和专用 known_hosts；未设置全局 Git 配置，未更改 ssh-agent 服务。主机指纹与 GitHub 官方文档一致。用户已登记有写权限的 Deploy key，SSH 返回 `Hi TYMKAfan/User-Action-Assistant! You've successfully authenticated`。私钥保存在用户 .ssh 目录，未进入项目。详见 docs/SSH-SYNC.md。

已在隔离酒馆通过原生 `/api/extensions/install` 从真实 HTTPS GitHub 地址安装 0.1.1，克隆到 `8617c68`；原生更新接口检查通过（当时 isUpToDate=true）。安装的 manifest、index、core、style 与本地逐一哈希一致。针对 GitHub 安装副本再次运行真实界面集成检查 20/20，通过两种原生生成接口等全部既有场景，8 次模型响应均模拟，零页面脚本异常。用户原酒馆仍未安装本插件。

随后 main 推送到 `31697b7c09d55cec0e598c33fe9571a11241f13e`，再次调用原生更新接口，实际将 GitHub 安装副本从 8617c68 拉取到该提交（isUpToDate=false，更新后 HEAD 与本地 main 相等），验证了真实后续更新。最终本次隔离服务器及浏览器均已关闭，18765/18766 无监听；原酒馆工作区仍仅有原先的未跟踪启动脚本。本段之后的提交仅补充此验收记录，不改变运行文件。

本地修复提交 `4b5eaa1`；最终文档及测试准备以本地 main / v0.1.1 为准。新仓库 .git 最初由沙箱账号创建，已通过校验后的元数据副本修复为用户所有，普通 Git 命令已恢复，无需全局 safe.directory 例外。提交使用 Codex 身份，接手设备应设置自己的提交姓名与邮箱。

## 多设备顺序接力

GitHub 为唯一共享代码仓库，每台设备单独 clone。正式接手前：

```powershell
git status --short --branch
git fetch origin
git switch main
git pull --ff-only origin main
# 阅读 AGENTS.md、HANDOVER.md 及相关 TASK 文档
npm test
npm run check
```

有未提交修改时先保存为小提交或明确交接，不直接 reset/clean。不能快进则检查两侧提交，不强推。未通过首次认证的设备可用 HTTPS 只读克隆；写入优先配置自己的 SSH key，不能跨设备复制私钥。

结束或换设备前：检查差异及敏感文件，运行检查，更新 HANDOVER.md（含实际测试、遗留问题和下一步），提交，再 `git push origin main`。发布时再推审核过的新语义版本标签；普通开发无需每次打标签。同步失败必须记录本地提交及未推送状态，不能声称远端已有代码。不要同步 Codex 对话或私人酒馆数据。

## 历史：0.1.1 发布后的计划

1. SSH 配置及部署公钥登记已完成，认证通过。不要在聊天粘贴私钥或 Token。
2. main 及 v0.1.1 已推送，远端提交与标签目标已核对。后续常规开发只推 main，发布新版本再建新标签。
3. 真实 GitHub HTTPS 云端安装、更新检查及发布副本集成测试已完成。安装地址为本节上方目标仓库 HTTPS 地址；手动更新后刷新酒馆页面。
4. 用户明确要求开发不得影响日常酒馆：所有安装、运行和配置写入仅限本项目测试目录，不在日常酒馆安装或验收。真实服务商测试仍须另有授权及预算。
5. 本机测试连接不是实际使用配置；0.2.0 已按本文件顶部记录实现独立 API/模型及会话凭据。下一步为真实 API 隔离联调与安全密钥持久化评估，原生连接配置选择继续暂缓。

## 历史：0.1.1 整理与清理

- 用户已确认删除 `TASK-001.md`，本轮提交其删除；保留 Git 历史，不移动已发布的 v0.1.1 标签。
- 删除旧隔离程序、虚构测试数据、缓存和旧截图，共 1314 个文件、92,586,412 字节（约 92.6 MB）。项目内不再保留常驻隔离实例；需要时按 docs/TESTING.md 重建。
- 保留正式测试源码与项目文档；仅将 1038 字节历史集成结果移至 `test-results/baseline-v0.1.1/integration.json`。该目录继续被 Git 忽略。
- 新的开发边界和独立连接优先级已写入 AGENTS.md、测试说明及 v0.2.0 设计。本轮不改变运行代码或插件版本。
- 本轮 `npm test` 19/19、`npm run check` 五项语法检查及差异检查通过；未重跑真实集成测试，20/20 是归档的历史结果。清理后没有常驻测试酒馆，下一次集成需在项目内独立重建。
