# S4 本地创作工作台基建 — 任务清单（tasks.md）

> 状态：**已完成并验收（2026-12-06）**

- [x] T0.1 调研现有 `studio.py`、`media_ingest.py`、`_recipe.py`、`sync_registry.py`、`styles/`、`scenes/` 与两类项目目录结构，确定极简浅色编辑室（Studio Paper & Obsidian Stage）全功能架构，编制 `specs/S4-workbench/design.md`
- [x] T1.1 实现 `tools/workbench_api.py`（路径安全边界 `safe_resolve`、双引擎项目扫描与详情、新建项目与脚本保存、分镜与配方 `paramsSchema` 校验、批注 CRUD 与 Agent 修订指令拼装、资产库与 `media_ingest` 上传入库、受控 `JobManager` 与离线静态审核页生成）
- [x] T1.2 实现 `tools/workbench.py`（`ThreadingHTTPServer`、HTTP `Range 206` 视频流、标准库 `BytesParser` `multipart/form-data` 解析、REST API 与 CLI 入口）
- [x] T2.1 实现 `workbench/index.html`、`workbench/styles.css`、`workbench/app.js` 与 `workbench/js/api.js`（浅色编辑室壳层、本地字体与精密排版、顶部栏、可折叠底部任务控制台）
- [x] T2.2 实现 `workbench/js/projects.js`（项目总览、筛选、新建项目向导与粘贴脚本）
- [x] T2.3 实现 `workbench/js/review.js`（MP4/HTML 单屏播放器、逐帧步进、A/B 并排同步对照、联系表暗箱、时间码批注与质检门禁明细）
- [x] T2.4 实现 `workbench/js/storyboard.js`（脚本编辑、Scene/Shot 列表、基于配方 `paramsSchema` 动态参数表单、私有素材选择器、JSON 源码切换、保存即触发校验）
- [x] T2.5 实现 `workbench/js/assets.js` 与 `workbench/js/jobs.js`（风格色板只读展示、配方画廊、私有素材拖拽上传入库与检索试播、参考范例、任务日志控制台）
- [x] T3.1 编写 `tests/test_workbench.py` 并跑通全部 `tmp_path` 隔离单测与端到端 HTTP 测试（`5 passed in 0.79s`）
- [x] T3.2 真实启动工作台并用 headless Chrome 截取 6 个核心场景图（`consoleErrors: []`, `failedRequests: []`），逐张看图审片并完成视觉细节精修（修复并排视口留黑、证据计数、风格动效芯片与实景标本条、字体与音效暖纸/波形槽、防徽章折行）
- [x] T4.1 运行 `.venv/bin/pytest -q` 全仓回归（`[100%]` 退出码 `0`），更新任务状态与审查记录，精准提交工作台改动
