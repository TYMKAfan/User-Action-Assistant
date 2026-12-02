# User 行为决策助手 0.1.1

SillyTavern 浏览器端第三方扩展。根据玩家偏好、行为规则、近期剧情和可选资料生成 User 下一步输入候选。只填入输入框，不自动发送。无需 npm install 或额外 API 密钥。

## 安装

当前验证目标为 SillyTavern 1.19.1；manifest 以此为最低版本，较旧版本尚未验证。v0.1.1 已发布至 [TYMKAfan/User-Action-Assistant](https://github.com/TYMKAfan/User-Action-Assistant)，并在隔离酒馆通过真实 GitHub 安装和更新检查。发布记录见 [HANDOVER.md](HANDOVER.md)。

在酒馆的扩展管理中选择“从云端安装 / Install extension”，输入上述 HTTPS 仓库地址。默认安装到当前用户；刷新页面后检查面板。开发使用 SSH origin，安装用户使用 HTTPS 地址。后续在扩展管理中检查并执行更新，然后刷新页面；`auto_update:false` 仅关闭自动更新，不影响手动更新。ZIP 手工复制不包含 Git 元数据，无法按同一方式拉取更新。

手工安装：

1. 解压 ZIP，保留 User-Action-Assistant 文件夹。
2. 放入 SillyTavern/data/default-user/extensions/（其他账号用自己的 handle），或放入 SillyTavern/public/scripts/extensions/third-party/（所有用户）。二选一。
3. 重启酒馆服务，刷新浏览器。扩展管理中确认已启用，聊天输入框上方会出现面板。扩展设置中可找到同名设置。
4. 删除目录并重启可卸载；酒馆扩展配置可能仍保留在用户 settings.json 的 extension_settings 对应项中。

## 默认行为

- 手动点击“生成 / 换一批”，生成 5 项；默认使用独立决策模式、行动意图形式、最近 3 条非系统消息，历史最多 12000 字符。
- User 偏好和行为规则分别填写；可使用其他提示词字段补充手动总结。
- 已有内置 Summarize 注入（1_memory）优先读取，缺失时尝试聊天消息 extra.memory。不会主动生成总结。独立模式下可关闭读取；上下文模式的原生上下文仍可能含总结。
- 独立模式可读取当前 User 人设、单人角色卡描述/性格/场景。选择其他注入时先点击查看可用注入键，再逐行填入准确键名；按纯文本读取。插件仅在手写偏好、规则、补充提示词中主动展开酒馆宏，最终提示词中剩余的 `{{…}}` 会改用全角括号，避免原生接口再次执行外部资料中的宏。键名和内容依赖当前扩展是否实际注册注入。上下文模式还会经过酒馆自己的注入及宏处理，不能用插件的读取开关屏蔽原生上下文。
- 固定选项每行 `名称|实际输入`，例如 `询问|询问她目前的想法。`；也可直接写一行文本。更改后即时保存。固定选项无需调用 API。
- 点击候选默认追加；可设置覆盖，覆盖非空草稿前确认。候选不自动发送，切换聊天、编辑剧情或换一条回复后旧候选失效。
- 可启用正文结束后自动生成；默认关闭，避免额外费用；不保证兼容所有群聊、自动续写和第三方并行生成扩展。手动生成可作为后备。
- “提示词”按钮显示插件自身构建的决策请求；上下文模式中酒馆还会附加其原生提示词，此处并非完整 API 请求记录。

## 推荐配置示例

偏好：倾向主动推进交流；遇到分歧先考虑直接询问；优先符合 User 已经建立的人物形象，不强行制造冲突。

行为规则：
1. 如果 User 的要求未被满足，根据具体情况选择追问、要求解释或调整要求，不默认接受。
2. 不替其他人物决定反应；只给出 User 的下一步行为。
3. 除非剧情明确支持，不突然改变 User 的态度或目标。

输出形式：行动意图。适合使用第三人称全知、演绎展开、自由代写的正文预设；直接台词或混合形式也可切换。

## 生成接口与局限

独立模式使用 SillyTavern.getContext().generateRaw({prompt, systemPrompt, trimNames:false})；上下文模式使用 generateQuietPrompt({quietPrompt,responseLength})。两者复用当前连接和模型。1.19.1 的 `responseLength` 会临时修改原生共享设置，因此独立模式沿用当前连接的输出上限，插件的 token 设置仅用于上下文模式；上下文模式的忙碌和停止行为由酒馆原生生成流程管理。独立请求未完成时允许玩家主动发送正文，旧行为候选将失效；插件不拦截发送、回车、继续或切换回复，不自动取消其他扩展的请求。

独立提示词不等于独立 API：独立模式不主动加载完整正文预设/世界书，但仍可能受酒馆请求处理、采样设置及第三方扩展拦截影响。上下文模式更可能与正文预设冲突，且酒馆可能截断上下文。手动补充提示词和选中的注入、角色卡、历史等会随决策请求发送到你当前连接的模型服务。没有额外外部请求或遥测。

输出采用 JSON 并支持围栏、options 对象和编号列表后备；模型有时不遵循格式或数量。字符上限仅限历史，不是总 token 限制，长总结或大段提示词可引起上下文溢出，请减少长度。选项全局配置按酒馆用户保存，动态候选仅在页面会话内存在。没有独立 API 连接配置或按角色保存的偏好。群聊独立模式只取历史/人设/总结等，不自动汇集所有成员角色卡。原生接口不提供本插件可用的逐请求取消参数，切换聊天后会丢弃结果并等待原请求结束；不保证兼容所有第三方并发扩展。

2026-12-02 已在隔离 SillyTavern 1.19.1 中验证真实加载、两种原生生成接口、草稿保护、失败恢复、持久化、聊天事件、自动开关、正文并发和移动视口。模型网络响应均为模拟；尚未验证真实服务商的模型质量、流式群聊及全部社区扩展组合。详情见 [审计报告](docs/AUDIT-001.md)。

开发测试：在本目录运行 `npm test` 和 `npm run check`（Node.js 18+，无需安装依赖）。真实隔离测试运行方式见 [测试说明](docs/TESTING.md)。开发交接见 [HANDOVER.md](HANDOVER.md)，版本变化见 [CHANGELOG.md](CHANGELOG.md)，独立连接方案见 [v0.2.0 设计](docs/V0.2.0-DESIGN.md)。

参考：
- https://docs.sillytavern.app/for-contributors/writing-extensions/
- https://github.com/SillyTavern/SillyTavern/blob/release/public/scripts/st-context.js
- https://github.com/SillyTavern/SillyTavern/blob/release/public/scripts/extensions/memory/index.js
