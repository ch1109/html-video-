# S6-W3 审片与交付决策工作台 — 任务清单（w3-tasks.md）

> 状态：**已完成并通过全量验收（2026-12-07，见 `ADR-008`）** ｜ 需求：`w3-requirements.md` ｜ 设计：`w3-design.md`

- [x] W3.1 编写 W3 规格文档（`w3-requirements.md`、`w3-design.md`、`w3-tasks.md`）
- [x] W3.2 实现独立交付引擎 `tools/deliver.py`（5 类交付物归档、ZIP、商业授权阻断、草案标示）并在 `tools/studio.py` 注册 `deliver` 子命令（AT-10）
- [x] W3.3 扩展 `tools/workbench_api.py` 与 `tools/workbench.py`：`deliverables[]` 查询、`POST /api/projects/<id>/deliver`、`POST /api/styles/promote`
- [x] W3.4 扩展前端工作台：`workbench/js/api.js` 接口、`workbench/js/review.js`「交付与分诊」4th Tab（交付生成/历史下载/6 类归因分布）、`workbench/js/assets.js` 候选风格「晋升为 L5 正式版」审批弹窗
- [x] W3.5 补充单测与浏览器 E2E：`tests/test_deliver.py`、`tests/test_workbench.py` 晋升用例、扩展 `tests/e2e_workbench.mjs` 覆盖 W3 全闭环
- [x] W3.6 编写 `system/decisions/ADR-008-s6-w3-delivery-and-hardening.md`、更新 `README.md` 与总任务单，全量验证（`pytest`、`min_regression.py`、`validate_recipes.py`、`sync_registry.py`、`e2e_workbench.mjs`）后提交
