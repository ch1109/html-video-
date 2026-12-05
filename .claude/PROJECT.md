# PROJECT.md — AI Video Studio V2.2 工程备忘

## 技术栈（S0 已实测，见 ADR-001）
- 渲染：HyperFrames **0.10.15 锁定**，HTML/CSS + 暂停态 GSAP 3.15.0（本地 vendor）；交付渲染只走 `tools/render.py`
- 媒体：FFmpeg / ffprobe 7.1.1
- 对齐：FunASR `fa-zh` 强制对齐（默认）+ `hyperframes transcribe` 内容核对；WhisperX 在 `.venv-whisperx` 中作为备选
- 胶水脚本：Python 3.11（uv 管理 `.venv/`），pytest（121 项）；中文分词 jieba，繁简转换 zhconv
- 字体：Noto Sans SC Regular/Black（OFL）
- 隐私：`tools/_privacy.py` 统一关闭遥测，模型已缓存时默认离线

## 本机环境（2026-12-05）
- macOS，Apple M4 Max，36 GB；Node 24.9.0；系统 Python 3.9.6（不用，另建 3.11）；Chrome 已装

## 开发方式
- 按阶段 spec coding：`specs/Sx-*/{requirements,design,tasks}.md`，用户确认后再实现
- 原子提交：feat/fix/docs/refactor

## 踩坑记录
- 详见 `system/decisions/ADR-001-s0-validation.md` §5–§8 与 `quality/LESSONS.md` 中的 LC-S0-*
- 常用验证：`.venv/bin/pytest`；`scripts/s0_injection.py --project projects/PROJECT-S0-SMOKE --workdir <临时目录>`
- macOS 无 `timeout` 命令；zsh 不会对 `${x:+--a "$b"}` 分词
- HF 下载走 `hf download` 重试循环；ModelScope 在本机网络下停滞
- `hyperframes check --caption-zone` 每次只认一个区域；对比度每次最多采 5 个时刻，`--at` 会被 `--at-transitions` 稀释

## 待办 / 待用户决定
- S0 已接受（v007，技术冒烟）；S1 spec 编写中，需用户确认后实现
- S1 配音：TTS 占位（用户 2026-12-05 决定）
- 4 处文档矛盾已按建议修正（2026-12-05 用户授权）
