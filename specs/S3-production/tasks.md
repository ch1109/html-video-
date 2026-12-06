# S3 核心自动生产闭环 — 任务清单（tasks.md）

> 状态：**已验收关闭（2026-12-06，见 `ADR-004-s3-production.md`）**｜每个任务完成后单独 commit 并勾选｜括号内为对应需求与验收用例

## T0 启动确认（开工门禁）
- [x] T0.1 用户审阅 `specs/S3-production/{requirements,design,tasks}.md` 并拍板 **Q1–Q5**（2026-12-06 已全数确认：Q1 `1203-oisp-full` + `tts-preview` + 本地实拍片段混装；Q2 不绑定 `STYLE-002`，两条实片按 `director-craft.md` 自立 `STYLE_PACK`；Q3 Pexels 保持离线 Mock；Q4 `16:9` 采用 `music` 节拍驱动；Q5 并行推进）

## T1 统一底座、缓存、预算守卫与通用契约扩展（TDD，R1–R2）
- [x] T1.1 新增 `tools/_cache.py` 及单测 `tests/test_cache_and_budget.py`：实现步骤输入指纹、Scene 依赖失效扩散计算、局部改字不失效上游音轨/他镜缓存
- [x] T1.2 新增 `tools/_budget.py` 并在 `tests/test_cache_and_budget.py` 补充单测：`runs/budget-ledger.json` 原子预留/失败对账、费用 `unknown` 记录、硬预算阻断与分类重试上限（不限审美探索）
- [x] T1.3 抽离 `tools/_recipe.py` 共享模块（重构 `scripts/validate_recipes.py` 复用之，消除重复代码）
- [x] T1.4 向后兼容扩展 `emit_timing.py`、`render.py`、`check_output.py`、`project_state.py` 及 `tests/test_non_speech_and_engines.py`：支持双渲染引擎（`hyperframes` ｜ `html-director`）、非口播 `timingDriver` 与 `16:9`/`1:1` 多画幅
- [x] 验证：`.venv/bin/pytest -q` 全绿（既有 205 单测 + 新增 7 条 T1 单测共 212 passed，零回归）

## T2 私有素材入库与统一供应链适配器（TDD，R3）
- [x] T2.1 新增 `tools/media_ingest.py` 及单测 `tests/test_media_ingest.py`：私有视频/图片 `ffprobe` 探针、VFR 检测/CFR 映射、关键帧提取、`media/footage/<ID>.meta.json` 入库与目录过滤检索（AT-16）
- [x] T2.2 新增 `tools/asset_acquire.py` 及单测 `tests/test_asset_acquire.py`：实现 `search / acquire / inspect` 统一接口，覆盖 `local` / `pexels` / `procedural` / `image-generation` 四类路由；验证环境变量密钥隔离、无密钥/断网/限额/越权/未确认许可严格 `blocked`（AT-13/14/18）
- [x] T2.3 按 Q3 用户授权情况执行真实 Pexels 搜索下载实测（已完成本地 Mock HTTP + 无密钥/HTTP 429 真阻断测试；真实在线密钥实测待 Q3 授权配置 `PEXELS_API_KEY` 后补跑）
- [x] 验证：`.venv/bin/pytest -q` 与 `tools/sync_registry.py` 全部通过且 0 授权越权隐患

## T3 参数化装配与统一 `studio.py` 入口（TDD，R1/R4/R5）
- [x] T3.1 新增 `tools/assemble.py` 及单测 `tests/test_assemble.py`：参数化配方装配（R1/R2 无改源码替换文案/合法素材，AT-17）、`displayMode` 六模式、`sourceMapping`/`assetEdits` 源帧不越界及主体保护区检查（AT-19）
- [x] T3.2 扩展 `tools/studio.py` 及单测 `tests/test_studio_pipeline.py`：实现 `init / plan / assemble / preview / check / render / resume / revise / status` 与 `--direct` 直出模式（「待人工验收」标记+强制门禁不跳过，AT-09/10/15）
- [x] 验证：`.venv/bin/pytest -q` 全绿；单 CLI 可无人工工作台跑通合成小样（AT-10）

## T4 故障恢复、局部修订与分类修复回归脚本（R6）
- [x] T4.1 新增 `scripts/s3_resilience.py`，在临时工程执行全套 6 类真实故障/修订注入（缺素材恢复 AT-07、单 Scene 修订缓存命中 AT-08/21、预算耗尽停机 AT-20、三类错误分治修复 AT-22、Pexels 异常 AT-18、生图无权限阻塞 AT-14）
- [x] 验证：`.venv/bin/python scripts/s3_resilience.py` 输出全项符合预期（`pass`，6/6 通过）

