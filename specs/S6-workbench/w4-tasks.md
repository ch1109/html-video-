# S6-W4 日常管理与跨项目可观测性账本 — 任务清单（w4-tasks.md）

> 状态：**已完成并通过全量验收（2026-12-07，见 `ADR-009`）** ｜ 需求：`w4-requirements.md` ｜ 设计：`w4-design.md`

- [x] W4.1 编写 W4 规格文档（`w4-requirements.md`、`w4-design.md`、`w4-tasks.md`）
- [x] W4.2 实现独立后端账本与日常管理模块 `tools/workbench_ledger.py`（`LedgerError`、`clone_project`、`update_project_meta`、`collect_studio_ledger`）
- [x] W4.3 编写沙箱单测 `tests/test_workbench_ledger.py` 并通过验证（克隆清理/防重名/防越界/符号链接过滤、元数据白名单/禁止字段拦截、总账聚合与空库边界）
- [x] W4.4 接入 `tools/workbench_api.py` 与 `tools/workbench.py` HTTP 路由（`POST /api/projects/<id>/clone`、`PATCH /api/projects/<id>/meta`、`GET /api/ledger`，均经过本地 CSRF 与只读/写白名单校验）
- [x] W4.5 扩展前端工作台（总览页归档筛选、标签与克隆弹窗、跨项目可观测性账本视图 `#proj-ledger-host`）
- [x] W4.6 补充 API 集成测试与浏览器 E2E 测试（`tests/test_workbench.py`、`tests/e2e_workbench.mjs` 第 7 步）并全量回归验证
