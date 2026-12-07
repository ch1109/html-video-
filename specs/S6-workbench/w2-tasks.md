# S6-W2 从脚本到首版 — 任务清单（w2-tasks.md）

> 状态：**已完成并通过全量验收（2026-12-07，见 `ADR-009`）** ｜ 需求：`w2-requirements.md` ｜ 设计：`w2-design.md`

- [x] W2.1 编写 W2 规格文档三件套（`w2-requirements.md`、`w2-design.md`、`w2-tasks.md`）
- [x] W2.2 实现 AT-10 独立首版引擎 `tools/first_cut.py`（`FirstCutError`、`get_project_pipeline_status`、`draft_storyboard_from_script`、`run_first_cut`）
- [x] W2.3 扩展 `tools/studio.py` 注册 `draft-storyboard` 与 `first-cut` 子命令及对应函数（同步修复 `preview_project` 对 `hyperframes snapshot --out <dir>` 的目录输出解析）
- [x] W2.4 编写隔离沙箱单测 `tests/test_first_cut.py`（覆盖 7 步状态、音轨优先级、音频/字数分镜切分、配方兼容性与参数边界、门禁阻断、AT-10 CLI 独立执行）
- [x] W2.5 扩展工作台后端 API 与前端向导面板（`GET /pipeline`、`POST /draft-storyboard`、`POST /agent-first-cut`、`jobs` `first_cut` 透传、分镜页 `#sb-pipeline-strip` 7 步向导与 `#fc-mode-seg` 首版向导弹窗）
- [x] W2.6 浏览器 E2E 端到端验收与 ADR 归档（`tests/e2e_workbench.mjs` 第 6 步实测通过 + `ADR-009-s6-w2-w4-first-cut-and-ops.md`）
