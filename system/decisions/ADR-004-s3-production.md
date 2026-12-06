# ADR-004 S3 核心自动生产闭环、混装与非口播交付验收

- 状态：**已收口（S3-T1–T8 全部完成，两项实物成片已推进至 `approved`，`GEX-007` / `GEX-008` 已批准入库，2026-12-06）**
- 日期：2026-12-06
- 关联：`specs/S3-production/`、`tools/{studio,assemble,media_ingest,asset_acquire,_cache,_budget,_recipe}.py`、`scripts/s3_resilience.py`、`projects/PROJECT-S3-FULL-OISP/`、`projects/PROJECT-S3-VISUAL-16X9/`、`golden-examples/index.json`、`quality/LESSONS.md`、`ADR-003`

---

## 1. 结论

1. **核心自动生产闭环与统一入口跑通并经真实故障回归验证**：S3-T1–T5 建立了统一 CLI 入口 `tools/studio.py`（`init / plan / assemble / preview / check / render / resume / revise / status` 与 `--direct` 保留全门禁模式）、步骤级 SHA-256 输入指纹缓存与 Scene 局部失效传播（`tools/_cache.py`）、原子预算/权限与分类重试守卫（`tools/_budget.py`）、私有素材探针/VFR 转码/Catalog 入库（`tools/media_ingest.py`）、四路由供应链适配器（`tools/asset_acquire.py`）、参数化配方装配与保护区校验（`tools/assemble.py`），并通过 `scripts/s3_resilience.py` 6/6 故障恢复实测。
2. **双渲染引擎与非口播 / 跨画幅独立路径实测闭环**：`emit_timing.py`、`render.py`、`check_output.py` 与 `project_state.py` 向后兼容扩展支持 `hyperframes` / `html-director` 双引擎、`timingDriver: "speech" | "music"` 以及 `9:16` / `16:9` / `1:1` 多画幅，均经 233 条单元测试与两项真实 MP4 导出验证。
3. **两项异构 S3 实物成片通过独立上下文复核、定向精修并获用户 `approved`**：
   - `PROJECT-S3-FULL-OISP`（189s 竖屏全稿 + 混装 `AST-S3-BROLL-DESK` + 局部修订 `v001 → v002 → v003`）；
   - `PROJECT-S3-VISUAL-16X9`（20s 1920×1080 横屏 120 BPM 纯音乐节拍驱动 `v001 → v002`，11/11 全绿 `pass`）。
4. **资产与经验沉淀**：共有 9 个配方通过 18/18 边界测试，`STYLE-002@1.0.0` 已于前期合并稳居 L5 正式库，`GEX-007` 与 `GEX-008` 获用户批准晋升 `status: "approved"`；T8.1 独立复核所暴露的相对路径缓存失效缺陷与 4 项工程规律正式沉淀为 `BP-032`–`BP-035`。

---

## 2. S3 交付工具与能力清单（T1–T5）

