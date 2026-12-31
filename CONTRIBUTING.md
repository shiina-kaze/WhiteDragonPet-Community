# 制作、导入与分享伙伴

## 先试一个 ZIP

打开 [2.4.0 下载页](https://github.com/shiina-kaze/WhiteDragonPet-Community/releases/tag/v2.4.0)。Mac 应用用 DMG 安装。示例角色下载 paper-crane.zip 后原样保留。在「通讯录 → 导入」选择 ZIP，核对作者、版本与人设，点「添加伙伴」。点头像聊天，点齿轮选工作站和接口。示例纸鸢沿用龙帽原画，展示另一套房间和性格。

## 用 Skill 建立工程

把 layered-pet-rig.zip 解压，将里面的 layered-pet-rig 文件夹放入 ~/.codex/skills。使用 Python 3.10 或更新版本。新开 Codex 对话，例如输入下面的请求。

> 用 $layered-pet-rig 把我提供的立绘做成桌面伙伴。名字叫小雨，ID 是 rain-bird。先为他设计自己的问候和 31 组台词，再拆层、标定、配房间。检查挥手、手腕袖口、打字、听歌、转身和脚底。交付工程、角色 ZIP 及离线 HTML，先保留在本地。

也可以直接使用命令。init 后按 [Skill](skills/layered-pet-rig/SKILL.md) 修改人设、纹理、配方和房间，再执行 pack。

~~~sh
SKILL="$HOME/.codex/skills/layered-pet-rig"
python3 "$SKILL/scripts/pet.py" init yu --id rain-bird --name 小雨 --author 你的署名
python3 "$SKILL/scripts/pet.py" pack yu rain-bird.zip
python3 "$SKILL/scripts/pet.py" check rain-bird.zip
python3 "$SKILL/scripts/pet.py" preview rain-bird.zip rain-bird.html
~~~

用浏览器离线打开 HTML 检查动作。用 Mac 应用实际导入一次，检查头像、点按及工作站。包内含 manifest.json、rig.json、skeleton.json、头像、背景、设备图和 42 张分层 PNG。每个角色一个固定 ID，版本号形如 1.0.0。添加新版前，先把旧角色导出留底并移除。重新导入同 ID 可继续用本机记录。

## 分享作品

- **发布到自己的仓库**　安装并登录 GitHub CLI 后，在角色行点「… → 发布到 GitHub」，输入你有写入权限的「用户名/仓库名」。核对目标及可见性后再确认。应用创建形如 pet-rain-bird-v1.0.0 的 Release，仅附加角色 ZIP。已发布的版本号不会被覆盖。
- **投稿到这里**　点「… → 导出并投稿」，保存 ZIP 后，在打开的 GitHub 表单中拖入 ZIP 或填自己的发布链接，附一张预览和素材授权范围，检查后提交。也可[直接打开投稿表单](https://github.com/shiina-kaze/WhiteDragonPet-Community/issues/new?template=character.md)。仓库私有期间，下载和投稿限获准访问者。
- **仅导出**　「… → 导出角色包」将 ZIP 保存在本地。聊天、记忆、接口密钥、工作站路径和设备权限不会随包转移。请只分享你有权分发的美术和文本。
