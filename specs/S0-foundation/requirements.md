# S0 底座与环境验证 — 需求规格（requirements.md）

> 状态：**已完成并验收关闭（2026-12-05，见 `ADR-001`）**｜阶段：S0｜依据：PRD §18、§22.1、§11、§13；DOCUMENTATION §12–13；START_CODEX 第 1–2 步
> 本阶段是**技术冒烟**，不是审美验收。S0 通过只代表底座可用，不代表任何风格或作品质量达标。

## 1. 目标

用最小代价证明以下链路能在本机真实跑通：「口播（占位）→ 对齐 → Token 编译 → HyperFrames 连续 Scene → 检查 → 渲染 → 联系表 → 媒体终检」。同时产出 S1 起会反复用到的最小胶水工具，以及一份 ADR-001 实验记录。

## 2. 范围

| 在范围内 | 不在范围内（后续阶段） |
|---|---|
| 环境核查与安装（HyperFrames、Python 3.11、对齐工具、OFL 中文字体） | 真实参考片拆解（S1） |
| 5 个胶水脚本 + `studio.py doctor` | `studio.py` 的 plan/assemble/render/resume/revise（S3） |
| 1 个冒烟项目：1 Scene、2 Shot、9:16、约 12 秒 | 正式风格包 `styles/STYLE-xxx`（S1 起） |
| 违规注入拦截验证（AT-04 子集） | Pexels、外部生成、CLIP（S3/S5） |
| 独立 Reviewer 机制试跑 | 缓存与预算记账（S3） |

## 3. 验收标准（EARS）

### R1 环境与隐私
- **R1.1** 当执行 `tools/studio.py doctor` 时，系统应输出统一契约 JSON，逐项列出 Node、Chrome、FFmpeg/ffprobe、Python、HyperFrames、对齐工具、字体的版本或缺失状态，不得把缺失项报告为可用。
- **R1.2** 系统应把 HyperFrames 版本锁定在仓库 `package.json` 中，所有调用都经由该锁定版本。
- **R1.3** 系统应在调用 HyperFrames 时关闭遥测（`HYPERFRAMES_NO_TELEMETRY=1` 加上 `telemetry disable`）；工具链中不得调用 `auth`、`share`、`publish`、`cloud`、`lambda`、`cloudrun`、`events`、`feedback`。
- **R1.4** 中文字体应为 OFL 等可商用授权，以本地文件 + `@font-face` 加载，并记录授权文件和 sha256；渲染过程不得依赖联网取字体。

### R2 Token 编译与红线（PRD §6.3，AT-04）
- **R2.1** 当 `tokens.json` 通过 schema 校验时，`compile_tokens.py` 应生成确定性的 `tokens.css`：输入相同则输出字节一致，并带「自动生成，禁止手改」头注释。
- **R2.2** 当 `tokens.json` 缺少必需字段或值非法时，系统应返回 `status: "fail"`，并给出字段路径。
- **R2.3** 当 composition 的 HTML/CSS 中出现未批准的 `font-family`、色板外的字面颜色值，或字号超出 L2 字号阶梯范围时，`compile_tokens.py lint` 应返回 `fail`，并给出文件、行号和违规值。
- **R2.4** 当可见文字的 DOM 盒越出 `tokens.json` 定义的安全区时，检查链（`hyperframes check` 与自定义规则组合）应报告 `fail` 并定位元素；若某类越界无法由工具自动检测，ADR 必须如实标记为 `not-tested`。

### R3 音频与对齐（Sound-First，AT-06 占位版）
- **R3.1** 当输入为本地 TTS 占位口播时，`project.json` 应标记 `inputMode: "tts-preview"`、`timingSource: "audio-aligned"`，交付说明中注明「占位配音，非正式」。
- **R3.2** `align_audio.py` 应输出 `audio-timestamps.json`，内容为字或词级 `[{text, start, end, startFrame, endFrameExclusive}]`，并写明 fps 和帧换算舍入规则（start 取 floor，end 取 ceil）。
- **R3.3** 系统应在同一段音频上实测对比至少两种对齐方式（`hyperframes transcribe` 和 FunASR 或 WhisperX 中至少一种），在 ADR 记录粒度、误差观察和耗时，选定 S1 默认对齐器。
- **R3.4** 当转写文本与原脚本不一致时，系统应以原脚本文字为准，只借用时间信息，并记录差异；不得用转写结果改写脚本。