| 模块 / 脚本 | 核心能力 | 验收与测试覆盖 |
|---|---|---|
| `tools/_cache.py` | 步骤输入 SHA-256 指纹、Scene 依赖扩散、`emit_timing` 上游保护、相对工程路径规范化（T8.1 修复双倍前缀 bug） | `tests/test_cache_and_budget.py` + `FULL-OISP` 真缓存命中实测 |
| `tools/_budget.py` | 外部调用 `permissions` 硬拦截、`runs/budget-ledger.json` 原子预留/结算、`unknown` 费用诚实记账、三类错误重试上限（不限审美迭代） | `tests/test_cache_and_budget.py` + `scripts/s3_resilience.py` (`AT-20/22`) |
| `tools/_recipe.py` | 抽取共享配方/Schema/范例校验纯函数，消除 `validate_recipes.py` 与 `assemble.py` 重复逻辑 | `tests/test_recipes_and_examples.py` + `scripts/validate_recipes.py` |
| `tools/media_ingest.py` | 私有音视频 `ffprobe` 探针、VFR 检测与 CFR 转码、代表帧提取、`media/footage/<ID>.meta.json` 与 `media/catalog.json` 目录检索 | `tests/test_media_ingest.py` + `AST-S3-BROLL-DESK` 真实入库与混装（`AT-16`） |
| `tools/asset_acquire.py` | `local` / `pexels` / `procedural` / `image-generation` 四路由统一 `search / acquire / inspect`；无密钥/断网/超额/非商用许可严格 `blocked` | `tests/test_asset_acquire.py` + `s3_resilience.py`（`AT-13/14/18`，Pexels 按 Q3 保持离线 Mock） |
| `tools/assemble.py` | 参数化配方装配（共享源码 zero-edit + 参数越界阻断）、`displayMode` 六模式、`sourceMapping` / `safeZones.subject` 冲突检查、跳过未失效场景缓存覆写 | `tests/test_assemble.py` + `tests/test_at17_craft_recipes.py`（`AT-17/19`） |
| `tools/studio.py` | 全流程子命令（`init`–`status`）、`resume --execute` 跨会话恢复、`revise --execute` 局部重渲染与 `--direct` 直出保留全门禁 | `tests/test_studio_pipeline.py`（`AT-09/10/15`） |
| `scenes/` 跨画幅配方 | 新增 `SCN-editorial-callout@0.1.0` 与 `SCN-hybrid-broll-frame@0.1.0`（支持 `9:16` / `16:9`），连同此前 7 个共 9 个配方 | `validate_recipes.py --check-hf` **9 配方 18/18 用例 `ok: true`** |

---

## 3. 两项 S3 实物成片实测对照与局部修订证据（T6 / T7 / T8.1）

| 工程与终版状态 | 规格与驱动 | `check_output` 终检核心实测 | 单次导出耗时 / 外部成本 | 版本演进与局部修订实证 |
|---|---|---|---|---|
| **`PROJECT-S3-FULL-OISP`**<br/>`exports/v003.mp4`（`20M`）<br/>状态：**`approved`**<br/>SHA-256：`b77d5cff...aba075a` | `1080×1920 @ 30fps`<br/>`5670` 帧 / `189.0s`<br/>`html-director` + `speech`<br/>（`tts-preview` + FunASR 0.9943 覆盖 + 12 轨混音 + `SC05` 混装） | `spec` / `duration(5670)` / `decode(0)`：`pass`<br/>`loudness`：**`-16.0 LUFS / LRA 1.0 / TP -3.8 dBTP`**（`pass`）<br/>`silence: []` / `edge-silence: 0.0s / 0.678s`（`pass`）<br/>`first-frame: 0.9758` / `blank-run: []`（`pass`）<br/>`static-run`: `12.733s`（`SC04 S006` `f2201..2582` 口播阅读段，`needs-review`） | `v001`: `248.68s`<br/>`v002`: `244.10s`<br/>`v003`: `242.25s`<br/>外部费用：**¥0 / \$0**<br/>（外部生图 HTTP 503 降级 `procedural`） | `v001`（`ac6c014f...`）→ `SC07` 局部修订 `v002`（`e14bb176...`）→ T8.1 全面复核修订 `v003`。<br/>执行 `studio.py revise --kind scene_text --scene SC07 --execute`：`plan` 未重跑；`runs/cache-index.json` 中 `emit_timing` 与 `scene:SC01..SC06` `updatedAt` 保持 `17:08:22` 未刷新，仅 `scene:SC07` 刷新为 `17:09:13`；全部 11 项产物 `sha256` 均为真实摘要；`v001/v002/v003` 全部历史留存完好 |
| **`PROJECT-S3-VISUAL-16X9`**<br/>`exports/v002.mp4`<br/>状态：**`approved`**<br/>SHA-256：`16df720f...7eaaecd` | `1920×1080 @ 30fps`<br/>`600` 帧 / `20.0s`<br/>`html-director` + `music` 120 BPM（40 拍同步，无伪口播字幕） | **11/11 全部 `pass`**：<br/>`spec(1920×1080@30)` / `duration(600)` / `decode(0)`：`pass`<br/>`loudness`：**`-16.0 LUFS / LRA 0.9 / TP -1.1 dBTP`**（`pass`）<br/>`silence: []` / `edge-silence: 0.0s / 0.082s`（`pass`）<br/>`first-frame: 0.0308` / `static-run: 1.9s` / `blank-run: []`（`pass`） | `v001`: `216.29s`<br/>`v002`: `219.54s`<br/>外部费用：**¥0 / \$0**<br/>（`bg-titanium-bench.png` 降级 `procedural`） | `v001`（`c2ec503a...`）→ T8.1 修复切幕叠影、示波器波形断尾与 Act 5 微距十字准星后输出 `v002`（`11/11 pass`）；`studio.py plan` 实测 `cacheHit: true` |

