---
name: layered-pet-rig
description: 为桌伴工坊 · PetStudio 制作或修复 LangCore 桌宠。从选定立绘开始，校准比例、拆层绑骨、与三位伙伴同场试片，交付分层 PSD、房间、台词、离线预览和角色 ZIP。
---

# 桌伴工坊角色制作

## 1　先锁定系列比例和站姿

按小白龙、小基米、小肥鱼和小克的系列风格画全身 Q 版。画布 1122×1402，头身比 2.3–2.6。头和身体微朝左前方，保持轻微 3/4 站姿，厚底鞋尖略向外。避免左右对称的立正姿势。

| 项目 | 范围（px） |
| --- | --- |
| 肩线 shoulderY | 585–650 |
| 髋线 hipsY | 925–985 |
| 大腿起点 thighY | 955–1015 |
| 膝线 kneeY | 1065–1125 |
| 踝线 shoeY | 1180–1230 |
| thigh→shoe 总腿长 | 195–250 |
| knee→shoe 小腿长 | 95–135 |
| 高帮或厚底潮鞋 | 高 170–210，宽 195–240 |

裤口高于膝盖 15–65 px，露出膝袜和鞋口。用 `guide.py` 核对 16 项比例（头身比、髋线、左右各 6 项、鞋宽和鞋高）。越界先修母图，保留原稿。

先读[绘制与绑定](references/rigging.md)、[同场试片](references/reel.md)和[动作验收](references/acceptance.md)。Mac 内置版先设 `SKILL="$HOME/.agents/skills/layered-pet-rig"`。独立版改用解压后的技能目录。工程和缓存写到应用外的「平台 / 角色」目录。保留用户已选原图、分层稿和角色 ID。

## 2　选定母图

**原画必检。** 候选立绘、挥手稿和每张独立手型分别运行 `anatomy.py art`。在 `anatomy-art.png` 上先看灰底红框和黑白剪影，再按 2.5 倍放大格逐侧追踪肩→肘→腕→手、髋→膝→踝→脚。张掌逐指点清五指，核对掌面和拇指方向。漏框用 `--box 左 上 右 下` 补全。缺肢、多指、关节反折或遮挡错误须修图复查后再绑骨。

- 原创设计先看四位伙伴，从轮廓、头发、眼睛、服装和配饰区分新角色。在「设计来源.md」记下作者、链接、日期及转化方式，保留绘图提示词。按上表画单人全身透明 PNG，手离身、脚同地面，发尖、手、尾巴、鞋底留边。检查面部、指尖、鞋底和透明边缘。注意：若双手较靠近裤腰导致单图 `guide.py` 轮廓估算误判 `hipsY`/`thighY`/`kneeY`，将髋线、双侧大腿起点和双膝共 5 个读数留到绑骨后复核，其余 11 项先按图检查。最终用带 rig.json 的模型复测全部 16 项。
- 用户明确选图时沿用原图，整身等比配准。重发时用 `match` 比对摘要。若文件经过重编码，再对照原图。新稿先展示校准图和原图，确认后再拆层。改选时用 approve 的 `--replaces 立绘评审/v02` 记录旧稿。确认句保留在工程内。
- 局部维修用原工程或 `pet.py edit 修复工程 已有角色.zip`。先复现，再对比同一帧。重做既有角色时另建工程，保留原 ID。

使用 Python 3.10+ 和 Pillow 10.1+ 完成校准、静态几何检查与验收拼图。在工程目录按需执行下列命令，REPLY 填真实确认原话。已有定稿记录时跳过重复登记。

~~~sh
python3 "$SKILL/scripts/guide.py" 选定稿.png 比例校准.png
python3 "$SKILL/scripts/anatomy.py" art 选定稿.png --out 原画审查/站立
python3 "$SKILL/scripts/anatomy.py" art 挥手稿.png --out 原画审查/挥手
python3 "$SKILL/scripts/pet.py" match 立绘评审 选定稿.png
python3 "$SKILL/scripts/pet.py" draft 立绘评审/v01 选定稿.png --source "原图文件或链接 | 采用的特征"
python3 "$SKILL/scripts/pet.py" approve 立绘评审/v01 --reply "$REPLY"
python3 "$SKILL/scripts/pet.py" init 新角色 --design 立绘评审/v01 --id rain-bird --name 小雨 --author 你的署名
~~~

## 3　分层与回合成

