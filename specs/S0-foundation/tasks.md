# S0 底座与环境验证 — 任务清单（tasks.md）

> 状态：**已确认（2026-12-05）并实现**；T7 待用户操作｜每个任务完成后单独 commit，并在此处勾选｜括号内为对应需求

## T1 环境与隐私（R1）
- [x] T1.1 编写 `package.json`，锁定 `hyperframes@0.10.15`；`npm install`；执行 `npx hyperframes telemetry disable`，并核验 `telemetry status`
- [x] T1.2 `npx hyperframes doctor --json` 和 `browser ensure`；把结果存入 `checks/env/`
- [x] T1.3 `uv venv --python 3.11 .venv`；在 `pyproject.toml` 中写入 pytest、jsonschema；对齐依赖 funasr、modelscope、whisperx 设为可选组 `[align]`
- [x] T1.4 下载 Noto Sans SC 的 Regular 和 Black（OFL）到 `media/fonts/`，附带 `OFL.txt` 和 `fonts.json`（sha256、来源 URL、授权）
- [x] T1.5 `tools/_hf.py`：封装 HyperFrames 调用，固定 env，并用子命令白名单拦截外传命令（附单测）
- [x] T1.6 在 AGENTS.md 中增加隐私红线一条
- 验证：`.venv/bin/pytest tests/test_hf.py`；`npx hyperframes telemetry status` 显示已禁用

## T2 胶水脚本（TDD，R2、R3.2、R5.3–R5.5、R7）
- [x] T2.1 `_contract.py`：返回契约、runId、runs/ 写入、退出码
- [x] T2.2 `compile_tokens.py build`：schema 校验，生成 `tokens.css`、`tokens.js`，复制字体（R2.1、R2.2）
- [x] T2.3 `compile_tokens.py lint`：实现 4 条规则码，输出行号（R2.3）
- [x] T2.4 `compile_tokens.py zones`：生成安全区与字幕带的 `--caption-zone` 参数（R2.4）
- [x] T2.5 `align_audio.py`：帧换算、对齐投射到原脚本、差异记录；接入 funasr、whisperx、hf-transcribe 三个引擎（R3.2、R3.4）
- [x] T2.6 `make_contact_sheet.py`：采样点计算、抽帧、标注、拼图（R5.3）
- [x] T2.7 `check_output.py`：spec、时长、音轨、完整解码、响度、削波、静音（R5.4）
- [x] T2.8 `sync_registry.py`：生成 index 和 catalog，检测重复 ID、失效路径、缺失授权（R7.1）
- [x] T2.9 `studio.py doctor`（R1.1）
- 验证：`.venv/bin/pytest -q` 全绿

## T3 冒烟项目（R3、R4、R5）
- [x] T3.1 写 `project.json`（`inputMode: tts-preview`、`timingDriver: speech`、`creativeMode: study`、delivery 1080×1920@30、permissions 和 budget 全为 0）、`inputs/script.txt`、`style/tokens.json`
- [x] T3.2 `say -v Tingting` 生成口播 → ffmpeg 转成 48k wav（实测改为立体声 + 两遍 loudnorm，见 ADR-001 §3）
- [x] T3.3 实测对齐：FunASR、WhisperX、hf-transcribe，对比结果写入 ADR，选定默认对齐器，生成 `plan/audio-timestamps.json`（R3.3）
- [x] T3.4 程序生成本地素材 `AST-s0-texture-01`，登记 sha256 和授权（R4.3）
- [x] T3.5 写 `plan/storyboard.json`，帧区间取自对齐结果（R4.4、R4.5）
- [x] T3.6 编写 HyperFrames composition（SC-01 / S001–S002，共享 `sc01-num5`）；跑 `compile_tokens lint` 和 `hyperframes lint`
- [x] T3.7 `hyperframes check --json`（加 zones），结果为 ok；用 `snapshot` 自查关键帧（R5.1）
- [x] T3.8 `render --quality delivery`（R5.2）；交付版 v004 经 `tools/render.py` 门禁渲染；按复核意见迭代到 v007
- [x] T3.9 运行 `make_contact_sheet` 和 `check_output`；按真实产物推进 `project.json` 状态（R5.3、R5.4、R7.2）

## T4 违规注入（R6）
- [x] T4.1 在冒烟项目的副本上依次注入：未批准字体、色板外颜色、文字溢出、安全区越界、删除素材；记录每项由哪个检查拦截、给出的定位、渲染是否被阻断

## T5 独立 Reviewer 试跑（R8）
- [x] T5.1 用干净上下文子代理，只输入脚本、tokens、联系表和检查报告；输出写入 `checks/review-report.md`，标注「技术冒烟，非审美验收」（实际进行 4 轮：review-report.md / -v005 / -v006 / -v007，见 ADR-001 §9）

## T6 收尾（R9）
- [x] T6.1 编写 `ADR-001-s0-validation.md`
- [x] T6.2 README 增加「已实测能力」一节
- [x] T6.3 `quality/LESSONS.md` 写入 AP-001~012，以及 S0 踩坑候选
- [x] T6.4 更新 `.claude/PROJECT.md`

## T7 交接
- [x] T7.1 向用户交付：MP4 路径、联系表路径、检查结果摘要、局限、待确认项；请用户实际播放，并把标杆参考片放进 `inbox/`
- [x] T7.2 用户确认后，开始写 `specs/S1-benchmark/`（2026-12-05 用户确认）
