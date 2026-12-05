# PROJECT.md — AI Video Studio V2.2 工程备忘

## 技术栈（S0 实测前为候选）
- 渲染：HyperFrames（npm `hyperframes`，Apache-2.0，Node ≥ 22.19），HTML/CSS + 暂停态 GSAP
- 媒体：FFmpeg / ffprobe 7.1.1
- 对齐：候选 `hyperframes transcribe` / WhisperX / FunASR，S0 对比后定
- 胶水脚本：Python 3.11（uv 管理 `.venv/`），pytest
- 字体：Noto Sans SC / 思源黑体（OFL）

## 本机环境（2026-12-05）
- macOS，Apple M4 Max，36 GB；Node 24.9.0；系统 Python 3.9.6（不用，另建 3.11）；Chrome 已装

## 开发方式
- 按阶段 spec coding：`specs/Sx-*/{requirements,design,tasks}.md`，用户确认后再实现
- 原子提交：feat/fix/docs/refactor

## 踩坑记录
（随实测补充）

## 待办 / 待用户决定
- 文档矛盾点（S1 前确认）：DOCUMENTATION §8.5 默认口播路径 vs PRD §9.6；golden-examples「3–5 候选」vs 不设候选数；revise-video「两轮后升级人工」适用范围；PRD §3.2 `/reverse-any-video` 是 skill 不是命令
