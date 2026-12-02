# AutoClaw 非图形协作接入核查

核查日期：2026-12-02。**尚未跑通真实任务，暂不能作为已验收的开发工作流使用。** 插件运行代码及版本未改变；本记录用于其他设备复现边界、识别阻塞，避免重复假定桌面登录与 CLI 额度互通。

## 本机接口检查

- 已运行的桌面端：AutoClaw 2.6.0.530。安装包的 `resources/app/package.json` 标识桌面应用；下述入口属于应用随附组件，未另行安装。
- 随附 Node：`<AutoClaw安装目录>/resources/vendor/node/node.exe`。
- 随附 CLI：`<AutoClaw安装目录>/resources/vendor/zcode/zcode.cjs`；`--version` 实测为 0.17.1，`--help` 正常退出。
- 帮助列出 `--prompt`、`--cwd`、`--mode`、`--resume`、`--json` 和 stdio `app-server`。仅帮助可用不代表模型调用、JSON 成功格式、审批交互和会话续接已验收。
- `--prompt` 默认模式为 yolo，开发接入必须显式指定权限模式。`--cwd` 不等于操作系统文件沙箱；外部 CLI 不会自动继承 Codex 的审批和目录限制。

其他 Windows 设备可以先使用本机实际路径只读核对：

```powershell
$autoClawInstall = '替换为本机 AutoClaw 安装目录'
$autoClawNode = Join-Path $autoClawInstall 'resources\vendor\node\node.exe'
$autoClawCli = Join-Path $autoClawInstall 'resources\vendor\zcode\zcode.cjs'
& $autoClawNode $autoClawCli --version
& $autoClawNode $autoClawCli --help
```

不能假定其他版本仍具有相同内部路径或调用约定；升级后重新核对。上述为实测的随附入口，不将其称为厂商已承诺兼容的外部 SDK。

## 隔离与授权检查

本轮通过独立子进程环境把 CLI 状态定位到项目 `.local/autoclaw/`，没有修改全局环境变量、桌面配置、用户默认 `.zcode` 或日常酒馆：

| 子进程环境项 | 项目内位置或用途 |
| --- | --- |
| `ZCODE_DATA_BASE_DIR` | `.local/autoclaw/data`，内含 `.zcode/v2` 的提供商配置和加密凭据 |
| `USERPROFILE`、`ZCODE_HOME` | `.local/autoclaw/home`；实测 CLI 数据库和日志落入其 `.zcode/cli` |
| `ZCODE_STORAGE_DIR` | `.local/autoclaw/storage`；实测 rollout 落入此处，单独设置它不足以隔离全部数据 |
| `APPDATA`、`LOCALAPPDATA` | 各自的项目内目录 |
| `TEMP`、`TMP`、`TMPDIR` | `.local/autoclaw/tmp` |
| `NODE_DISABLE_COMPILE_CACHE` | `1`，避免新增编译缓存 |

系统凭据库在本次沙箱中不可用。CLI 报错明确支持 `ZCODE_CREDENTIAL_SECRET_FILE`；本轮使用项目内随机口令文件，并限制其 Windows ACL。口令值未输出，不能把这类文件作为测试夹具或共享配置提交。

`login bigmodel --no-browser --no-color` 的 OAuth 初始化在沙箱外重试成功，用户自行完成正常浏览器授权。加密凭据保存在本项目私有目录；未读取、复制或解密桌面端凭据。首次授权仍需要用户参与，不能称为全程无交互。

授权后 CLI 自动选择 `account:bigmodel-individual-coding-plan/GLM-5.3`。**登录成功只能证明 CLI 授权成功，不能证明使用 AutoClaw 桌面套餐或共用其额度。** 不得从套餐名称、源码 schema 或同一登录账号直接推出计费互通。

## 真实任务检查

1. 干净状态下，以 `--mode plan --json` 请求固定文字 `UAA_CLI_PROBE_OK`，在生成前报告没有选择模型。
2. 正常授权后再次发送固定文字测试，服务商返回 HTTP 429、业务码 `1113`，含义为余额不足或无可用资源包。任务失败，未取得成功 JSON 回包。
3. 尝试 `--prompt '/model'` 查询模型时，本版实际将其作为普通模型输入，同样触发生成并被 `1113` 拒绝。该尝试对无头模式的判断有误；停止重试，不再用 TUI 斜杠命令代替管理接口。

本轮有两次真实模型请求尝试，均被服务商拒绝；不能据此确认账单是否扣费。未发送私人聊天、角色卡、偏好或项目源代码，未购买套餐或充值。

**仍未验证：** 成功模型回包、成功 JSON schema、会话续接、文件修改、审批处理、长任务取消、桌面额度调用，以及完整开发任务的审查和合入。

## 已转交的 AutoClaw 只读核查

用户选择先核查桌面额度入口。转交 AutoClaw 时要求只返回非敏感信息，不改设置、不登录、不派单、不搬运凭据：

