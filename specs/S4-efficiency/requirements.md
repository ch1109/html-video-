# S4 效率与复用对照 — 需求规格（requirements.md）

> 状态：**已确认（2026-12-06，Q1–Q4 全部批准）**｜对应产品基线：`PRD.md`（§18 S4、§19.1 `AT-08/16/17/19/21/23/26/28`、§19.3）与 `system/standards/performance-budget.md` §4

---

## 0. 已批准决策（Q1–Q4）

- **Q1（对照队列）**：新建 **3 条跨结构新业务脚本 + 1 条同脚本演进对照**（`PROJECT-S4-A`、`PROJECT-S4-B`、`PROJECT-S4-C`、`PROJECT-S4-C-EVOLVE`），均基于已批准 L5 风格 `STYLE-002@1.0.0`（暗房审片台，35–45s，9:16）。
- **Q2（对照基线）**：采用**双基线透明对照**——以仓内 S2/S3 冷启动未走配方复用工程（`PROJECT-S2-MIG-{1,2,3}`、`PROJECT-S3-FULL-OISP`、`PROJECT-S3-VISUAL-16X9`）作为客观内部基线；外部纯人工基线未获实测录入前诚实标 `"unknown"`，严禁编造提效倍数。
- **Q3（配音与引擎）**：配音采用 `tts-preview`（Tingting + FunASR 对齐，零外部花费，标记 `formal: false`）；`S4-A/B/C` 实测 `hyperframes` 配方装配主链路（打破 `totalRecipeShots = 0`），`S4-C-EVOLVE` 可按审美需要在 `hyperframes` R3 原创或 `html-director` 间择优并如实标注引擎。
- **Q4（质量一票否决门禁）**：满足「L1/L2 强制违规 = 0、商用授权缺失 = 0、终检无 `fail`、独立上下文 Reviewer 五维加权分 ≥ 4.0 且单项 ≥ 3.0」方可计入同质量对照；未达标者保留为负样本并标记 `"unverified-quality-gap"`。

---

## 1. 功能与验收需求（R1–R6）

### R1：质量优先的效率与复用度量体系（AT-23、PRD §19.3）
1. 必须按**创作队列 / 引擎 / 画幅 / 模式**（`cohort / engine / aspect / creativeMode`）分组统计，报告 **中位数（median）与最慢值（max）** 渲染墙钟、总运行耗时、版本迭代次数、失败运行次数、缓存命中与无效重跑次数。
2. 必须记录 `runs/effort-ledger.json`（含人工准备/审核/返工分钟、模型 Token 消耗缺失标 `"unknown"`、外部费用、失败与五维评分），严禁将 `原创比例高` 等同于低效。
3. 未满足 `qualityQualified == True` 的工程不得宣称提效，必须标记 `"efficiencyClaim": "unverified-quality-gap"`。

### R2：L5 风格下高频配方实产装配与私有素材跨项目复用（AT-16/17/19）
1. 在 `STYLE-002@1.0.0` 下补齐流程步骤（`SCN-lightbox-steps`）与实景混装（`SCN-lightbox-broll`）高频配方，全部 `scenes/` 配方须通过 `validate_recipes.py --check-hf` 与 `sync_registry.py`。
2. `tools/assemble.py` 必须支持多 Scene 参数化配方在真实 `hyperframes` 工程中无源码修改完成装配、字幕挂载、混音合成、合规 `tokens lint` 与 `render.py` 交付渲染，打破当前 `totalRecipeShots = 0` 的空缺。
3. 至少 1 条新片（`S4-C`）跨项目复用私有素材库 `AST-S3-BROLL-DESK`（零重复入库、`audio: "mute"`、避让 `safeZones.subject`）。

### R3：三条异构新业务脚本对照队列与 AT-28 主动原创（AT-23 / AT-28）
1. `PROJECT-S4-A`（数据比例比对 · 纯配方 `faithful`）；
2. `PROJECT-S4-B`（流程步骤与清单 · 配方 + 1 镜 `route: "R3"` 局部原创，证明不因复用率压制更好表达 AT-28）；
3. `PROJECT-S4-C`（实拍混装与观点穿透 · 配方 + 私有素材复用 + 单 Scene 局部修订实测）。

### R4：同脚本 `faithful` vs `evolve` 动态盲审对照（AT-26）
1. `PROJECT-S4-C-EVOLVE` 必须使用与 `PROJECT-S4-C` 完全一致的脚本与音频，在遵循 `STYLE-002@1.0.0` L1 红线前提下进行演进重构。
2. 使用 `tools/compare_variants.py` 与 `tools/review_packet.py --mode compare` 生成盲序对照包（`blind-key.json` 隔离）及本地可播放并排 MP4，经干净上下文独立 Reviewer 盲审并由用户在工作台 A/B 同步播放裁决。

### R5：局部修订零无关重跑实证（AT-08 / AT-21）
1. 在 `PROJECT-S4-C` 执行 `studio.py revise --kind scene_text --scene SC03 --execute`。
2. 必须实证：`emit_timing` 与未修改场景 `scene:SC01` / `scene:SC02` 的缓存 `updatedAt` 与磁盘哈希均未刷新（`unrelatedReruns = 0`），历史导出 `v001.mp4` 校验和完好保留，新导出 `v002.mp4` 完整通过质检。

### R6：独立五维评审、工作台实播与归档收口（§13.3）
1. 全部 4 条 S4 成片须由干净上下文独立 Reviewer 按五维权重表（风格 25%、表达 25%、构图质感 20%、动效连贯 20%、音画节奏 10%）打分并留存 `checks/review-report.md`（单列静态看图与听感未覆盖声明）。
2. 自动生成 `specs/S4-efficiency/benchmark-report.md`，全量回归零失败后交付用户通过 `tools/workbench.py` 验收，最终批准并写入 `system/decisions/ADR-005-s4-efficiency.md`。
