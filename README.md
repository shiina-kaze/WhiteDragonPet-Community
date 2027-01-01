<p align="center"><img src="分层骨骼/AppIcon.png" width="116" alt="桌伴工坊图标，一只兔子探出电脑窗口"></p>

# 桌伴工坊 · PetStudio

四位能聊天、会走跑的桌面伙伴，陪你听歌、看任务进度。也可以用内置工具，把自己的立绘做成第五位伙伴。

[下载 Mac 3.0.0 · Apple 芯片](https://github.com/shiina-kaze/WhiteDragonPet-Community/releases/download/v3.0.0/PetStudio-arm64.dmg)　·　[下载 Windows 3.0.0 · x64 安装包](https://github.com/shiina-kaze/WhiteDragonPet-Community/releases/download/v3.0.0/PetStudio-3.0.0-win-x64-Setup.exe)　·　[角色制作指南](docs/角色制作.md)　·　[源码构建](分层骨骼/说明.md#构建与验证)

![Mac 3.0.0 实机画面。上排听音室，下排办公桌，从左到右是小白龙、小基米、小肥鱼和小克。](docs/cover.png)

| 功能 | 可以做什么 |
| --- | --- |
| 四位伙伴 | 小白龙住在月窗书房，小基米住在观星台，小肥鱼住在海底舱，小克住在山间电台。每个人有独立的记忆、聊天和声音。 |
| 2D 骨骼动作 | 42 张图层、33 个骨骼节点驱动走路、跑步、转身和挥手。点眼睛会单眼眨眼，拖动后松手会落地。 |
| 听音室与办公桌 | 播放 Apple Music 或 Windows 系统媒体时托腮听歌，工作时敲键盘。可跟随 Codex、Antigravity 或指定应用切换场景。 |
| 多模型聊天 | 接入 OpenAI、Claude、Gemini、DeepSeek、通义千问、GLM 等，也能用本机 Codex。聊天、看图和连接测试自动累计用量与费用。 |
| 语音配音 | 试听免费 Edge 中文神经语音、Mac 或 Windows 离线语音、OpenAI 兼容接口或百炼 CosyVoice，按角色调音量和语速。 |
| 角色制作 | 内置 `$layered-pet-rig`，从立绘校准、拆层绑骨到同场试片、PSD 和导入包都能自己做。 |

## Windows 安装与使用

在 Windows 10 2004 及以上版本或 Windows 11 x64 上，先退出旧版，再运行 `PetStudio-3.0.0-win-x64-Setup.exe`。安装包自带 .NET 和 Edge 语音组件，缺少 WebView2 时需联网安装。沿用旧版的角色设置和聊天记录，每次启动默认小号。

双击托盘图标打开通讯录。点头像聊天，点齿轮设置接口、声音和工作站。右键伙伴可以散步、换方向或调整大小，滚轮可微调。选择「自动 · 优先 Edge」后，网络不可用时改用 Windows 系统语音。只想离线朗读可直接选 SAPI。详见 [Windows 构建与验收](Windows/README.md)。

<p align="center"><img src="docs/win-preview.png" width="335" alt="Windows 通讯录与桌面分工">　<img src="docs/win-billing.png" width="345" alt="Windows 用量统计与模型单价，使用隔离示例数据"></p>

![Windows 11 实机同屏。小白龙与小基米办公，小肥鱼听歌，小克自由活动。](docs/win-desktop.png)

## 5 分钟上手

1. **在 Mac 上安装。** 需要 Apple 芯片和 macOS 14 或更高版本。打开 `PetStudio-arm64.dmg`，把「桌伴工坊」拖到「应用程序」，推出安装盘后启动。应用未做 Apple 公证。旧版用户请先退出旧应用，安装到原来的应用程序目录，确认新版读取到记录后移除旧应用。原有角色、聊天和工作站沿用。
2. **请伙伴出来。** 点击 Mac 菜单栏的爪印或双击 Windows 托盘图标，打开通讯录。右侧开关控制显示，点「集合」把伙伴叫回桌面。点击鞋子，或右键选「散步」，先体验动作，无需密钥。
3. **试试房间。** 在通讯录底部选「听音室」或「办公桌」。切回「自动」恢复分工。小白龙跟随 Codex，小基米跟随 Antigravity。为小肥鱼、小克或导入角色选应用，请进入「齿轮 → 陪伴与记忆 → 专属工作站」。
4. **开口聊天。** 点头像，输入「现在几点」试试本机指令。再点齿轮进入「用量与接口」，选服务商、保存密钥，从自动拉取的「语言模型」列表中选择模型并测试连接。列表旁的刷新按钮可重新获取。也可选「Codex · 本机登录」。用加号或「附图」发送图片。
5. **选声音。** 进入「语音配音」，选音色，点「试听台词」。打开「自动朗读回复」后，聊天回复优先于触碰台词。小白龙还支持麦克风唤醒和连续追问。

<p align="center"><img src="docs/contacts.png" width="325" alt="四位伙伴的通讯录">　<img src="docs/import.png" width="325" alt="导入纸鸢后的五人通讯录"></p>

![听歌、办公、自由活动的伙伴同时在桌面上](docs/stations.png)

## 用量与声音

<p align="center"><img src="docs/billing.png" width="325" alt="用量分时统计与每百万 Token 单价">　<img src="docs/voice.png" width="325" alt="按角色选择语音引擎、音色、音量与语速"></p>

截图使用隔离的示例数据。统计可切换当前角色和全部角色。每小时预估按当前角色的聊天与看图频率、当前模型单价计算。输入、输出和缓存读取均可按人民币每百万 Token 编辑。未返回用量的请求和本机 Codex 单列估算次数。模型价格、阶梯计费和套餐额度以服务商账单为准。

所有伙伴默认使用 Edge「云夏 · 少年音」。切换到「自动」后，Edge 连接失败时会改用系统语音。在线引擎会收到朗读文字，选择系统语音可离线朗读。自动朗读默认关闭，语音费用与模型对话分开。详见 [Mac 使用说明](分层骨骼/说明.md)。

## 用 `$layered-pet-rig` 做自己的角色

在 Mac 菜单栏或 Windows 托盘菜单中选择「Codex 角色制作」并启用，然后在 Codex 新对话中输入下方需求。随应用安装的工具会一起更新。也可下载 [独立 Skill](https://github.com/shiina-kaze/WhiteDragonPet-Community/releases/download/v3.0.0/layered-pet-rig.zip)。

> 用 $layered-pet-rig 做一位雨后邮差。海盐绿短雨衣、橙色斜挎包，保留系列的短腿大鞋。先给我看全身立绘和比例校准图。等我选定后，再拆层绑骨，给我看四人同场和单人近景的走跑、折返、眨眼。最后做雨天邮局房间，交付分层 PSD、角色 ZIP 和离线预览。

![四位伙伴的走路和挥手实机动作](docs/actions.png)

先试导入也可以。下载 [纸鸢角色包](https://github.com/shiina-kaze/WhiteDragonPet-Community/releases/download/v3.0.0/paper-crane.zip)，保留 ZIP，在「通讯录 → 导入」里核对作者和简介后点「添加伙伴」。纸鸢借用龙帽原画，演示独立台词与房间。[离线预览](https://github.com/shiina-kaze/WhiteDragonPet-Community/releases/download/v3.0.0/paper-crane-preview.html)支持暂停、逐帧和镜像。

### 工具与目录清单

| 位置 | 用途 |
| --- | --- |
| [Windows](Windows/) | .NET 10 桌面宿主、WebView2、语音和用量模块。运行 `Windows/build.ps1 -Installer` 构建 x64 安装包。 |
| [分层骨骼](分层骨骼/) | Swift 宿主、WebKit 播放器、模型接口、语音与用量模块。运行 `build.zsh` 构建，`package.zsh` 制作 DMG。 |
| [cast](分层骨骼/cast/) · [room](分层骨骼/room/) | 角色设定、31 组事件台词、房间与设备素材。 |
| [制作 Skill](skills/layered-pet-rig/SKILL.md) | `guide.py` 校准 16 项比例，`bind.py` 绑定骨骼，`reel.py` 同场试片，`review.py` 按帧复核。 |
| [pet.py](skills/layered-pet-rig/scripts/pet.py) | 管理定稿、初始化工程、校验图层与隐私、打包角色、导出离线预览。 |
| [图标源稿](分层骨骼/AppIcon.svg) | `node 分层骨骼/icon.mjs` 生成 1024 px PNG 和七档 Windows ICO，构建时生成 ICNS。 |

[角色标准与复核](docs/角色标准与复核.md) · [动作验收表](skills/layered-pet-rig/references/acceptance.md) · [导出和投稿](CONTRIBUTING.md) · [发布文件与 SHA-256](https://github.com/shiina-kaze/WhiteDragonPet-Community/releases/tag/v3.0.0)


## 致谢与开源许可（Acknowledgments & Licenses）

**核心 2D 骨骼渲染引擎**　感谢 Misakago 开源的 [LangCore Live2D Studio](https://github.com/Misakago/langcore-live2d-studio)。桌伴工坊基于 `8a6bf9286dbd` 适配渲染器与清单解析，遵循 [GNU AGPL v3](LICENSE)，保留上游 [LICENSE](分层骨骼/vendor/langcore/LICENSE) 和 [NOTICE.md](分层骨骼/vendor/langcore/NOTICE.md)。

**产品灵感与交互参考**　感谢 B 站 UP 主 [小肥鱼今天也在搁浅](https://space.bilibili.com/3747598582156183) 的 [《正太小肥鱼桌宠beta版》（BV1Cemmz3EjN）](https://www.bilibili.com/video/BV1Cemmz3EjN)，为桌面陪伴、API 费用估算和语音朗读带来启发。更多第三方许可见 [NOTICE.md](NOTICE.md)。
