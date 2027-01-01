# 桌伴工坊 · PetStudio

## 致谢与开源许可（Acknowledgments & Licenses）

桌伴工坊的程序源码按 [GNU Affero General Public License v3.0](LICENSE) 发布。

**核心 2D 骨骼渲染引擎**　感谢 Misakago 开源 [LangCore Live2D Studio](https://github.com/Misakago/langcore-live2d-studio)。本项目基于提交 [8a6bf9286dbd](https://github.com/Misakago/langcore-live2d-studio/commit/8a6bf9286dbd) 适配渲染器和清单解析，保留上游 [LICENSE](分层骨骼/vendor/langcore/LICENSE) 与 [NOTICE.md](分层骨骼/vendor/langcore/NOTICE.md)。角色原画、房间和图标与上游引擎分开制作。

**产品灵感与交互参考**　感谢 B 站 UP 主 [小肥鱼今天也在搁浅](https://space.bilibili.com/3747598582156183) 的作品 [《正太小肥鱼桌宠beta版》（BV1Cemmz3EjN）](https://www.bilibili.com/video/BV1Cemmz3EjN)，为桌面陪伴、API 费用估算与语音朗读提供了灵感。

**语音互通**　Edge 在线朗读通过独立进程调用 [rany2/edge-tts 7.3.1](https://pypi.org/project/edge-tts/7.3.1/)（LGPL v3，字幕模块 MIT）。[入口脚本](分层骨骼/edge-speech.py)、[固定依赖](分层骨骼/edge-requirements.txt)和[构建脚本](分层骨骼/edge-build.zsh)随源码提供。安装包在 `Contents/Resources/Licenses` 中保留 Python 和依赖许可。

社区源码与版本发布见 [WhiteDragonPet-Community](https://github.com/shiina-kaze/WhiteDragonPet-Community)。用户导入的角色包按各自作者标明的许可使用。
