# 开发、安装分支与换机发布

## 分支职责

| 分支 | 内容 | 使用者 |
| --- | --- | --- |
| main | 完整源码、测试、开发脚本和交接文档 | 开发设备 |
| release | manifest.json、index.js、core.js、connection.js、style.css、README.md | 酒馆安装与更新 |

GitHub 默认分支已设为 release，普通用户粘贴仓库链接即可安装精简内容；2026-12-02 已用远端 Git HEAD 和未指定分支的原生安装核对。默认分支只影响未指定分支的新克隆，已经安装 main 的用户需自行在酒馆扩展管理中切换至 release。

release 与 main 使用相同运行代码，不是额外开发的一套功能。发布脚本从已提交的 main 提取固定白名单，根 README 由 docs/INSTALL.md 生成，记录版本和源提交。首次 release 不继承 main 历史，后续提交以此前 release 为父提交，因此可以正常快进更新；不能把 main 直接合并进 release。

## 新设备接手

即使 GitHub 默认 release，开发设备也必须显式克隆 main：

```powershell
git clone --branch main https://github.com/TYMKAfan/User-Action-Assistant.git SillyTavern-User-Action-Assistant
cd SillyTavern-User-Action-Assistant
git status --short --branch
git fetch origin
git pull --ff-only origin main
npm test
npm run check
```

先阅读 AGENTS.md、HANDOVER.md 和本文件，按该设备环境清单找到 Node.js 22+ 与 Git。不要把本机绝对工具路径当成其他设备的默认值；没有运行时 npm 依赖，不需要 npm install。GitHub 新建 PR 也会默认以 release 为目标，开发 PR 应显式选择 main。

写入前配置自己的提交身份和独立 SSH 认证，见 [SSH 与多设备同步](SSH-SYNC.md)。每台设备创建自己的密钥并登记公钥，不复制旧设备私钥。SSH Deploy key 可用于 Git 推送，不等于 GitHub 仓库管理 API 的账号权限。

不要复制 `.local/`、`test-results/`、酒馆用户数据、AutoClaw 凭据或其他私有配置。需要真实酒馆测试时，只在当前项目内部重建隔离实例，按 [测试说明](TESTING.md) 配置本机路径。

## 日常开发同步

在 main 开发、测试并提交，再推送 main；这不会自动更新 release。交接前更新 HANDOVER.md，记录准确的已测/未测事项。工作区有改动时先保存和交接，不直接 reset/clean，也不强推。

通用 API 协作接入由用户选择后暂缓，尚未提供接入参数；下一设备应先阅读 AutoClaw 核查记录，不要重试已报 1113 的 Coding Plan，也不要把 CLI 登录成功当成协作验收通过。

## 发布精简安装分支

先确认工作目录为 main，已提交所有需要发布的改动，且 main 已同步至远端。合入修改前需完成适用的隔离集成测试。

```powershell
git switch main
git fetch origin
git pull --ff-only origin main
# 初次接手且本地还没有 release 时：
git branch release origin/release
# 已有本地 release 时使用下面这条替代上一条，只允许快进：
# git fetch origin release:release

npm run release:check
npm run release:prepare
git show --stat release
git ls-tree -r --name-only release
git push origin main
git push origin release
```

release:check 只核对已提交源码；release:prepare 先运行单测与语法检查，再准备本地 release，不自动推送、不改 GitHub 设置、不切换当前分支、不改开发索引。它要求干净的 main 工作区、manifest/package 版本一致、所有本地模块依赖都在白名单内。脚本临时索引位于本项目 `.local/`，结束删除。

推送冲突意味着另一设备可能已发布：重新 fetch、核对源提交与 release 历史，确认后再准备，不使用 force。不要把 ZIP 或 `.gitattributes export-ignore` 当作原生 Git 安装的文件过滤机制。

需要新功能版本时同步 manifest/package/文档版本，验收后再创建新的语义化版本标签。现有 v0.1.1、v0.2.0 标签不移动；后续安装版本标签可以指向经过验收的 release 提交，通过 README 中的 Source-Commit 追溯 main 源码。

## 云端安装与更新验收

测试仍完全在项目内隔离酒馆进行，可在原集成环境变量之外增加：

```powershell
$env:ST_EXTENSION_GIT_URL = 'https://github.com/TYMKAfan/User-Action-Assistant'
# 默认分支切换前临时指定；切换后应删除此变量以验证用户留空安装：
# $env:ST_EXTENSION_BRANCH = 'release'
npm run test:integration
```

这会跳过本地运行文件复制，改用原生 /api/extensions/install 从 GitHub 克隆，重新加载真实面板并调用更新接口；再验证实际分支为 release、Git 跟踪文件恰为六项，并运行既有两组集成测试和运行文件哈希比对。测试源仍来自只读的可信 SillyTavern，测试依赖使用独立副本。

本次更新接口若返回已最新，只能记录“更新检查通过”；不能把它称为拉取了新提交。发布测试另覆盖 release 连续提交的父子关系与可快进更新。结果与实际验收阶段见 HANDOVER.md，简要产物在被忽略的 test-results/release 中。

## 默认分支的管理权限

需要仓库管理员在 GitHub Settings → General → Default branch 中选择 release 并确认；也可使用具有对应仓库管理权限的正常 GitHub API 认证操作。Git 推送成功不代表默认分支已切换，必须通过 git ls-remote --symref origin HEAD 或正常可访问的公开仓库 API default_branch 核对；API 限流时不得把空结果登记为成功。

## 2026-12-02 实际验收

- 远端 HEAD 指向 release；隔离酒馆未传 branch 参数，原生安装实际选择 release，六项文件、真实面板加载及更新接口检查通过。公开 REST 当时匿名限流，未把 REST 查询记为成功。
- 单测 33/33、语法检查 14 项、原有功能集成 20/20、独立代理集成 27/27 及五项运行文件哈希通过，模型均模拟。
- 首次安装的 release 为 764862f；后续 e86aa30 仅更新 README，源为 main 的 bb266d9。另用旧的 GitHub HTTPS 浅克隆实际拉取并快进至 e86aa30，更新后六项文件及运行哈希通过。原生更新接口当时已最新，不能把这两种验证混称为原生接口拉取新提交。
- 本轮不改插件 0.2.0 版本和已有标签，后续 main 的交接记录可以领先 release；只需确保发布运行文件对应已验收源码。