---

## 4. T8.1 独立上下文复核发现与根因处置摘要

两位未共享制作先验的干净上下文独立 `research` Reviewer 分别完成静态、代码与质检审计（原始全文见各自 `checks/review-report.md`），核心阻塞与重要发现及修复如下：
1. **工程底座缺陷（B-04，写入 `BP-032`）**：`tools/_cache.py` 中 `_norm_output_rel` 在传入相对工程路径时未正确消除仓库前缀，导致 `runs/cache-index.json` 全部记录 `sha256: "MISSING"` 且 `is_hit()` 恒失效；同时 `assemble.py` 无条件覆写未失效场景缓存。修复并补充回归单测后，两项工程实测均恢复真 `sha256` 与 `cacheHit: true`。
2. **`PROJECT-S3-FULL-OISP` 视觉与混装修复（B-01/02/03, M-01/02/03/04）**：锁定 `#counsel-rule`（`top: 184px`）消除 `SC02–SC03` 32s 压字遮挡；为 `S009` 补齐三步导览卡并延后 `#sc5-viewport` 至 `S010` 展开消除 `8.53s` 静态冻结假视频；用深胡桃木审计台重制高对比 `AST-S3-BROLL-DESK` 消除 `SC05` 静止告警；清理调试 HUD 词与机械保底微动；将 `SC07` 进度条修正为严格单调递进；实现中文语义双行均分断行并对齐 `STYLE_PACK.md` 字体说明。
3. **`PROJECT-S3-VISUAL-16X9` 节奏与波形修复（重要 #1–#4）**：重构 4.0s/8.0s/12.0s/16.0s 为正拍零重叠切换消除 `Act 3→4` 叠字重影；扩展 `wavePath()` 至 `[-240, 1968]` 并加 `<clipPath>` 解决示波器端头悬空；移除工程测试文案，落实 Act 5 微距校准十字准星并将 40 拍及 `S001 cues` 写入 `storyboard.json`。

---

## 5. 回归验证、诚实边界与 S4 衔接

1. **T8.3 收口前全量回归结果**：
   - `scripts/validate_recipes.py --check-hf`：**9 配方 / 18 边界样例全 `ok: true`**，0 错误；
   - `scripts/s3_resilience.py`：**6/6 故障注入与局部修订全通过**；
   - `tools/sync_registry.py`：`status: "pass"`（`recipes: 9, assets: 7`，`issues: []`；含 S3 本域 3 风格及并入工作台候选风格共 4 风格）；
   - `.venv/bin/pytest --tb=short`：**`233 passed in 23.76s`**（0 失败、0 跳过）。
2. **诚实声明与未覆盖范围**：
   - 外部生图 API（`gemini-3.1-flash-image`）实测返回 `HTTP 503 UNAVAILABLE`，两项工程静态视觉台面与 `AST-S3-BROLL-DESK` 均以程序化路线（`"provider": "procedural"`）交付并如实建档；`Pexels` 保持离线 Mock 与无密钥阻断测试。
   - 本次双成片验收依据为接触表、关键帧网格图与 `ffmpeg / check_output` 客观指标，**未做真人连续全片观看及主观人耳音频试听**；`PROJECT-S3-FULL-OISP` 采用 `tts-preview`（`formal: false`）占位配音，后续商用需置换真人录音并重跑对齐。
3. **进入 S4（效率与复用对照）条件已就绪**：S3 已建立多工程、跨画幅、可复用配方、真实输入缓存与成本/时长基准账本，可作为 **S4** 验证“同类新剧本低耗时复用制作”与“人工工作台对照”的坚实底座。