沿用 42 个图层 ID 和 33 节点父子关系。逐人测量骨点，重做裁图、网格、权重和遮罩。补齐袖山、颈根、裤管、鞋口及备用表情和手型。用 recipe.json 和 parts 回合成，比较原图、透明合成、PSD 和首帧。单张完整的 shorts 绑定 hips，裤腰和裤腿随髋部整体运动。眼白、虹膜、睫毛与闭眼弧线分别配准，保留每只眼的真实透明轮廓。无翼角色将 `wing_R/L` 绑定 `chest` 作肩腋内侧补底；无尾角色的 `tail_root/tail` 层序已固定在最底层（勿改 `zIndex`），删除配方里的 `trailingTip`，绑定 `hips` 并严格藏于躯干、短裤与大腿内侧（外露 0 px，同时与躯干和尾身各重叠 ≥ 800 px）。

**自然垂手。** `hand_L`、`hand_R` 画成系列 Q 版的紧凑圆手，手背朝外，拇指轻贴内侧，四指柔顺微收。去掉成人比例的大张口 C 形钳口和让掌心看似翻出的暗影。裸臂掌根做圆弧，与前臂连续，转腕时不露方角。对照四位伙伴逐侧检查独立手型与合成图。

## 4　走跑与折返

左走、左跑使用原生朝左的微 3/4 步态，右走、右跑用 `direction(true)` 整人水平镜像。折返先收步，镜像换向后重新起步。坐姿自动取消镜像。

先看同场和单人试片。检查收步、换向、过脚、支撑和蹬地。打开 gait.png、right-pass.png、left-shoulder.png 和 crossing.png，对照左右肩袖、双臂前后摆、指尖、裤管、膝袜和鞋。点击眼睛，逐帧检查单眼眨眼的闭合、保持和睁开。完整包还要分别拍站立挥手、托腮、打字和坐姿挥手。每次修正后按原帧号复拍。只委托试片时交付到这里。

~~~sh
python3 "$SKILL/scripts/reel.py" 新角色 动作预览-v01 --psd --record
~~~

## 5　完整角色与成品验证

1. 按角色独立设计听音室、办公桌和设备。room.png、props.png 各 1254 × 1254。先按肩线调座高，确认肘、手和脚各有支点。按[前臂规格](references/rigging.md)制作自己的 forearm.png，贴合腕口后用在托腮、按键和坐姿挥手：长袖画带袖口圆肘，短袖露臂画无假护腕的光滑微收窄裸臂并在配方启用 `bareForearm`，站立张掌时也使用圆肘前臂（仅共用的托腮/搭桌听歌手自动映射肤色，`hand_R/L`、`hand_*_keys` 与 `hand_open` 须按本人肤色手工绘制）。复核椅垫、键帽、专辑、音量、拖动和任务切换，放大检查 0153/0295/0222 的肘部轮廓与上臂衔接。
2. 完成 manifest.json。id 为小写字母开头的 3 至 40 位小写字母、数字或短横线。rigProfile 选 dragon、gemini 或 deepseek 中最接近的动作配置。改写作者、平台、版本、设定、问候和全部 31 组台词。用各自的口气和真实配饰，每组 1 至 12 句，每句最多 120 字。meet 保留 {name}，time 保留 {time}。
3. 从最终 ZIP 生成离线页并按[动作验收](references/acceptance.md)复核。角色 ZIP 包含 3 份 JSON 与 45 张基础 PNG，可加一张 forearm.png，展开共不超过 32 MiB，单图不超过 8 MiB。工程、提示词、录屏、确认记录、密钥和个人路径不装入角色包。

~~~sh
python3 "$SKILL/scripts/pet.py" pack 新角色 rain-bird.zip
python3 "$SKILL/scripts/pet.py" check rain-bird.zip
python3 "$SKILL/scripts/pet.py" preview rain-bird.zip rain-bird.html
python3 "$SKILL/scripts/review.py" frames-v01 --app "$HOME/Applications/桌伴工坊.app" --zip rain-bird.zip --turns
~~~

**实拍必检。** 最后一条在 Mac 上运行，按安装位置修改路径。打开 `review.md` 顶部的 `anatomy-board.png`，按 2.5 倍原图逐侧核对站立双臂、站立挥手最高点与左右极值、左走与右走（镜像 `turns/`）、左跑与右跑的前后摆双臂、过脚与跨步、坐姿 0153／0295／0222。沿肩→肘→腕→手看短袖下的上臂、肘弯厚度、腕口两侧接缝、五指和拇指方向。在腰带前和身侧分别看双臂的肘弯、腕口、拇指朝向和手背正反面，再看腿鞋。缺少 `wave/`、`turns/`、`wink/` 或相机投影时重新录制。数值和逐帧目检全部通过后交付。

已有新版实拍帧可直接用 `review.py frames-v01 --turns`。在独立测试环境验证导入、点击、开关、聊天、工作站、移除和重导。列明目标系统、实际覆盖和未测项。按请求交付可编辑工程、分层 PSD、最终 ZIP、离线 HTML、缩略图、慢放与检查记录。更新同一角色时保留 ID、提升版本并覆盖本机同名成品。
