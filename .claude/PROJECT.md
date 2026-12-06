# PROJECT.md — AI Video Studio V2.2 工程备忘

## 技术栈（S0 已实测，见 ADR-001）
- 渲染：HyperFrames **0.10.15 锁定**，HTML/CSS + 暂停态 GSAP 3.15.0（本地 vendor）；交付渲染只走 `tools/render.py`
- 媒体：FFmpeg / ffprobe 7.1.1
- 对齐：FunASR `fa-zh` 强制对齐（默认）+ `hyperframes transcribe` 内容核对；WhisperX 在 `.venv-whisperx` 中作为备选
- 胶水脚本：Python 3.11（uv 管理 `.venv/`），pytest；中文分词 jieba，繁简转换 zhconv
- 风格实现件（S1）：`styles/STYLE-001/candidates/0.1.0/kit/`（kit.css / kit.js / art.js），由 `scripts/s1_prepare.py` 复制进项目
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
- S1：`measure ink` 在彩色/照片背景上失效；`curve` 在转场重叠时被污染；`diff` 只支持固定偏移（ADR-002 §4）
- S1：`data-duration` 须截断到 3 位小数，否则多渲 1 帧；裁切揭示的容器必须有尺寸（LC-S1-02、06）
- Python 3.11 的 f-string 不能在表达式里复用同种引号（3.12 才放开）

## 待办 / 待用户决定
- S0 已接受（v007，技术冒烟）
- S1 已验收关闭（2026-12-06）：三段复刻 A v005 / B v007 / C v009 均已通过状态机推进至 `approved`（`approved-study`）；用户确认 Q1–Q4，`STYLE-001@0.1.0` 通过 L2/L3 候选初审（L5 1.0.0 待 S2 迁移验收后发布）；`LESSONS.md` 晋升 `BP-001`–`BP-030`，`LC-S1-10` 排入 S2-T1
- S2 进展（2026-12-06）：T0（政策脚本与生成素材授权确认）、T1（工具补强：`emit_timing` 可读时长与复读告警、`_compare`/`compare_variants`、`review_packet --mode compare`、`sfx_lib`/`audio_mix`）、T2（M1/M2/M3 三脚本 + `tts-preview` + FunASR 对齐与独立分镜）、T3（`PROJECT-S2-MIG-{1,2,3}` `faithful` 迁移实现与全门禁通过，提交 `d42dfc7`）、T4（`PROJECT-S2-EVOLVE` 演进候选、`compare_variants --blind` 与 `review_packet --mode compare`）已完成；待执行 T5（独立 Reviewer 复核与定向修订）及 T6（配方包与范例沉淀）
- S1 配音：TTS 占位（用户 2026-12-05 决定）
- 4 处文档矛盾已按建议修正（2026-12-05 用户授权）
