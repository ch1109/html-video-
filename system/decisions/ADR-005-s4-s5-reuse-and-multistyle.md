# ADR-005 S4 工作台、配方批量复用与 S5 第二差异风格闭环验收

- 状态：**S4 工具链、工作台、3 条配方复用短片及 S5 第二差异风格原生 16:9 实片已实测闭环（2026-12-06）**
- 日期：2026-12-06
- 关联：`workbench/`、`tools/{workbench,workbench_api,benchmark_s4,promote,assemble,studio}.py`、`scripts/{min_regression,validate_recipes}.py`、`styles/STYLE-003/candidates/0.1.0/`、`scenes/SCN-optics-telemetry/`、`projects/PROJECT-S4-REUSE-{1,2,3}/`、`projects/PROJECT-S5-OPTICS-DEMO/`、`ADR-004`
- 并发并存说明：本决议专注工作台基建、S4 批量复用实证（`REUSE-1/2/3`，后继留 `awaiting_review` 见 `ADR-006`）与 S5 第二差异风格首版实片；与同期并发落盘的 [`ADR-005-s4-efficiency.md`](file:///Users/chch/Desktop/%E8%A7%86%E9%A2%91%E5%88%9B%E4%BD%9C%E7%B3%BB%E7%BB%9F/AI_Video_Studio_V2.2/system/decisions/ADR-005-s4-efficiency.md) 并存互补（共同构成本阶段双轨验收事实）。

---

## 1. 结论摘要

1. **S4 本地可视化工作台与全流程交互闭环**：建成极简浅色编辑室工作台（`Studio Paper & Obsidian Stage`，`tools/workbench.py` + `tools/workbench_api.py` + `workbench/`），覆盖项目总览与新建、视频审片播放与 A/B 并排同步对照、时间码批注（带 PRD §14.1 六类归因与 `review/feedback.json` 回写）、可视化分镜与 `paramsSchema` 动态表单、9:16/16:9 安全区与主体保护区叠加、配音上传与全链路操作、私有素材拖入自动 `media_ingest` 入库与后台任务控制台，并完成 8 大用户旅程（J1–J8）真机 Headless Chrome E2E 全绿验收及 P0/P1/P2 新功能看图审校。
2. **S4 批量配方复用、无改源码装配与局部修订实证（`AT-17 / AT-21 / AT-23`）**：基于不可变 L5 风格 `STYLE-002@1.0.0`（暗房审片台）与已有高质感配方（`SCN-lightbox-dossier@0.1.0`、`SCN-lightbox-balance@0.1.0`、`SCN-lightbox-steps@0.1.0`），通过 `tools/studio.py` 产出 `PROJECT-S4-REUSE-1/2/3` 三条异构竖屏短片；共享配方源码 SHA-256 保持 **100% 零改动**（`SCN-lightbox-dossier/scene.html` 为 `5b3b656b...29cf9d`，`SCN-lightbox-balance/scene.html` 为 `7ff4cc4d...550ddb1`）；`PROJECT-S4-REUSE-1` 的 `SC02` 局部修订实测命中上游 `emit_timing` 与 `scene:SC01` 缓存，且保留 `v001.mp4` 逐字节不变。
3. **S5 持续治理、多风格差异化与 16:9 非口播全自动实片（`AT-11 / AT-12 / AT-16 / AT-27 / AT-30`）**：
   - 建成 `tools/promote.py` 实现跨风格兼容性强拦截（`AT-11`）、多参考借用冲突校验（`AT-30`）、L5 不可变风格晋升锁（`AT-12`）与反馈六类归因聚合（`triage-feedback`），配套 `scripts/min_regression.py` 6/6 全通过；
   - 落盘第二差异风格候选 `STYLE-003@0.1.0`（精密光学实验室 16:9 横屏 + 120 BPM 音乐驱动，`evidence 84/84` 100% 覆盖）及专属原生参数化配方 `SCN-optics-telemetry@0.1.0`，通过 `validate_recipes.py --check-hf` 全仓 **12 配方 / 24 边界用例 `ok: true`**；
   - 经 `studio.py` 全自动流水线产出 16:9 非口播 120 BPM 实片 `PROJECT-S5-OPTICS-DEMO (v002)`，`check_output` 11/11 全项 `pass`。

---

## 2. S4 效率基准与三条复用实片实测数据（AT-23 / AT-21）

### 2.1 `benchmark_s4.py` 队列对比（实测统计）

| 队列 | 项目数 | 渲染引擎 | 中位导出墙钟(s) | 最慢墙钟(s) | 配方/原创镜头 | 说明 |
|---|---:|---|---:|---:|---:|---|
| `s2-coldstart` | 4 | `hyperframes` | `16.90` | `17.29` | `0 / 16` | S2 冷启动自建场景 |
| `s3-production` | 2 | `html-director` | `231.09` | `242.65` | `0 / 18` | S3 重定制逐帧导出（含 189s 全稿与 20s 横屏） |
| `s4-reuse` | 6（已出片 3） | `hyperframes` | `6.80` | `7.20` | `6 / 0` | 纯复用高质感配方装配，零改配方源码 |

> 按 PRD §19.3 质量优先原则：`html-director`（S3 长/重定制）与 `hyperframes`（S4 6–7s 配方短片）属于不同复杂度样本，横向对比旨在追踪各队列缓存有效率（`44/44 = 1.0`）与无效重复消除；外部纯人工基线仍保持诚实标记 `unknown`。

### 2.2 S4 三条异构复用实片明细

| 工程与版本 | 风格与绑定配方 | 规格与时长 | 导出墙钟 | `check_output` 关键实测 | 局部修订与缓存实证 |
|---|---|---|---|---|---|
| **`PROJECT-S4-REUSE-1`**<br/>《跨境资金池税负双地对照》<br/>`v001` → `v002`（`awaiting_review`） | `STYLE-002@1.0.0`<br/>`SC01`: `SCN-lightbox-dossier`<br/>`SC02`: `SCN-lightbox-balance` | `1080×1920 @ 30fps`<br/>`220` 帧 / `tts-preview` | `v001`: `7.19s`<br/>`v002`: `6.80s`<br/>（`revise --execute` 总耗时 `15.67s`） | `loudness`: `-15.9 LUFS` / `TP -4.0 dBTP` (`pass`)<br/>`decode(0)` / `static-run(2.367s)`: `pass`<br/>`first-frame` / `blank-run`: `needs-review`（入场黑底渐变，已在联系表复核可读） | 执行 `studio.py revise --kind scene_text --scene SC02 --execute` 调高穿透税率：`v001.mp4` (`ef262b03...fbf7bb17`) 保留未删；`runs/cache-index.json` 中 `emit_timing` 与 `scene:SC01` `updatedAt` 保持 `20:59:34`，仅 `scene:SC02` 刷新至 `21:01:22` |
| **`PROJECT-S4-REUSE-2`**<br/>《数据跨境合规三道审查线》<br/>`v001`（`awaiting_review`） | `STYLE-002@1.0.0`<br/>`SC01`: `SCN-lightbox-steps`（挂 `bg-lighttable.png`，`exitDirection: "none"`）<br/>`SC02`: `SCN-lightbox-dossier` | `1080×1920 @ 30fps`<br/>`198` 帧 / `tts-preview` | `7.20s` | `loudness`: `-15.8 LUFS` / `TP -4.2 dBTP` (`pass`)<br/>`static-run(2.933s)`: `needs-review`（三步静帧可读段，联系表无空屏/溢出） | 验证多幕配方无改源码传入 `mediaAsset` 与 `exitDirection: "none"` 稳态切换 |
| **`PROJECT-S4-REUSE-3`**<br/>《离岸架构审计实拍混装简报》<br/>`v001`（`awaiting_review`） | `STYLE-002@1.0.0`<br/>`SC01`: `SCN-lightbox-dossier`<br/>`SC02`: `SCN-lightbox-balance` + `AST-S3-BROLL-DESK` 混装（`talk-media` + `overlayBox`） | `1080×1920 @ 30fps`<br/>`180` 帧 / `tts-preview` | `6.69s` | `loudness`: `-16.0 LUFS` / `TP -4.5 dBTP` (`pass`)<br/>`static-run(2.033s)`: `pass` | `AT-11` 先行实测拦截 `SCN-hybrid-broll-frame` 对 `STYLE-002@1.0.0`（缺失 `STYLE-001` 变量）不兼容；转用原生兼容配方 + `assetEdits`/`overlayBox` 避让主体保护区完成合规实拍混装 |

---

## 3. S5 多风格、版本治理与 16:9 非口播实片实证（AT-11/12/16/27/30）

1. **第二差异风格与强隔离（AT-11）**：
   - `STYLE-003@0.1.0`（`styles/STYLE-003/candidates/0.1.0/`）：1920×1080 横屏精密光学实验室风格，碳黑 `#0B0F17` / 板岩 `#131A26` / 钛白 `#E2E8F0` / 冰蓝脉冲 `#38BDF8` / 钨金刻度 `#D4AF37`，`compile_tokens build` 与 `evidence (84/84)` 全部通过。
   - 新增原生参数化配方 `scenes/SCN-optics-telemetry/`（仅兼容 `STYLE-003@0.1.0`，仅 `16:9`）；实测 `promote.py check-compat --recipe SCN-optics-telemetry --style STYLE-002@1.0.0` 返回 **`verdict: "rejected"`**（阻塞缺少 7 个 `STYLE-003` 变量），而 `--style STYLE-003@0.1.0` 返回 **`compatible`**。
2. **16:9 非口播全自动成片 `PROJECT-S5-OPTICS-DEMO (v002)`**：
   - 规格与驱动：`1920×1080 @ 30fps`、`180` 帧（`6.0s`）、`engine: "hyperframes"`、`timingDriver: "music"`（`120 BPM`，48kHz 双声道合成脉冲音轨经两遍 `loudnorm` 定标）。
   - 修复迭代实录：`v001` 渲染后通过亲眼审看 `previews/contact-sheet.png` 发现 HyperFrames 子合成 `<script>` 在 `document.body` 执行导致 `document.currentScript.parentElement` 误命中 `SC01`（两幕文字串台且第 2 幕静止），随后于 `v002` 将脚本定位修正为基于 `_scope_recipe_html` 隔离后的根容器，重跑全流水线耗时 **`6.01s`** 导出 `exports/v002.mp4`（SHA-256：`7f4d9c9f26da439986c90350b9be489a54a119ad27f1ad2c79032d445f49af77`）。
   - `check_output` 实测：**11/11 全项 `pass`**（`spec 1920x1080@30`、`duration 180f`、`decode 0 err`、`loudness -15.9 LUFS / TP -3.3 dBTP`、`first-frame 0.0469`、`static-run 2.433s`、`blank-run []`），并在联系表复核中确认第 1 幕 `OPT-CH01 // 532NM (0.014 λ RMS)` 与第 2 幕 `OPT-CH02 // 1064NM (99.94 % LOCK)` 独立动效正确切换。
   - **顺带根因修复**：
     - `tools/studio.py` 第 312 行补齐 `hf_check.run(p, tp, brand_zones=False)` 缺失参数；
     - `tools/assemble.py` 补全 HyperFrames 配方离线运行时装配（本地 `gsap`、`tokens.js`、`params/<SC>.js`、口播字幕 `captions.html`、音频探测与 `_scope_recipe_html` 多实例作用域隔离），并确保保留 `data-composition-id="{sc_id}"` 以通过 `hyperframes check` 子合成检查；
     - `scripts/validate_recipes.py` 支持读取 `tokens.json` 动态宽高与 fps，从而校验 16:9 原生配方边界。

---

## 4. 全仓回归与诚实边界

1. **全仓验证快照（2026-12-06）**：
   - `scripts/validate_recipes.py --check-hf`：**12 配方 / 24 边界用例全 `ok: true`**；
   - `scripts/min_regression.py`：**6/6 通过**（`styles_evidence` 4 风格、`recipes_manifest` 12 配方、`AT-11`、`AT-30`、`AT-12` 沙箱晋升锁、`S4` 基准读取）；
   - `tools/sync_registry.py`：`status: "pass"`（`styles: 4`, `recipes: 12`, `assets: 7`, `issues: []`）；
   - `.venv/bin/pytest -q`：**`241 passed in 23.97s`**（全仓 0 失败、0 跳过）。
2. **诚实边界与未覆盖项**：
   - `PROJECT-S4-REUSE-1/2/3` 均使用 `tts-preview` 占位配音（非真人正式配音），`S4` 与 `S5` 成品当前均处于 `awaiting_review` 状态；
   - 本次视觉与音频审校依据联系表、`hf-check` 及 `check_output` 客观指标与逐帧截图，**尚未执行真人连续全片观看与主观人耳听感审评**；
   - `STYLE-003@0.1.0` 当前仍位于 `candidates/0.1.0/` 候选态，尚未按 `AT-12` 晋升为不可变正式 L5 版本（待用户审片认可后可执行 `promote.py promote-style`）；
   - 外部商业图库 `PEXELS_API_KEY` 与商业生图配额未配置，对应在线采集仍维持离线/降级策略。