1. 桌面当前可用模型对应的计费产品与提供商类型是什么？与 CLI 自动选择的 BigModel Individual Coding Plan 是否为同一产品？区分源码依据与实际账户验证。
2. 是否存在正式支持的 CLI、本地 API、MCP 或协议入口，允许外部宿主使用桌面产品的可用额度？请提供实际入口、正常授权方式和依据；不以单纯启动另一个 app-server 作为额度可用的证明。
3. 如果存在，请给出仅返回固定标记的最小调用示例，说明如何指定项目内状态/工作目录、权限模式和结果返回；不要在示例中放入真实 Token、Cookie、Key 或 OAuth 临时参数。
4. 如不存在，请明确说明独立 CLI 是否必须另有 Coding Plan/API 资源；不要复制桌面凭据、共用数据库、调用令牌提取接口或绕过宿主校验。`--surface desktop` 是否仅影响呈现也需核实，不能据其名称假定登录或计费互通。

## 后续反馈与官方文档复核

2026-12-02 用户转交 AutoClaw 的只读核查结果后，进一步区分以下事实来源：

- **本项目实测：** CLI 已完成授权，自动选择了上文所记的 Coding Plan / GLM-5.3，真实请求被 1113 拒绝。加密凭据位于项目 `.local/autoclaw/data/.zcode/v2/credentials.json`，不是默认 `~/.zcode`。本轮仅再次核对文件存在，未读取凭据值。对方检查默认目录后给出的“CLI 未登录、GLM-5.3 配置无证据”不适用于本项目隔离实例；不要为此重新登录或写入默认用户目录。
- **AutoClaw 反馈，未由本项目另查其私人日志：** 桌面端使用 `zwork-managed` / `zai_glm-5.3-flash`，走桌面托管通道；它报告未找到可供外部宿主直接使用桌面托管额度的正式本地入口。该反馈不等于对所有版本和所有接口作不存在性证明。
- **官方文档复核：** [ZCode Connect Models & Plans](https://zcode.z.ai/en/docs/configuration) 说明登录后可使用该账号关联的 GLM Coding Plan，并将 Coding Plan 与通用 API 资源包/余额分开介绍。其“同账号额度”说明针对 Coding Plan，不足以证明 AutoClaw 桌面托管积分、会员权益与独立 CLI 共享。页面当前示例模型及 UI 可能比本机随附 CLI 更新，应以实际版本核对命令。
- **未验收能力：** 对方提到的成功 JSON 内容、返回会话 ID、桌面 remote-control/Bot 渠道和托管积分扣费均未在本项目验证。不得把帮助说明或文本示例登记为测试通过。

对方示例指向另一个项目 AI-RP-Lite，不在本任务的写入/测试授权范围；本项目未执行该示例，继续只在当前项目的隔离目录操作。

当前结论：随附 CLI 的独立授权和服务商连接可用，但模型任务受 Coding Plan 资源阻塞；尚无已验收的“外部程序自动使用桌面托管积分”的链路。暂停余额不足请求，不充值，不为复用积分提取桌面凭据，也不自行绑定第三方 Bot 或遥控渠道。

用户随后已选择通用 API，但明确暂不接入，先完成双分支同步并转移开发设备。目前未提供通用 API 参数，协作仍未跑通；新设备按 HANDOVER.md 继续，不复制本机授权状态或重试资源不足的 Coding Plan。文件交接和无人值守流程均未验收。

## 后续验收与跨设备复用

获得可用且已授权的模型入口后，按顺序验证：固定文字成功 → 实际 JSON 结构 → 独立会话续接 → 项目内虚构文件修改 → 审批/超时/失败恢复 → 一个小开发任务的提交及审查。先使用最薄的调用脚本；仅在一次性模式不能满足已验证需求时实现常驻协议宿主。

全部通过后再发布可复用的启动脚本及完整操作流程，并将实际命令、版本约束、测试和清理方式写入文档。暂不把本记录中的待验收方案当成已完成能力。

代码和通用文档通过 Git 共享。每台设备重新发现安装路径、重新核对版本并独立授权；不得跨设备复制私钥、CLI 加密凭据、加密口令、私人会话或整个 `.local`。开发保持单一写入者，执行者使用项目内隔离工作目录，审查通过后再合入 main。

## 文件与进程收尾

`.local/` 与 `test-results/` 已被 Git 忽略。仅保留后续接入需要的本机授权状态、加密口令和非敏感提供商配置，并在 `.local/autoclaw/README.md` 说明用途；原始回包、OAuth 初始化输出、失败会话数据库、rollout、日志、下载缓存及临时启动器清理。简要结果保存在 `test-results/autoclaw-interface-check.json`，不包含账号名、Token、Cookie 或临时授权链接。

临时 CLI/OAuth 进程已退出，不关闭用户原有桌面进程。实际是否完成这些收尾以本轮最终交接记录为准。
