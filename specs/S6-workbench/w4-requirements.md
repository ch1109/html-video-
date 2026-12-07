# S6-W4 日常管理与跨项目可观测性账本 — 需求文档（w4-requirements.md）

> 状态：**定稿（后端账本先行）** ｜ 前置：`specs/S6-workbench/w3-requirements.md`（W3 已收口，见 `ADR-008`）｜ 规范来源：`PRD.md §17`、`specs/S6-workbench/requirements.md`（R6 延展）

## 1. 背景与目标

随着 S6-W1（修订闭环）与 S6-W3（审片与正式交付）落地，工作室工程数量与迭代轮次持续增长，用户在日常项目管理与全局可观测性上面临三项高频诉求：

1. **成熟项目一键克隆复用（W4-A1）**：已批准（`approved`）或已有分镜/风格资产的工程在二次衍生时，需要从源项目快速派生出干净的新工程副本。克隆必须仅保留创意输入与设计资产，彻底剥离历史成片导出、审片批注、交付归档、运行日志与审批锁定状态，且源项目保持零改动。
2. **项目日常元数据管理（W4-A2）**：支持在工作台中对项目进行标题修订、归档/取消归档、标签分类与备注维护；同时严格限制可写字段白名单，绝对禁止通过元数据接口篡改项目状态机（`status`）、导出记录（`exports`）、审批签收（`approval`）或引擎/权限配置。
3. **跨项目可观测性总账（W4-A3）**：在工作室层面统一汇总各项目的交付产出、待办与已修复审片批注、Agent 修订实际花费与耗时、以及工作台后台任务成功率；对于命令行未上报费用的修订，诚实计入 `unknownCostRevisions` 而绝不虚构金额。
4. **安全隔离与模块独立原则（W4-A4）**：
   - `tools/workbench_ledger.py` 作为独立领域模块，不直接导入 `workbench_api.py`（防止循环依赖），可被工作台 API、CLI 或测试单独调用。
   - 严格校验项目 ID 与路径边界，克隆时强制过滤隐藏文件（`.` 开头）与符号链接，防止路径穿越或敏感文件泄露。

## 2. 验收标准

| 编号 | 验收项 | 判定方式 |
|---|---|---|
| W4-A1 | 对含 `approved`、导出、审片、交付物与隐含/符号链接文件的项目执行 `clone_project`，生成干净新副本且源项目零改动；重名返回 409、非法 ID 返回 400 | `tests/test_workbench_ledger.py` |
| W4-A2 | `update_project_meta` 正常更新 `title`/`archived`/`tags`/`notes` 并原子写回；尝试修改 `status`/`exports`/`approval` 等禁止字段返回 400 `FIELD_FORBIDDEN` | `tests/test_workbench_ledger.py` |
| W4-A3 | `collect_studio_ledger` 准确聚合多项目花费、`unknownCostRevisions`、耗时、交付数、批注计数、`recentRevisions`（按 `startedAt` 倒序最多 20 条）与任务成功率；空库返回零值边界结构 | `tests/test_workbench_ledger.py` |
| W4-A4 | 所有新增模块通过 `.venv/bin/pytest tests/test_workbench_ledger.py -q` 全绿，且不修改仓内既有 `projects/` 与 L5 正式风格 | 测试结果与工作区检查 |
