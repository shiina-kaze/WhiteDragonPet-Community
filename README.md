# 小白龙 · 桌面伙伴

白发紫眼的小白龙，住在桌面上。平时他会跟着鼠标看，空闲半分钟就出发散步。点龙角、脸颊、手掌或尾巴，会得到不同的动作和回答。

**Mac 2.4.0**　[下载安装包、制作 Skill 和示例角色](https://github.com/shiina-kaze/WhiteDragonPet-Community/releases/tag/v2.4.0) · [使用与构建](分层骨骼/说明.md) · [分享作品](CONTRIBUTING.md)

![工作站与听音室](docs/stations.png)

| 桌面伙伴 | 房间 | 工作站 |
| --- | --- | --- |
| 小白龙 · ChatGPT | 月窗书房 | Codex，可显示任务数和待确认状态 |
| 小基米 · Gemini | 观星台 | Antigravity，应用启动时入座 |
| 小肥鱼 · DeepSeek | 海底舱 | 在角色设置中选择已安装的 Mac 应用 |

打开通讯录，点头像聊天，齿轮设置，右侧开关控制桌面显示。点办公桌上的显示器可切回对应应用。工作站和听歌同时运行时，伙伴们自动分工，只有一位时，其他状态显示在小窗里。自由拖动会有落地反应，拖动房间保持坐姿。真实专辑封面和备用月景共用一个画架。

新角色从通讯录顶部的「导入」添加，使用单个 ZIP 文件。角色行的「…」提供导出、投稿和 GitHub 发布。示例 paper-crane.zip 使用小白龙造型，演示独立台词、人设、工作站设置和换房间。制作与分享步骤见[投稿指南](CONTRIBUTING.md)。

适用于 Apple 芯片，macOS 14 起。打开 DMG，把小白龙拖入 Applications。应用使用本地临时签名，未做 Apple 公证。双击角色打开聊天，右键或菜单栏爪印管理动作与设置。普通桌面动作不消耗模型额度。

## 工程入口

- [分层骨骼](分层骨骼) 包含 Mac 原生宿主、绘制引擎、角色拆层、动作、API 和打包脚本。
- [角色设计](角色设计) 保留原始画稿和动作素材。
- [layered-pet-rig](skills/layered-pet-rig) 提供标定与绑定脚本。Release 中的 ZIP 另含实际生产用的拆层和驱动代码。
- 引擎取自 [LangCore Studio](https://github.com/Misakago/langcore-live2d-studio)，见 [源码说明](分层骨骼/vendor/langcore/NOTICE.md) 与 [许可](分层骨骼/vendor/langcore/LICENSE)。
