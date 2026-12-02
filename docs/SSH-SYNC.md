# SSH 与多设备同步

## 本机配置

2026-12-02 按用户要求配置本仓库专用 Ed25519 密钥。私钥位于当前 Windows 用户的 `.ssh/id_ed25519_user_action_assistant`，公钥为同名 `.pub`；私钥不放入项目、日志、测试或 Git 历史。密钥未设置口令，以支持本机自动 Git 操作；已移除继承权限，仅保留当前用户、SYSTEM 和 Administrators 的访问。未启用或更改系统 ssh-agent 服务。

Git 通过本仓库 `.git/config` 的 `core.sshCommand` 指定 Windows OpenSSH、专用 IdentityFile、IdentitiesOnly、独立 known_hosts 和严格主机核验。没有修改全局 Git 配置或其他项目的 SSH 配置。新设备的本地配置不会从 GitHub 自动同步，须单独配置自己的密钥。

已核对 [GitHub 官方主机指纹](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/githubs-ssh-key-fingerprints) 的 Ed25519 条目，并将官方主机公钥保存到用户 `.ssh/known_hosts_user_action_assistant`。不要用关闭 StrictHostKeyChecking 的方式处理认证失败。

## GitHub 登记

本机公钥应登记到目标仓库的 Settings → Deploy keys → Add deploy key，Title 建议标明设备，Key 使用 `.pub` 内容，开启 Allow write access 以允许 push。此 key 只绑定该仓库。登记、撤销及写入权限的含义见 [GitHub Deploy keys 文档](https://docs.github.com/en/authentication/connecting-to-github-with-ssh/managing-deploy-keys)。只上传公钥，不上传无扩展名的私钥。

远程地址：`git@github.com:TYMKAfan/User-Action-Assistant.git`。源代码安装地址：[HTTPS 仓库](https://github.com/TYMKAfan/User-Action-Assistant)。是否已经发布以 HANDOVER.md 为准。

## 每次接手和结束

接手时先处理自己的未提交改动，然后：

```powershell
git fetch origin
git switch main
git pull --ff-only origin main
npm test
npm run check
```

结束时更新 HANDOVER.md、检查待提交文件，提交需要移交的修改，然后：

```powershell
git push origin main
# 仅在发布一个已经审核的新版本时推对应标签：
git push origin v0.1.1
git ls-remote origin refs/heads/main refs/tags/v0.1.1
```

保留 main 上已有提交，不强推，不移动已发布标签。不要将任何其他项目的 SSH 私钥复制到本仓库。其他设备各自生成并登记自己的部署公钥，以便单独撤销某一台设备的访问。
