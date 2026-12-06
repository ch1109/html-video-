# S2 风格迁移与演进验证 — 任务清单（tasks.md）

> 状态：**已确认（2026-12-06）**｜每个任务完成后单独 commit 并勾选｜括号内为对应需求

## T0 启动确认
- [x] T0.1 用户审阅并确认启动 S2（2026-12-06 决定：政策类主题、继续使用 `tts-preview`、授权 Codex/Antigravity/Flow 生成隐喻素材、先行制作适配音效）；三条政策脚本草案已归档至 `specs/S2-migration/scripts/` 待确认正文

## T1 工具补强（TDD，R1）
- [x] T1.1 `emit_timing.py` 扩展及单测：`cue.verify` 支持 `holdsFor`（`LABEL_HOLD_TOO_SHORT`，默认 ≥ 1.0 s）与 `LABEL_REPEATS_CAPTION`（warning + 短词豁免）；验证全套历史单测仍绿
- [x] T1.2 抽取 `tools/_compare.py` 共享对比辅助，并新增 `tools/compare_variants.py` 及单测（并排视频、成对帧、`--blind --seed` 确定性盲序与 `blind-key.json`、节奏/色调/可读时长汇总）
- [x] T1.3 扩展 `tools/review_packet.py --mode compare` 及单测（盲序复核包隔离 `blind-key.json` 与自评）
- [x] T1.4 程序化音效库 `tools/sfx_lib.py`（`media/sfx/SFX-*.wav` + `.meta.json`）与帧级混音工具 `tools/audio_mix.py` 及单测；运行 `sync_registry.py` 收录音效资产
- 验证：`.venv/bin/pytest -q` 全绿；`S0`/`S1` 历史单测零回归

## T2 三条迁移脚本与独立导演（R2）
- [x] T2.1 定稿 M1（数据/比例对比）、M2（因果/流程 AT-05）、M3（观点对比/反直觉论证）三条全新短脚本（20–40 s），生成或导入对应口播并完成词级对齐与停顿一致性选型
- [x] T2.2 独立编写 3 份 `plan/storyboard.json`（含 `genomeRefs`、`creativeRationale`、`holdsFor` 可读断言），提交「结构差异自查表」（确认无 AP-001 动态 PPT 感、M2 覆盖 AT-05 连续 Scene）
- 验证：3 份分镜通过 `emit_timing.py` 校验（0 blocking issues，含 `LC-S1-10` 可读时长通过）

## T3 三条 `faithful` 迁移实现（R3，AT-03、AT-05）
- [x] T3.1 实现 `PROJECT-S2-MIG-1`（M1 数据与比例对比），通过完整门禁链（lint → hf_check → render → check_output → 联系表）
- [x] T3.2 实现 `PROJECT-S2-MIG-2`（M2 覆盖 AT-05「文件高亮 → 提取数字 → 展开分类」共享 DOM 连续 Scene），通过完整门禁链
- [x] T3.3 实现 `PROJECT-S2-MIG-3`（M3 观点对比与反直觉论证），通过完整门禁链；若用户提供了合法图片/截图素材，在适配镜头中验证 `GEN-012` 证据照片框
- 验证：3 个项目均统一引用 `STYLE-001@0.1.0` tokens，`check_output` 含 `static-run` / `blank-run` 全部通过（注：本轮未提供额外真实合规新闻照片，S2-T3 已由 `image-generator` 金属隐喻素材与纯 HTML/SVG 图表完整交付）

## T4 `evolve` 演进实验与真实动态对照（R4，AT-26、AT-28）
- [x] T4.1 针对选定脚本编写 `innovationHypothesis` 并实现 `PROJECT-S2-EVOLVE`（含 `GEN-013` 图谱节点推近可读性提升及构图/隐喻/节奏改进），通过完整门禁链
- [x] T4.2 运行 `compare_variants.py --blind` 产出 `faithful` vs `evolve` 并排/盲序视频、成对联系表与客观度量表
- [x] T4.3 按对照度量初步调优（记录每轮改动与改善/退化项），确保两者均处于可公平比较的最佳工程状态
- 验证：两候选在同脚本、同口播、同授权边界下均通过全部硬门禁

## T5 独立上下文 Reviewer 复核与定向修订（R5）
- [x] T5.1 用干净上下文子代理分别复核 `PROJECT-S2-MIG-{1,2,3}`（重点查风格辨识度、PPT 感、连续性、可读性）与 `compare` 盲序包（匿名评判 X vs Y）
- [x] T5.2 逐条核实复核意见并完成定向修订、重渲、重跑 `compare_variants` 与回归校验，报告中单列静态/听感未覆盖项
- 验证：所有阻塞与重要缺陷闭环；复核结论真实入库（4 工程均已推进至 `awaiting_review` 待用户观看终裁）

## T6 首批可复用配方与审美范例沉淀（R6）
- [x] T6.1 从已验证工程抽离 3–5 个高频场景/功能配方至 `scenes/<SCN-id>/`（`manifest.json`、`scene.html/js`、`README.md`、短/长文案边界示例 `examples/`），完成边界测试并标记 `validated`
- [x] T6.2 建立 `golden-examples/index.json` 首批范例索引（引用 `GEN-xxx`、视觉原因、配方与反例，不复制大媒体文件）
- [x] T6.3 运行 `.venv/bin/python tools/sync_registry.py`，确认 `system/registry/index.json` 正确收录首批 `recipes[]` 与样式索引
- 验证：配方边界渲染与 `hf_check` 通过（10/10 边界用例 0 errors）；`sync_registry.py` 0 issues；全量 `.venv/bin/pytest -q` 全绿

## T7 用户验收与 L5 正式发布（R8）
- [x] T7.1 交付用户：3 条迁移成片、`faithful` vs `evolve` 盲序与并排对照视频、独立复核报告、首批配方与范例清单、真实耗时与局限说明
- [x] T7.2 记录用户对 3 条迁移片及盲序对照的反馈并归因，必要时按反馈修订（用户审看后退回旧版质感与动效，归因 `AP-013`/`AP-014`，暂缓 `STYLE-001@1.0.0` 发布并认可先以 `PROJECT-M3-DIRECTOR (v002)` 暗房标杆方向重铸）
- [x] T7.3 用户批准后发布不可变 L5 风格 `styles/STYLE-001/versions/1.0.0/`……（按 T7.2 用户退回决定**暂缓创建 `versions/1.0.0/` 与批准 `golden-examples`**，四迁移/演进工程记入 `revising` 基线；已完成 `PROJECT-M3-DIRECTOR v002` `check_output` 终检与同脚本并排对照，晋升 `LC-S1-10` → `BP-031`，编写 `system/decisions/ADR-003-s2-migration.md` 并更新 `README.md` 与 `.claude/PROJECT.md`）
- [x] T7.4 请用户确认是否进入 S3（用户确认：先完成 S2-T7 收口与风格工艺对齐，再单独确认启动 S3）
