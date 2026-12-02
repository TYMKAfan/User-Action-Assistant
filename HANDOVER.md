# 开发交接

更新：2026-12-02。当前修复版 0.1.1；移交基线 0.1.0 保存在 `efe09cc`，没有可恢复的旧 Git 历史。

## 已完成

- 源码/资料审计，本机 SillyTavern 1.19.1（82b64a45）原生接口核验。
- 最小修复与新增入口、配置、安全边界回归测试；真实隔离酒馆的模拟网络集成测试。
- README、AGENTS、CHANGELOG、审计、测试说明与 v0.2.0 设计。
- 新建本地 main；SSH origin：`git@github.com:TYMKAfan/User-Action-Assistant.git`。

## 验证记录

- 基线单测 7/7；修复版 `npm test` 19/19；`npm run check` 五个 JS/MJS 文件语法检查通过，`git diff --check` 通过。
- 隔离集成已覆盖真实加载、两种原生生成接口、草稿、确认、失败恢复、持久化、自动开关、正文并发、移动视口；模型响应全部模拟。
- 最终真实隔离集成 20/20（8 次模拟模型请求，零页面脚本异常）。已人工检查移动视口截图。
- 经真实 `/api/extensions/install` 从本机智能 HTTP Git 镜像安装 0.1.0，再经 `/api/extensions/update` 更新到 0.1.1（4b5eaa1），随后整轮集成通过。这验证了原生云端安装/更新流程，不代表已从 GitHub 安装。
- 未使用或修改用户原酒馆 data、配置、角色卡、预设、世界书和聊天；未发起付费模型请求。
- 测试服务器、本机 Git HTTP 镜像及浏览器均已关闭。按用户后续清理要求，旧 `.local/sillytavern`、`.local/st-data`、生成缓存和旧截图已删除；仅归档 `test-results/baseline-v0.1.1/integration.json` 作为简要审计证据。旧环境指向日常酒馆 node_modules 的联接已先单独解除，原依赖目录保留。后续测试副本的运行依赖必须独立，不再采用该联接方式。
- 复用依赖时，酒馆原生头像缩略图的 WASM 加载出现服务器目录边界警告；未修改原生代码绕过它。测试范围为扩展与生成链路，不将头像缩略图计为通过。

## GitHub 发布状态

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

## 发布完成与后续

1. SSH 配置及部署公钥登记已完成，认证通过。不要在聊天粘贴私钥或 Token。
2. main 及 v0.1.1 已推送，远端提交与标签目标已核对。后续常规开发只推 main，发布新版本再建新标签。
3. 真实 GitHub HTTPS 云端安装、更新检查及发布副本集成测试已完成。安装地址为本节上方目标仓库 HTTPS 地址；手动更新后刷新酒馆页面。
4. 用户明确要求开发不得影响日常酒馆：所有安装、运行和配置写入仅限本项目测试目录，不在日常酒馆安装或验收。真实服务商测试仍须另有授权及预算。
5. 现有本机连接配置不是实际使用配置，下一版改为优先评估插件独立 API 地址、模型及参数，内置代理/密钥管理作为底层能力；选择原生连接配置暂缓。不要求用户预先配置酒馆连接。功能仍未实现，下一步先核验请求参数和凭据是否可靠隔离。

## 本轮整理与清理

- 用户已确认删除 `TASK-001.md`，本轮提交其删除；保留 Git 历史，不移动已发布的 v0.1.1 标签。
- 删除旧隔离程序、虚构测试数据、缓存和旧截图，共 1314 个文件、92,586,412 字节（约 92.6 MB）。项目内不再保留常驻隔离实例；需要时按 docs/TESTING.md 重建。
- 保留正式测试源码与项目文档；仅将 1038 字节历史集成结果移至 `test-results/baseline-v0.1.1/integration.json`。该目录继续被 Git 忽略。
- 新的开发边界和独立连接优先级已写入 AGENTS.md、测试说明及 v0.2.0 设计。本轮不改变运行代码或插件版本。
- 本轮 `npm test` 19/19、`npm run check` 五项语法检查及差异检查通过；未重跑真实集成测试，20/20 是归档的历史结果。清理后没有常驻测试酒馆，下一次集成需在项目内独立重建。
