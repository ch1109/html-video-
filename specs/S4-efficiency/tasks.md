# S4 效率与复用对照 — 任务清单（tasks.md）

> 状态：**已完成并验收关闭（2026-12-06）**｜每个阶段完成后单独 commit 并勾选｜括号内为对应需求与验收用例

## T0 启动确认（开工门禁）
- [x] T0.1 用户审阅 S4 计划并确认 Q1–Q4（3+1 新脚本对比队列、双基线诚实对照、`tts-preview` + `hyperframes` 配方主链路、PRD §19.3 质量一票否决门槛，2026-12-06）

## T1 规格落盘与效率度量引擎升级（TDD，R1 / AT-23）
- [x] T1.1 新建 `specs/S4-efficiency/{requirements,design,tasks}.md` 与 `specs/S4-efficiency/baselines.json`（录入 S2/S3 真实冷启动数据与外部人工 `unknown`）
- [x] T1.2 扩展 `tools/benchmark_s4.py` 与 `tests/test_benchmark_s4.py`：接入 `runs/effort-ledger.json`、新增中位数/最慢值、`byGroup` 分组、同质量门禁与基线对照函数，保留失败与 `unknown` 诚实记录
- [x] T1.3 最小增量更新 `workbench/js/projects.js` 工作台基准面板展示中位数/最慢值与质量资格
- [x] 验证：`.venv/bin/pytest tests/test_benchmark_s4.py tests/test_workbench.py -q`（8 passed）与 `.venv/bin/python scripts/min_regression.py`（6/6 ok）全绿

## T2 高频暗房配方补齐与多 Scene 参数化装配打通（R2 / AT-16/17/19）
- [x] T2.1 基于 `STYLE-002@1.0.0` 新建 `scenes/SCN-lightbox-steps/` 与 `scenes/SCN-lightbox-broll/`，扩展 `tests/test_recipes_and_examples.py` 并通过 `validate_recipes.py --check-hf` 与 `sync_registry.py`
- [x] T2.2 升级 `tools/assemble.py` 支持多 Scene HyperFrames 命名空间隔离装配、本地字体/GSAP/音频部署与纯 Token 字幕轨生成，新增 `tests/test_assemble.py` 多幕装配单测
- [x] 验证：11 个 S1–S4 配方 22/22 边界 `ok: true`（另 1 个并发目录 `SCN-optics-telemetry` 不在 T2 修改范围内）、`min_regression.py` 6/6 ok、`.venv/bin/pytest --tb=short` 241 passed

## T3 三条异构新业务脚本复用成片与局部修订实测（R2/R3/R5，AT-08/16/17/19/21/23/28）
- [x] T3.1 自主生产 `PROJECT-S4-A`（数据比例比对 · 纯配方 `faithful`，真实跑通 `totalRecipeShots > 0`）
- [x] T3.2 自主生产 `PROJECT-S4-B`（流程步骤清单 · 配方 + 1 镜 `R3` 主动原创 high-impact Scene，验证 AT-28）
- [x] T3.3 自主生产 `PROJECT-S4-C`（实拍混装 + 跨项目复用私有库 `AST-S3-BROLL-DESK`，导出 `v001.mp4`）并执行真实单 Scene 局部修订导出 `v002.mp4`（验证 `emit_timing` 与 `SC01/SC02..SC06` 缓存命中未重跑、0 无关重做）
- [x] 验证：3 个工程全部产出真 MP4、`contact-sheet.png`、`output.json`（0 fail，11/11 pass）与 `effort-ledger.json`

## T4 同脚本 `faithful` vs `evolve` 动态盲审对照（R4 / AT-26）
- [x] T4.1 复用 `S4-C` 脚本与混音制作演进候选 `PROJECT-S4-C-EVOLVE`，使用 `compare_variants.py` 与 `review_packet.py --mode compare` 生成盲序对照包（`blind-key.json` 隔离）与本地并排对比 MP4

## T5 干净上下文独立 Reviewer 五维评审、定向修复与总报告（R6 / §13.3）
- [x] T5.1 启动独立上下文 Reviewer 对 `S4-A/B/C` 与盲序 `X/Y`（`S4-C` vs `S4-C-EVOLVE`）进行三轮五维打分与静态审片，落盘 `review-report.md` 与 `blind-review-report.md`
- [x] T5.2 完成三轮定向根因修复（`assemble.py` 毫秒截断无缝衔接、暖棉纸 `#EAE2D1` 实体叠层、`03 项` 消歧、`加倍罚回` 补全、0 `container_overflow`、`alignment` 与 `index.motion.json` 闭环）并重渲，四片五维全部 ≥ 4.0（4.17 / 4.29 / 4.59 / 4.50）写入 `effort-ledger.json`
- [x] T5.3 生成 `specs/S4-efficiency/benchmark-report.md` 实测总报告并跑通全部 5 项自动化回归（`sync_registry` / `min_regression` 6/6 / `s3_resilience` 6/6 / `validate_recipes` 24/24 / `pytest` 242 passed）

## T6 用户工作台实播验收与 `ADR-005` 收口（§18 S4）
- [x] T6.1 向用户呈报 S4 全套成片、双盲并排对照、`benchmark-report.md` 与工作台启动入口供实播验收
- [x] T6.2 根据用户验收结果推进成片/新配方至 `approved`，归档 `system/decisions/ADR-005-s4-efficiency.md` 并更新 `quality/LESSONS.md`、`README.md`、`.claude/PROJECT.md`，确认进入 **S5（多风格扩展）**
