# ADR-009 · S6-W2 从脚本到首版闭环与 S6-W4 日常管理及跨项目账本

> **2026-12-08（ADR-013）**：其中「Agent 首版导演」（`agent-first-cut`）已删除；确定性 `first_cut` 流水线保留。要 Agent 导演首版，在本仓库打开 Codex / Claude Code。

- **日期**：2026-12-07
- **状态**：已实施并通过全量单测、最小回归、配方校验与真实浏览器 E2E 验收
- **前置**：`ADR-007`（S6-W1 批注驱动 Agent 修订闭环）、`ADR-008`（全链路加固与 S6-W3 审片交付闭环）

## 1. 背景

在完成 W1（审片修订）与 W3（交付归档与 L5 晋升）之后，工作台在项目全生命周期的两端仍有明显缺口：
1. **前期出片断点（S6-W2）**：新建项目并粘贴脚本文案后，用户仍需手工串联配音、语音对齐、拆幕与配方兼容性筛选、`plan/assemble/preview/check/render` 等多步命令行；
2. **日常运营与可观测性断点（S6-W4）**：多项目并行后缺少安全的项目克隆复用、标签与归档治理，以及跨项目的 Agent 花费、交付产出与后台任务成功率全局视图。

## 2. 核心架构决策

### 2.1 S6-W2 从脚本到首版（AT-10 双轨独立）
1. **AT-10 独立首版引擎（`tools/first_cut.py` + `tools/studio.py {draft-storyboard, first-cut}`）**：
   - 严禁导入 `workbench.py` 或 `workbench_api.py`，纯 CLI 即可独立完成 7 步只读状态诊断、智能拆幕配参与首版门禁流水线；
   - **音轨优先级**：真实上传配音 `inputs/voice.*` 优先于占位配音 `inputs/voice-tts.*`；非口播（`timingDriver != "speech"`）或静音策略（`audioPolicy == "none"`）下 `audio` 与 `align` 自动标为 `optional`；
   - **Scene 级配方契约与参数安全回填**：仅当 `engine == "hyperframes"` 时按画幅与 `promote.check_recipe_compatibility` 筛选兼容配方，将 `recipeRef` 与 `params` 严格写在 Scene 级（禁止写入 Shot 级），以 `examples/short.json` 为底座按 `paramsSchema` 约束安全填入文本并经 `_recipe.validate_params` 校验 0 错误；已有非空分镜默认返回 `409 STORYBOARD_EXISTS`，显式 `overwrite=True` 才允许覆盖；
   - **门禁阻断不绕过**：支持 `stop_after` 在 `plan / assemble / preview / check / render` 任意阶段安全停机；遇缺失脚本文案、缺失音轨且未开启 `auto_tts`、或任一步 `blocking` 问题立即中止。
   - **预览目录输出修复**：`tools/studio.py:preview_project` 修复为向 `hyperframes snapshot --at 0 --no-end --out <snap_dir>` 传递目录路径并校验生成 PNG 文件，消除此前把文件 path 当 `--out` 目录引发的 `PREVIEW_SNAPSHOT_FAILED`。
2. **工作台接口、7 步向导与双模式首版编排**：
   - 新增 `GET /api/projects/<id>/pipeline`、`POST /api/projects/<id>/draft-storyboard`、`POST /api/projects/<id>/agent-first-cut`，并在 `JobManager` 中接入 `first_cut` 与 `agent_first_cut`（与同项目写操作共用 `_lock` 互斥返回 409，所有写路由均经过 `_verify_local_origin` 本地 CSRF 校验）；
   - `FirstCutAgentRun` 受 `--permission-mode dontAsk`、`--strict-mcp-config`、`--setting-sources project` 与 `projects/<PID>/**` 路径白名单约束，结果落盘 `runs/effort-ledger.json`（含 `costUsd`、`wallSec`、`toVersion`、`outsideChanges`），支持重启恢复中断任务（`recover_interrupted`）；
   - 分镜页新增 `#sb-pipeline-strip` 7 步向导条、「智能拆幕配参」与「一键生成首版」弹窗（确定性流水线 / Agent 导演双模式），成片就绪后展示直达审片入口 `#sb-goto-review-bar`。

