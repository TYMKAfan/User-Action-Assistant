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
- 测试服务器及本机 Git HTTP 镜像已停止，18765/18766 均无监听，测试浏览器已关闭。已清理下载的上游临时副本、Git 归属修复备份、HTTP 镜像及失败截图；保留被忽略的 `.local/sillytavern`、`.local/st-data` 供复现，以及 `test-results/integration.json`、`isolated-mobile.png` 作为最终证据。原 node_modules 仅通过隔离目录联接复用，不得沿联接递归清理目标。
- 复用依赖时，酒馆原生头像缩略图的 WASM 加载出现服务器目录边界警告；未修改原生代码绕过它。测试范围为扩展与生成链路，不将头像缩略图计为通过。

## GitHub 发布状态

目标：[TYMKAfan/User-Action-Assistant](https://github.com/TYMKAfan/User-Action-Assistant)，已通过 GitHub API 确认是现有公开仓库，默认 main；接管时远程为空、无 HEAD。

尚未推送。已用 GitHub 官方公布的主机公钥完成 SSH 主机核验；认证返回 `Permission denied (publickey)`。当前没有可用 SSH 认证或 Git Credential Manager GitHub 登录。未创建密钥、未上传公钥、未修改账号授权。不要把空仓库链接作为已经可用的安装源。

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

## 首次发布待办

1. 用户完成 TYMKAfan 的 GitHub 认证。首选在本机生成专用 SSH key，仅公钥添加到 GitHub；不要在聊天粘贴私钥或 Token。也可明确选择现有 GCM 浏览器/设备登录及 HTTPS 推送。
2. 核对 `git remote -v`、`git log`、`git status`、账号权限，推 main 及经审核的 v0.1.1 标签。
3. 在隔离酒馆从 HTTPS GitHub 地址安装并执行更新；记录真实提交、标签及结果，再交接。
4. 用户私人酒馆中的安装由用户决定；真实服务商测试需先确认预算。下一阶段按 docs/V0.2.0-DESIGN.md 实施指定原生连接配置。
