# S5 多风格差异化与版本治理收口 — 任务清单（tasks.md）

> 状态：**已确认推进中（2026-12-06）**｜每个阶段完成后单独明确路径 commit 并勾选｜T6.1 呈报用户实播验收后方可推进 T6.2 晋升与归档

## T0 规格文档基线
- [x] T0.1 创建 `specs/S5-multistyle/{requirements,design,tasks}.md` 并记录 Q1–Q4 批准决策与 S5 全阶段实施计划

## T1 工程门禁、治理入口与 P1 离线扩展（R1 / R2）
- [x] T1.1 `tools/assemble.py` 接入 `AT-11` 跨风格兼容硬拦截（`RECIPE_STYLE_INCOMPATIBLE`）与 `styleRef` 缓存键
- [x] T1.2 `tools/studio.py` 新增 `compat` / `mix` / `triage` / `promote-style` 子命令，`workbench_api.py`/`workbench.py` 新增 `/api/promote/triage` 与 `video-generation` 状态展示
- [x] T1.3 `tools/asset_acquire.py` 扩展 `video-generation` 离线契约与权限/预算硬阻断；`tools/media_ingest.py` 增加轻量化离线语义同义词检索（`clipEnabled: false`）
- [x] T1.4 扩充 `scripts/min_regression.py` 至 9 项与对应单元测试，跑通 `.venv/bin/pytest` 与回归

## T2 `STYLE-003` 原生 16:9 光学配方矩阵（R3）
- [x] T2.1 新增 `scenes/SCN-optics-waveform/`（双频共路示波对照）含示例与文档
- [x] T2.2 新增 `scenes/SCN-optics-matrix/`（四通道精密校准矩阵）含示例与文档
- [x] T2.3 运行 `sync_registry.py` 与 `validate_recipes.py --check-hf` 确认 14 配方 / 28 边界用例 100% 通过

## T3 `STYLE-003` 四幕 16:9 非口播标杆片（R3 / AT-27 / AT-28）
- [x] T3.1 初始化 `PROJECT-S5-OPTICS-FULL`、程序化合成 20s 120 BPM 脉冲音轨、完成 4 幕（3 配方 + R3 原创 `SC04`）与 `index.motion.json` 装配
- [x] T3.2 走通 `plan → assemble → preview → check → render`，确认 `check_output` 11/11 与 `hf_check` 通过并记录 `effort-ledger.json`

## T4 `AT-12` 版本升级对照 & `AT-30` 合法借用实片（R4 / R5）
- [x] T4.1 创建 `styles/STYLE-002/candidates/1.1.0/` 并完成 `tokens.evidence.json` 100% 校验
- [x] T4.2 产出同脚本同音频对照片 `PROJECT-S5-V100-BASE` vs `PROJECT-S5-V110-CAND` 及盲序对比包，校验 `1.0.0` SHA-256 与历史锁定零变化
- [x] T4.3 产出 `PROJECT-S5-MIX-CHECK`（含 `AT-11` / `AT-30` 审计记录、暗房合规色彩与精密动效借用），跑通全门禁链

## T5 独立评审、精修闭环、待审盘点与全量回归（R6）
- [x] T5.1 启动三组隔离 `research` Reviewer：审计 `OPTICS-FULL`、盲审 `V100 vs V110` + 审计 `MIX-CHECK`、只读盘点 `PROJECT-S4-REUSE-{1,2,3}` + `OPTICS-DEMO` 输出 `pending-review-audit.md`
- [x] T5.2 若有未达标项完成根因精修与复评，重跑全部 5 项全仓回归与 `benchmark-report.md` 刷新并确认全绿

## T6 用户实播验收与 `ADR-006` 最终收口
- [ ] T6.1 向用户呈报 S5 全部产物、盲审对比、`pending-review-audit.md` 与工作台入口，停止等待用户实播裁决（严禁提前 `promote` 或 `approved`）
- [ ] T6.2 依据用户裁决执行获批风格版本晋升（`STYLE-003@1.0.0` 及可选 `STYLE-002@1.1.0`）、工程 `approved`、归档 `system/decisions/ADR-006-s5-multistyle.md` 并更新仓级文档完成闭环