## T5 通用高质感参数化配方与 AT-17 替换验证（R4）
- [x] T5.1 按 `director-craft.md` 新增 2 个跨画幅高质感参数化配方（`SCN-editorial-callout` 与 `SCN-hybrid-broll-frame`，支持 `9:16` / `16:9`），通过 `validate_recipes.py --check-hf` 与 `sync_registry.py`
- [x] T5.2 通过 `tests/test_at17_craft_recipes.py` 验证 AT-17（替换文案参数与合法素材完成装配且共享源码 sha256 零修改，越界参数强阻断）；两条实片按 Q2 自立 `STYLE_PACK.md` 不绑定 `STYLE-002@0.1.0`
- [x] 验证：`validate_recipes.py --check-hf` 全部 9 个配方 18/18 边界用例 `ok: true`；`sync_registry.py` 0 issues（`styles: 3, recipes: 9, assets: 6`）

## T6 实片一：完整真实脚本自主出片 `PROJECT-S3-FULL-OISP`（R5/R7，AT-06/07/08/09/16/19/21）
- [x] T6.1 通过 `studio.py init → plan` 完成全脚本导演规划与 Sound-First 音频/对齐（`188.47s` `tts-preview` + FunASR 1046 token 对齐覆盖率 `0.9943` + `AST-S3-BROLL-DESK` 私有库入库与 300 帧采样混装 AT-16/19）
- [x] T6.2 执行完整构建、12 轨音效混音与正式导出 `exports/v001.mp4`（5670 帧，`1080×1920@30`，`-16.0 LUFS`，通过 `contact-sheet.png` 与 `studio.py resume` 只读断点恢复验证 AT-09）
- [x] T6.3 对 `SC07` 实施真实局部修订（`studio.py revise --kind scene_text --scene SC07 --execute`），核验 `emit_timing` 缓存命中未重跑 `plan`、`v001.mp4` sha256（`ac6c014f...`）保持未变，输出修订对照与 `exports/v002.mp4`（10/11 项 `pass`，`static-run: 13.067s` 记入 `needs-review` 待 T8.1 独立复核处置）
- [x] 验证：真实 MP4 可播放且主音轨连续（-16.0 LUFS / TP -3.8 dBTP / 无削波/无中段静音）、混装避让 `safeZones.subject` 无越界遮挡、缓存命中与局部修订日志可核验

## T7 实片二：非口播跨画幅作品 `PROJECT-S3-VISUAL-16X9`（R2/R7，AT-27/28/29）
- [x] T7.1 使用 `1920×1080`（16:9 横屏）与非口播 `timingDriver="music"`（120 BPM 合成音轨），通过 `studio.py` 完成非口播全链路生产与真实 MP4 导出（`exports/v001.mp4`，600 帧，`1920×1080@30`，`-16.0 LUFS`，`blank-run []`）
- [x] 验证：`emit_timing`、`check_output` 与联系表对无口播/无字幕/横屏指标全部合理处理（不被旧竖屏口播规则阻塞）

## T8 独立上下文复核、用户验收与 `ADR-004` 收口（R7/R8）
- [x] T8.1 由干净上下文独立 Reviewer 分别审阅 `PROJECT-S3-FULL-OISP` 与 `PROJECT-S3-VISUAL-16X9` 复核包（各自留存 `checks/review-report.md` 原始报告、单列静态/听感未覆盖范围），并完成全部阻断/重要问题根因修复与定向重渲：`tools/_cache.py` 相对路径防重与 `assemble.py` 跳过未失效场景、`VISUAL-16X9` 产出 `v002.mp4`（11/11 全 `pass`）、`FULL-OISP` 升级高对比 `AST-S3-BROLL-DESK` 与修复 B-01~B-04/M-01~M-04 产出 `v003.mp4` 并在 `runs/cache-index.json` 验证真实 `sha256` 缓存命中
- [x] T8.2 向用户呈报两项 S3 实物成片、局部修订对照、故障恢复实测报告、真实阶段耗时/成本/缓存统计与 `STYLE-002@0.1.0` 审阅；按用户批准决定是否发布首个 L5 正式风格与批准相关 `golden-examples`（2026-12-06 用户全面确认验收，两项成片推进 `approved`，`GEX-007` 与 `GEX-008` 已批准入库，`STYLE-002@1.0.0` 稳居 L5 锁定库）
- [x] T8.3 编写 `system/decisions/ADR-004-s3-production.md`，更新 `quality/LESSONS.md`（`BP-032`–`BP-035`）、`README.md` 与 `.claude/PROJECT.md`，请用户确认进入 **S4（效率与复用对照）**
