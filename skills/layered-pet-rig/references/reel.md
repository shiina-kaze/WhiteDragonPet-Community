# 先做动作样片

适用于已选定立绘、要看走路跑步和转身的角色。按定稿制作本人的分层和骨点后再运行。脚本从纹理和配方生成试片，单张未拆层的立绘不能直接当模型。

## 从哪里开始

Mac 在桌伴小屋的爪印菜单里启用「Codex 角色制作」，令 SKILL 指向 ~/.agents/skills/layered-pet-rig。已启用时可直接使用，无需另装。使用独立 ZIP 时，SKILL 指向解压目录中的 layered-pet-rig。常规离线预览用 Python 3.10+ 标准库和支持 WebGL 2 的浏览器。生成时使用新的临时输出目录，复拍验收后覆盖固定的试片目录。

~~~sh
# 已通过 pet.py init 建好并替换本人素材的工作区
python3 "$SKILL/scripts/reel.py" 新角色 动作预览-v01

# 独立的定稿模型，没有清单、房间或台词时
python3 "$SKILL/scripts/reel.py" 模型/rain-bird 动作预览-v02 --design 立绘评审/v01 --id rain-bird --name 小雨 --psd

# 已有完整角色包
python3 "$SKILL/scripts/reel.py" rain-bird.zip 动作预览-v03 --psd --record
~~~

- 工作区读取 .design 的确认和文件摘要。旧版本改选后，从新的定稿目录另建工程。原画按文件内容核对，用户确认句、来源目录和台词不进入同场 HTML。
- 裸模型可用 recipe.json 和其中引用的 PNG，或 rig.json、skeleton.json 与 parts。两者并存时以配方重建。若直接修改已绑定模型，用 bind.py check 导出更新的配方，避免读取旧数据。配方的 name 是动作配置名，角色 ID 和显示名单独传入。
- 默认对照组为小白龙、小基米、小肥鱼。新角色在最右边。需要换组或重做其中一人时追加 `--peers 同伴一.zip 同伴二.zip 同伴三.zip`，使用三个不同的完整角色包。四人使用同一时钟与摄影机，各用自己的骨骼和纹理，按本人的髋位置和鞋底线对齐。
- 基础输出为 reel.html 和 review.json。HTML 可离线打开，切换单人近景、走跑、转身、半速、暂停、下一帧和骨骼显示。「重播全段」恢复自动时间线。review.json 记录主角、定稿摘要、动作引擎与 HTML 摘要。打开试片后同时确认人物确实来自选定母图。
- 加 `--psd` 用 Node.js 18+ 导出 layers.psd 和 avatar.png。反向合成保留原偏移、隐藏的备用动作和瞳孔剪贴层。PSD 的蒙版紧邻其虹膜下方。另存工作区的美术源稿。比较静态合成后再把确认的 avatar.png 放回完整工作区。
- 加 `--record` 在 macOS 图形桌面调用 Swift、WebKit、Node.js 和带 libx264 的 FFmpeg，输出 four.mp4、solo.mp4、关键帧、trace.json.gz 与 metrics.json。识别到分腿裤管时另有 hems.json。单次临时帧约 1 GiB，成功后只保留关键图和数据，逐帧返修时加 `--keep-frames`。其他平台可直接看 HTML，告知实际检查范围。

## 怎样看这 16 秒

每秒 30 帧，每帧模拟三步。下表是从零开始的**指令帧**，实际换向在 metrics.json 的 turns 里。交互页按手动操作可以在一步中途换向。

| 指令帧 | 动作 | 重点 |
| --- | --- | --- |
| 0、15 | 站立，左行 | 比对头身比、颈根、眼神、双脚高低 |
| 121 | 请求转向右走 | 先完成支撑，再解开交叉，近远侧手臂与裤脚换层 |
| 192 | 右走转跑 | 肩缝不漂，肘部保持厚度，手和对侧脚协调 |
| 292 | 途中折返左跑 | 看视线、鞋尖朝向、腕口、尾根、发梢及左右饰物 |
| 372、446 | 放慢，收步 | 低帮鞋袜口不脱节，回到正面后没有闪脸或重影 |

先按正常速度看完整循环，再看半速、单帧和桌面实际尺寸。对照数据报告中两次实际转向的前后各八帧。metrics.json 检查每人 480 帧的头部图层、眼距、鞋、方向、停止状态和匀速支撑段内的脚踝水平位移。支撑段使用同样的摄影机位移补偿，排除了滚跟和加减速。hems.json 报告左右裤口各自偏离垂直于大腿方向的角度和最差帧。裤装应分腿时须确认 splitHems 为 true，连体下摆不要切缝。数值无法看见露底、手掌反向或画风差异，仍需看画面。试片和最终包的 360 + 240 帧是两种不同检查。

## 使用角色工程中的专属动作参数

默认引擎来自与技能一起打包的桌伴小屋工程。需要复现已经调过参数的某一版时，使用该版自己保存的分层骨骼源目录，包含 stage.mjs、motion.mjs、trousers.mjs、vendor/langcore 和依赖清单。只从本地可维护的引擎源码构建。角色 ZIP 只读图像和数据。

~~~sh
( cd "$ENGINE_SRC" && npm ci --no-audit --no-fund )
node "$SKILL/scripts/build-reel.mjs" "$ENGINE_SRC" 试片引擎
python3 "$SKILL/scripts/reel.py" 模型/claude 动作预览-v04 --design 立绘评审/v01 --name 小克 --id claude --engine 试片引擎 --psd --record
~~~

上例的 ID 和引擎只适用于山间电台 v01。下一位角色须重新量取骨点、袖山、鞋口和尾部摆幅。专属动作代码随工程保存，角色 ZIP 不携带脚本。交付完整作品前用目标宿主的实际播放器复核差异。

从仓库源码构建技能时，在仓库根目录运行 `zsh 分层骨骼/build.zsh`，再解压 `验收/桌面伙伴/layered-pet-rig.zip`。日常使用完整技能无需构建 App。