### R4 连续 Scene 冒烟样片（PRD §7.2，AT-05 雏形）
- **R4.1** 冒烟项目应包含 1 个 Scene、2 个 Shot：「条款高亮」→「数字 5 从条款中提取并位移成为标题」。两个 Shot 共享同一 DOM 元素（`num-5`），不能清空后重新入场。
- **R4.2** 合成工程应引入编译后的 `tokens.css`，不在组件里硬编码 Token 之外的字体、颜色和字号。
- **R4.3** 合成应混入至少 1 个本地素材文件（程序生成，登记来源 `self-generated`、授权 `commercial-ok` 和 sha256）。
- **R4.4** 字幕和关键动效（高亮起点、数字提取起点）的时间应由 `audio-timestamps.json` 驱动，不得手写估算秒数。
- **R4.5** `plan/storyboard.json` 应符合 PRD §10.3：采用整数帧左闭右开区间，Shot 区间连续、不重叠，并覆盖音频时长。
- **R4.6** 示例「政策文件」为虚构测试内容，画面上必须标注「示例」，不得冒充真实证据（AP-010）。

### R5 渲染与三件套质检
- **R5.1** 渲染前，`hyperframes check --json` 的结果应为 `ok: true`，且 `browserSkipped: false`。
- **R5.2** 系统应渲染出 1080×1920、30fps、带音轨的 MP4。
- **R5.3** `make_contact_sheet.py` 应按 storyboard 的 Shot 区间抽帧（普通 Shot 3 帧，含连续变形的 Shot 6–9 帧），拼成带时间码和 Shot ID 标注的 PNG 联系表。
- **R5.4** `check_output.py` 应对照 `project.json` 校验分辨率、帧率、时长（容差 ≤ 1 帧）、音轨存在性；执行完整解码（0 错误）；输出积分响度 LUFS、真峰值和削波判定，以及静音区间。每项状态都要取 `pass/fail/not-tested/not-applicable/needs-review` 之一。
- **R5.5** 所有工具调用应把统一契约 `{status, runId, artifacts, issues, metrics, nextAction}` 写入项目 `runs/`，并带真实耗时。

### R6 违规注入（AT-04 子集）
- **R6.1** 分别注入：未批准字体、色板外颜色、文字溢出、安全区越界、缺失素材。每一项都要被至少一个检查拦截，并定位到文件/元素，正式渲染被阻断。每项注入的结果写入 ADR。

### R7 索引与恢复基础
- **R7.1** `sync_registry.py` 应扫描 `styles/`、`scenes/`、`media/`，生成 `system/registry/index.json` 和 `media/catalog.json`，检测重复 ID、失效路径和缺失授权字段；目录为空时输出空索引，不报错。
- **R7.2** `project.json` 的 `status` 应随真实产物推进（`created → … → rendered → awaiting_review`），不得在没有对应文件时前进。

### R8 独立 Reviewer 机制
- **R8.1** 系统应以干净上下文的子代理运行一次 Reviewer，只输入脚本、临时 tokens、联系表和检查结果，输出问题清单。因为是 S0，评分只用来验证机制，报告中注明「技术冒烟，非审美验收」。

### R9 文档与交付（PRD §22.2）
- **R9.1** 应产出 `system/decisions/ADR-001-s0-validation.md`，内容包括：环境版本、实际命令、日志路径、耗时、各检查的真实结果、局限、是否锁定 HyperFrames 为主渲染底座及理由、进入 S1 的前提。
- **R9.2** README 只列出「已实测能力」；未实测的能力不写成可用。
- **R9.3** 初始化 `quality/LESSONS.md`，写入 AP-001~AP-012。

## 4. S0 完成定义
R1–R9 全部有真实证据（文件路径或日志），**由用户实际播放冒烟 MP4** 后确认 S0 技术通过。任何未覆盖项都在 ADR 中单列，不默认为通过。
