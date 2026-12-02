# User 行为决策助手 0.1.0

SillyTavern 浏览器端第三方扩展。根据玩家偏好、行为规则、近期剧情和可选资料生成 User 下一步输入候选。只填入输入框，不自动发送。无需 npm install 或额外 API 密钥。

## 安装

1. 解压 ZIP，保留 User-Action-Assistant 文件夹。
2. 放入 SillyTavern/data/default-user/extensions/（其他账号用自己的 handle），或放入 SillyTavern/public/scripts/extensions/third-party/（所有用户）。二选一。
3. 重启酒馆服务，刷新浏览器。扩展管理中确认已启用，聊天输入框上方会出现面板。扩展设置中可找到同名设置。
4. 删除目录并重启可卸载；酒馆扩展配置可能仍保留在用户 settings.json 的 extension_settings 对应项中。

## 默认行为

- 手动点击“生成 / 换一批”，生成 5 项；默认使用独立决策模式、行动意图形式、最近 3 条非系统消息，历史最多 12000 字符。
- User 偏好和行为规则分别填写；可使用其他提示词字段补充手动总结。
- 已有内置 Summarize 注入（1_memory）优先读取，缺失时尝试聊天消息 extra.memory。不会主动生成总结。独立模式下可关闭读取；上下文模式的原生上下文仍可能含总结。
- 独立模式可读取当前 User 人设、单人角色卡描述/性格/场景。选择其他注入时先点击查看可用注入键，再逐行填入准确键名；只读文本，不执行任何脚本。键名和内容依赖当前扩展是否实际注册注入。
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

独立模式使用 SillyTavern.getContext().generateRaw({prompt, systemPrompt, responseLength, trimNames:false})；上下文模式使用 generateQuietPrompt({quietPrompt,responseLength})。两者复用当前连接和模型，独立模式不主动加载完整正文预设/世界书，但仍可能受酒馆请求处理、采样设置及第三方扩展拦截影响。上下文模式更可能与正文预设冲突，且酒馆可能截断上下文。手动补充提示词和选中的注入、角色卡、历史等会随决策请求发送到你当前连接的模型服务。没有额外外部请求或遥测。

输出采用 JSON 并支持围栏、options 对象和编号列表后备；模型有时不遵循格式或数量。字符上限仅限历史，不是总 token 限制，长总结或大段提示词可引起上下文溢出，请减少长度。选项全局配置按酒馆用户保存，动态候选仅在页面会话内存在。没有独立 API 连接配置或按角色保存的偏好。群聊独立模式只取历史/人设/总结等，不自动汇集所有成员角色卡。未部署到真实 SillyTavern 实例；已进行 Node 语法检查和七项纯逻辑单元测试，真实 UI、网络请求与自动生成时序仍需在用户版本中验证。

开发测试：在本目录运行 `npm test`（Node.js 18+，无需安装依赖）。

参考：
- https://docs.sillytavern.app/for-contributors/writing-extensions/
- https://github.com/SillyTavern/SillyTavern/blob/release/public/scripts/st-context.js
- https://github.com/SillyTavern/SillyTavern/blob/release/public/scripts/extensions/memory/index.js