### 2.2 S6-W4 日常管理与跨项目可观测性账本
1. **独立运营账本模块（`tools/workbench_ledger.py`）**：
   - 不直接导入 `workbench_api.py`，防止循环依赖；
   - **安全克隆写保护（`clone_project`）**：仅拷贝白名单目录（`inputs/`、`plan/`、`style/` 及可选 `assets/`），严格跳过 `.` 开头隐藏文件/目录与所有符号链接，彻底剥离 `exports/`、`review/`、`deliverables/`、`runs/`、`checks/`、`previews/`、`composition/` 及 `approval`、`archived`、`archivedAt`、`statusHistory` 等状态锁；（**2026-12-09 更正**：剥离 `composition/` 只适用于配方装配工程。导演直写与 Remotion 引擎加入后，这条规则会丢掉作品本体：导演克隆无法渲染，Remotion 克隆静默出另一部片。现由各引擎的 `EngineSpec.clone_sources` 声明克隆时带走的作品源文件：HyperFrames 带 `composition/`；导演带 `output_video.html`、`STYLE_PACK.md`、`tokens.css`、`composition/`；Remotion 带 `remotion/`，但不带 `node_modules`、`out`。实测克隆成片与源成片 SSIM 1.000。）源项目保持零改动，重名返回 409、非法 ID 返回 400；
   - **元数据白名单写保护（`update_project_meta`）**：仅允许修改 `title`（1–120 字）、`archived`（布尔并维护 `archivedAt`）、`tags`（去重 ≤ 12 项）、`notes`（≤ 500 字）并在项目锁内原子写回；尝试篡改 `status`、`exports`、`projectId`、`approval`、`engine`、`delivery`、`permissions` 等核心字段立即返回 `400 FIELD_FORBIDDEN`；
   - **跨项目成本总账（`collect_studio_ledger`）**：按 `review/revisions/REV-*.json` 与 `runs/effort-ledger.json` 去重聚合多项目交付产出、待改/待确认批注、Agent 实际花费/耗时与后台任务成功率；未上报费用的修订诚实计入 `unknownCostRevisions` 与 `"unknown"`，绝不虚构金额。
2. **工作台路由与前端视图**：
   - 新增 `POST /api/projects/<id>/clone`、`PATCH /api/projects/<id>/meta`、`GET /api/ledger`，扩展 `list_projects` 输出 `archived`/`tags`/`notes`/`updatedAt`；
   - 总览页增加「待处理 / 已批准 / 已归档 / 全部」筛选、项目卡片「克隆 / 归档·恢复 / 标签·标题」操作与「成本与运行账本 (W4)」视图。

## 3. 实测验证结果

1. **自动化单元测试与集成测试**：
   - `.venv/bin/pytest --tb=short` 全量 **332 passed**（含 `tests/test_first_cut.py` AT-10 独立性及流水线单测、`tests/test_workbench_ledger.py` 克隆/写保护/账本聚合单测、`tests/test_workbench.py` 路由集成与 CSRF 拦截、`tests/test_workbench_agent.py` Agent 离线 Mock 用例）。
2. **最小回归、配方与索引一致性校验**：
   - `.venv/bin/python scripts/min_regression.py`：**10/10** 检查全通过（含 `styles_evidence` 6 风格、`recipes_manifest` 14 配方、`at11`、`at30`、`at12`、`s4_benchmark_read` 26 项目等）；
   - `.venv/bin/python scripts/validate_recipes.py`：**14/14** 配方 0 错误；
   - `tools/sync_registry.sync(".")` 只读核验通过（6 风格 / 14 配方 / 7 素材，0 issues）。
3. **无头 Chrome 全栈 E2E 闭环（`node tests/e2e_workbench.mjs`）**：
   - 在隔离临时沙箱 + `fake_claude.py` + 真实 HyperFrames (`snapshot`/`check`) 下完整通过第 1–7 步全闭环（新建 → 分镜配参 → 审片打点 → Agent 修订 → 并排音轨切换 → 签收批准 → 五类交付 ZIP → L5 候选晋升 → W2 智能拆幕与 `first_cut(stopAfter="check")` 推进至 `checked` → W4 克隆零改动源项目、标签、归档/恢复、跨项目成本账本聚合），`pageErrors: []`、`consoleErrors: []`，并同步验证默认无 `E2E_SCREENSHOT_DIR` 时不留临时截图。

## 4. 未实测与诚实边界

- 本轮端到端 E2E 在隔离沙箱内对第 6 步验证了 `first_cut(stopAfter="check")` 确定性实跑（`plan` → `assemble` → 真实 HyperFrames `preview` & `check`）及前端 7 步向导闭环；`agent_first_cut` 经 `tests/test_workbench.py` 与 `tests/test_workbench_agent.py` 使用离线 `fake_claude.py` 验证，未消耗真实外部 Anthropic API 配额进行在线 Agent 首版出片或 `first_cut` 完整 `render` MP4 的浏览器长链路导出；
- 未接入真实付费配额下的在线语音合成（仍为本地占位 `tts-preview`）、未在启用真实 `PEXELS_API_KEY` 或外部生图/生视频配额条件下实测在线素材采买；
- 所有实验与回归均未修改仓内既有 `projects/` 与 L5 正式风格。
