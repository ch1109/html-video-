# S5 多风格差异化与版本治理收口 — 需求规格（requirements.md）

> 状态：**已完成并验收关闭（2026-12-06，见 `ADR-006`）**｜对应产品基线：`PRD.md`（§14、§18 S5、§19.1 `AT-11/12/16/27/28/30`、§19.3）

---

## 0. 已批准决策（Q1–Q4）

- **Q1（第 2 差异化风格深化范围）**：深化 `STYLE-003`（精密光学实验室：16:9 横屏 + 120 BPM 音乐脉冲驱动）至 L5 标杆：补齐 2 个 16:9 原生光学配方（双频示波对照 + 四通道校准矩阵），实产 1 部 20 秒四幕多结构非口播成片 `PROJECT-S5-OPTICS-FULL`（含主动 R3 原创高潮终幕），经独立 Reviewer 五维复核达标后待用户实播验收再正式晋升 `STYLE-003@1.0.0`。
- **Q2（`AT-12` 不可变版本治理实证方式）**：真仓双实证——用户验收后正式发布 `STYLE-003@1.0.0`；同时新建 `styles/STYLE-002/candidates/1.1.0` 候选，并以同一脚本与音频产出一对 `1.0.0` vs `1.1.0` 并排盲审对照片（严保 `STYLE-002@1.0.0` SHA-256 及历史工程锁定 100% 不变；是否发布 `1.1.0` 留待用户看片裁决）。
- **Q3（`AT-11` 跨风格门禁与 `AT-30` 多参考借用）**：工程强接入 + 实片验证——将 `AT-11` 兼容拦截硬接入 `tools/assemble.py` 与 `tools/studio.py`，补齐治理与 `triage-feedback` 工作台/CLI 入口，并制作 1 组真实的 `AT-11` 拦截 + `AT-30` 多参考合法借用实片 `PROJECT-S5-MIX-CHECK`。
- **Q4（P1 可选扩展与并发待审 4 工程处置）**：离线优先 + 统一盘点——补齐 `video-generation` 离线契约/硬阻断单测与轻量化本地语义同义词检索（诚实标 `clipEnabled: false`，零外费），并独立审计盘点既有 `awaiting_review` 的 `PROJECT-S4-REUSE-{1,2,3}` 与 `PROJECT-S5-OPTICS-DEMO`，输出逐项裁决建议交用户统一拍板（不越权自动 `approved`）。

---

## 1. 功能与验收需求（R1–R6）

### R1：`AT-11` 装配期硬拦截与版本治理统一入口（PRD §6.3 / §14.1）
1. `tools/assemble.py` 在存在目标 `styleRef` 时必须自动调用 `promote.check_recipe_compatibility()`：`verdict == "rejected"`（缺必需 CSS 变量）须以 `RECIPE_STYLE_INCOMPATIBLE` 硬阻断装配且不得落盘半成品；`verdict == "adaptable"` 发出非阻断告警并正常装配；场景缓存键必须包含 `styleRef`。
2. `tools/studio.py` 新增 `compat / mix / triage / promote-style` 治理子命令；`tools/workbench_api.py` 与 `tools/workbench.py` 新增 `GET /api/promote/triage` 与 `video-generation` 供应商真实阻塞状态。

### R2：P1 离线契约扩展（零网、零外费、诚实标注）
1. `tools/asset_acquire.py` 扩展 `provider="video-generation"`：完整接入 `_check_perms(..., ("paidGeneration",))`、`_budget.reserve/settle`、无回调 `blocked + missingRequest` 与受控回调生成视频 `decodeOk` 核验。
2. `tools/media_ingest.py` 扩展轻量化离线语义同义词索引检索（`search_local_catalog(..., semantic=True)`），输出 `searchMode: "offline-synonym-index"` 与 `clipEnabled: false` 诚实标志。

### R3：第 2 差异化风格 `STYLE-003` 原生配方矩阵与四幕非口播标杆片（AT-16 / AT-27 / AT-28）
1. 新增 `scenes/SCN-optics-waveform` 与 `scenes/SCN-optics-matrix`（仅兼容 `STYLE-003@0.1.0`，仅 `16:9`，零硬编码色值，通过 `validate_recipes.py --check-hf`）。
2. 实产 `PROJECT-S5-OPTICS-FULL`（`1920×1080 @ 30fps`，`20.0s / 600` 帧，`120 BPM` `music` 驱动非口播）：包含 `SC01–SC03` 三类不同光学配方 + `SC04` 主动 R3 原创高潮终幕，100% 遵守不强制口播/字幕/TTS 原则（`AT-27`）。

### R4：`AT-12` 不可变版本升级对照与历史锁定证明
1. 创建 `styles/STYLE-002/candidates/1.1.0`（吸收实体暖棉纸、字阶微调与出字节奏升级，100% 证据覆盖）并产出同脚本同音频 `PROJECT-S5-V100-BASE` vs `PROJECT-S5-V110-CAND` 盲序对照包与并排 MP4。
2. 必须实证 `styles/STYLE-002/versions/1.0.0/tokens.json` SHA-256 与所有 S3/S4 历史工程 `styleRef` 零变动。

### R5：`AT-30` 多参考合法借用实片
- 产出 `PROJECT-S5-MIX-CHECK`（锁定主风格 `STYLE-002@1.0.0`），实证 `mix color` 冲突阻断、`compat SCN-optics-telemetry` 阻断与 `mix motion` 合法借用并完整出片，遵守 `STYLE-002@1.0.0` 色板与字体 `tokens lint` 0 错。

### R6：独立五维审计、全量回归与 T6.1 人工实播待审停止边界
1. 独立干净上下文 `research` Reviewer 分别审计 `PROJECT-S5-OPTICS-FULL`、`PROJECT-S5-V110-CAND` 盲测对照、`PROJECT-S5-MIX-CHECK`，并只读盘点既有的 `PROJECT-S4-REUSE-{1,2,3}` 与 `PROJECT-S5-OPTICS-DEMO`。
2. `check_output` 全项无 `fail`、`hf_check` 0 错、独立 Reviewer 五维加权 ≥ 4.0 且单项 ≥ 3.5（含静态帧与音频包络边界声明）。
3. 严禁在用户看片批准前推进任何 S5 新候选版本或工程至 `approved`；必须在 T6.1 完整呈报并等待拍板。
