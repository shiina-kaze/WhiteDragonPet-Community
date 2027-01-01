# 桌伴小屋

小白龙、小基米、小肥鱼和小克住在同一张桌面上。你可以让小白龙留意 Codex，让小基米陪你听歌，再把小克拖到屏幕边上散步。四位伙伴各有自己的房间、对话记录和设置。

[下载 Mac 2.6.2](https://github.com/shiina-kaze/WhiteDragonPet-Community/releases/download/v2.6.2/DeskMates-2.6.2-arm64.dmg) · [下载 Windows 2.4.0](https://github.com/shiina-kaze/WhiteDragonPet-Community/releases/download/v2.4.0/WhiteDragonPet-2.4.0-win-x64-Setup.exe) · [观看四人动作演示](https://github.com/shiina-kaze/WhiteDragonPet-Community/releases/download/v2.6.2/DeskMates-preview.mp4) · [自己做角色](docs/角色制作.md)

![四位伙伴的实机画面。上排是听音室，下排是办公桌，从左到右依次为小白龙、小基米、小肥鱼和小克。](docs/cover.png)

## 第一次打开

| 系统 | 安装与启动 |
| --- | --- |
| macOS 14 或更高版本，Apple 芯片 | 打开 DMG，把「桌伴小屋」拖到「应用程序」后启动。点击菜单栏的爪印可以找回通讯录。GitHub 下载包使用临时签名，尚未做 Apple 公证。 |
| Windows 10 2004 或更新版本、Windows 11，x64 | 运行安装程序，按提示安装 WebView2。当前 Windows 安装包是三人版 2.4.0，在开始菜单里仍叫「小白龙 · 桌面伙伴」。双击系统托盘图标打开通讯录。 |

Mac 更新时先退出小屋，将新版拖回原来的「应用程序」文件夹，在访达选择「替换」。如之前装在个人的 ~/Applications，仍放回那里。原有角色 ID 和设置目录沿用。已有名单会保留，在通讯录打开小克右侧的开关即可请他出来。下文截图与四人操作以 Mac 2.6.2 为准。


## 用 Codex 制作角色

Mac 版已经带上完整的角色制作工具。将小屋安装到「应用程序」并打开，在首次提示中点「启用」。在 Codex 新对话中输入 `$layered-pet-rig`，也可以从小屋的「爪印 → Codex 角色制作」复制示例指令。下次更新小屋，工具随之更新。

选「稍后」也能正常使用桌宠。想启用、查看状态、断开或修复链接，请回到同一个菜单。独立安装过同名工具时，小屋保留原文件。详见[安装与迁移](docs/角色制作.md)。

## 先试这三个动作

1. **请伙伴出来。** 点通讯录右侧开关，点「集合」让已显示的伙伴回到屏幕底部。点头像进入聊天，点齿轮调整这个角色的行为。所有人都收起后，菜单栏爪印仍可打开通讯录。
2. **让他走几步。** 点鞋可以走一小段，右键选「散步」让他来回走。拖住角色松手，看看他怎样落地。想停下时选「日常 · 自由活动」。
3. **换到房间里。** 在通讯录下方选「听音室」或「办公桌」。也可以右键指定某一位伙伴进入房间。切回「自动」恢复分工。关闭场景时，音乐和工作应用继续运行。

<p align="center"><img src="docs/contacts.png" alt="通讯录，四个角色各有设置、更多和显示开关" width="325">　<img src="docs/import.png" alt="导入示例角色纸鸢后的五人通讯录" width="325"></p>

## 一边工作，一边听歌

![三位伙伴同时工作、听歌和自由活动的实机画面](docs/stations.png)

| 伙伴 | 房间 | 工作站 |
| --- | --- | --- |
| 小白龙 · ChatGPT | 月窗书房 | Codex，可显示任务和待确认状态 |
| 小基米 · Gemini | 观星台 | Antigravity |
| 小肥鱼 · DeepSeek | 海底舱 | 在齿轮中选择本机应用 |
| 小克 · Claude | 山间电台 | 在齿轮中选择本机应用 |

- 在「角色设置 → 专属工作站 → 选择应用」给可自选的角色指定应用。启动对应应用，伙伴会到桌前。点显示器可切回工作窗口。任务提醒只显示状态，授权操作由你确认。
- 播放音乐后，空闲的伙伴会到听音室托腮听歌。点黑胶暂停或继续，点封面看歌曲信息。只有一位伙伴时，另一项任务会放到小窗。
- 如果没有自动入座，先切到「自动」，检查角色是否正在手动散步、停靠、睡觉或处于安静模式，再看齿轮里的自动场景开关。

## 聊天和本机功能

桌面动作、房间预览和导入示例可以先试，不需要填写模型密钥。想聊天时，点头像进入对话，再进齿轮选择服务商和模型，按接口要求填写密钥。已有本机 Codex 登录的用户可以选择「Codex · 本机登录」。每位伙伴可单独设置。

在 Mac 上可以试着输入「现在几点」「下一首」「散步」。语音唤醒词仍是「小白龙」。用到麦克风、音乐控制或「看前台窗口内容」时再按系统提示授权。看窗口功能使用本地文字识别。更多操作、权限和构建命令见 [Mac 使用说明](分层骨骼/说明.md)。

## 添加第五位伙伴

下载 [示例角色 paper-crane.zip](https://github.com/shiina-kaze/WhiteDragonPet-Community/releases/download/v2.6.2/paper-crane.zip)，保留 ZIP。打开「通讯录 → 导入」，选择文件，核对简介和作者后点「添加伙伴」。纸鸢借用小白龙原画，演示独立人设和观星台房间。也可以下载 [离线预览](https://github.com/shiina-kaze/WhiteDragonPet-Community/releases/download/v2.6.2/paper-crane-preview.html) 在浏览器里试动作。

**想做自己的角色**，Mac 启用内置工具即可。其他平台可以单独下载 [layered-pet-rig.zip](https://github.com/shiina-kaze/WhiteDragonPet-Community/releases/download/v2.6.2/layered-pet-rig.zip)。提供已选好的原图时，直接照图保留头身比，先看走跑和折返，再完成独立房间与台词。

> 用 $layered-pet-rig 为桌伴小屋做一个原创少年角色。主题是雨后邮差。先找参考图，给我看一张全身立绘。我确认后再开始拆层、绑定和测试。

## 四个人怎样转身

散步或跑步时点「换个方向」，伙伴会收脚、换重心，再向另一侧走。小克的环尾会从背后换侧，落在行进方向的后方，卷发和胸口刺绣始终留在同一侧。四人共用走跑节奏。小克迈步时两只鞋尖朝向前进方向，短裤腰头随髋，裤边轻微起伏。

[看四人双向折返](https://github.com/shiina-kaze/WhiteDragonPet-Community/releases/download/v2.6.2/DeskMates-turns.mp4) · [看小克单人近景](https://github.com/shiina-kaze/WhiteDragonPet-Community/releases/download/v2.6.2/Claude-gait.mp4) · [角色标准和历次问题复核](docs/角色标准与复核.md)

![小克从左行到折返再到跑步，使用同一张脸。](docs/turn.png)

[全部下载和 SHA-256](https://github.com/shiina-kaze/WhiteDragonPet-Community/releases/tag/v2.6.2) · [导出和投稿](CONTRIBUTING.md) · [制作 Skill 源码](skills/layered-pet-rig/SKILL.md) · [动作验收表](skills/layered-pet-rig/references/acceptance.md) · [引擎说明](分层骨骼/vendor/langcore/NOTICE.md)
