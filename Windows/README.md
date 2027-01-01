# 桌伴工坊 · PetStudio 3.0.0 for Windows

支持 Windows 10（2004 及以上）和 Windows 11 x64。安装到当前用户目录，安装包已内置 .NET 运行时与 Edge 语音组件，开箱即用，无需自行安装 Python 或 .NET。

## 使用

- 双击托盘图标打开通讯录，右键可显示、收起或退出。点头像聊天，点齿轮进入独立设置，点省略号导出角色包。导入角色移到回收站后仍保留本机记录。
- 在「用量与接口」选当前服务或从 15 个模板添加接口。保存密钥后会获取语言模型，也可手填模型名。测试连接会发送一条简短问候。官方 OpenAI 配置可读取本机环境变量 OPENAI_API_KEY。自定义地址使用 HTTPS，本机回环地址也支持 HTTP。密钥用当前 Windows 用户的 DPAPI 加密。
- 顶部按当前角色近一小时活动和当前模型单价估算，暂无记录时显示示例。下方可切换统计范围。费用按请求发生时的单价累计，重置不影响聊天、记忆或单价。
- 默认关闭自动朗读。Edge 在线语音无需密钥，离线朗读选 SAPI。小白龙唤醒需要 Windows 普通话语音识别和麦克风权限。启用唤醒后可以连续追问，说「关闭语音」停止。
- 「陪伴与记忆」可选择工作站（默认仅在有任务进行或待确认时显示办公桌，也可开启「工具打开即常驻办公桌」）、设置空闲时间和长期偏好。前台文字识别默认关闭，开启后使用系统 OCR。另行允许自动分析后，才向所选模型发送新报错所在行。Windows 媒体控制需要播放器支持 SMTC。
- 在托盘菜单中启用「Codex 角色制作」，将内置工具链接到个人技能目录。独立安装的同名工具会保留。卸载前可在同一菜单断开链接。制作新角色需要相应的开发工具，日常使用无需自行安装 Python 或 .NET。

![Windows 语音配音界面](../docs/win-voice.png)

## 从源码构建

准备 .NET 10 SDK、Node.js 24 或更高版本、Python 3.13 和 Inno Setup 6.7.4。使用 PowerShell 从仓库根目录运行，按需指定工具完整路径。

```powershell
.\Windows\build.ps1 -Installer -Dotnet dotnet.exe -ISCC ISCC.exe
```

脚本用 npm 和 NuGet 锁文件还原依赖，按顺序运行 layers、partners、claude、bundle 和 packs。四位角色、动作播放器与纸鸢示例由 Mac 和 Windows 共用源码生成。构建时从 Usage.swift 导出模型参考单价，两个平台共用一份价表。脚本按 edge-requirements.txt 创建隔离环境，打包 EdgeSpeech 与许可，并检查 WebView2 引导器签名和 Inno 中文语言文件摘要。

程序输出到 `验收/win/app-随机编号`。安装包和 `SHA256SUMS-win.txt` 位于 `release-win/`。只生成程序时省略 `-Installer`，资源未改变时可加 `-SkipAssets`。

## 实机验收

在已登录的 Windows 桌面运行。自检会显示真实窗口，在独立目录写入截图和日志，联网向 Edge 发送一句测试问候并播放声音。模型目录和连接测试走本机回环，四种协议使用示例响应，无需付费密钥。

```powershell
$app = Get-ChildItem .\验收\win\app-* -Directory | Sort-Object LastWriteTime -Descending | Select-Object -First 1
$dir = "$PWD\验收\win\check-" + [Guid]::NewGuid().ToString('N')
$zip = "$PWD\验收\桌面伙伴\纸鸢.zip"
$p = Start-Process -FilePath "$($app.FullName)\WhiteDragonPet.exe" -ArgumentList ('--verify "' + $dir + '" "' + $zip + '"') -PassThru -Wait
if ($p.ExitCode) { throw "自检失败 $($p.ExitCode) · $dir" }
Get-Content -Encoding UTF8 "$dir\result.txt"
node 分层骨骼/check.mjs "$dir\trace.json"
Get-FileHash $zip,"$dir\export.zip"
```

自检包含透明合成、四位伙伴的左右步态和眨眼、九区命中、拖动落地、场景分工、角色包往返、设置控件、用量账本、DPAPI、Edge 与 SAPI 口型、自动回退和朗读打断。已有其他媒体会话时跳过控制按键。自检不会替换当前用户的配置、启用麦克风或发布角色包。
