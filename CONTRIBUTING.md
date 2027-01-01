# 导入、更新和分享角色

## 第一次添加

在[发行页](https://github.com/shiina-kaze/WhiteDragonPet-Community/releases/tag/v3.0.0)下载 paper-crane.zip，保留压缩文件。在「通讯录 → 导入」选中它，核对作者、版本与人设，点「添加伙伴」。点头像聊天，点齿轮选工作站和对话服务。示例纸鸢沿用龙帽原画，展示独立的台词和房间。

![成功添加纸鸢后的通讯录](docs/import.png)

## 做一个新伙伴

按 [角色制作指南](docs/角色制作.md) 启用工坊内置的 layered-pet-rig 或使用独立版。先用图像模型画全身稿，确认具体版本后再拆层绑骨。导出前对照 [动作验收表](skills/layered-pet-rig/references/acceptance.md) 检查起步、膝盖、袖口、触碰和坐姿。

## 更新与排错

- 导入时选择角色 ZIP。压缩包根目录有 manifest.json、rig.json、skeleton.json、头像、房间、设备图和 parts 下 42 张 PNG。自制伙伴还可带一张 312 × 492 的 forearm.png。含这张图或 trailingTip 的角色包需要 2.6.1 或更新的工坊。完整工程、Skill 或离线 HTML 请另存。
- 如果提示同名或 ID 已存在，先核对旧角色。更新时，先用「… → 导出角色包」留底，给新包沿用 ID、提高版本号，再移除旧自制角色并重新导入。原 ID 关联的聊天和设置继续保留。
- 角色 ZIP 及展开后的内容各不超过 32 MiB，每张 PNG 不超过 8 MiB，每份 JSON 不超过 256 KiB。投稿前先实际导入一次，附正常站姿和一段步态或坐姿预览。

## 分享作品

- **发布到自己的仓库**　安装并登录 GitHub CLI 后，在角色行点「… → 发布到 GitHub」，输入你有写入权限的「用户名/仓库名」。核对目标及可见性后再确认。应用创建形如 pet-rain-bird-v1.0.0 的 Release，仅附加角色 ZIP。已发布的版本号不会被覆盖。
- **投稿到这里**　点「… → 导出并投稿」，保存 ZIP 后，在打开的 GitHub 表单中拖入 ZIP 或填自己的发布链接，附一张预览和素材授权范围，检查后提交。也可[直接打开投稿表单](https://github.com/shiina-kaze/WhiteDragonPet-Community/issues/new?template=character.md)。仓库私有期间，下载和投稿限获准访问者。
- **仅导出**　「… → 导出角色包」将 ZIP 保存在本地。聊天、记忆、接口密钥、工作站路径和设备权限不会随包转移。请只分享你有权分发的美术和文本。
