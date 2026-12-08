# S10 Agent 标准接口层 — 任务（tasks.md）

> 状态：**已确认（2026-12-08，Q1–Q5 均按 Claude 建议）** ｜ 需求：`requirements.md` ｜ 设计：`design.md`
> 每完成一个任务立即原子提交。动手前先看 `git log`，因为仓库可能有并发会话。

## T0 预研与特征测试（不改行为）
- [x] T0.1 在临时 venv 安装 Q1 选定的 `mcp` 版本，用底层 `Server` 实测动态 `list_tools`/`call_tool` 和内存客户端，记录版本与 API 写法
- [x] T0.2 为 `JobStore._load`、`JobManager` 同项目互斥、`project_lock` 补特征测试，固定现有单进程行为

## T1 注册表与清单
- [x] T1.1 `tools/ops/registry.py`：`Op`、`Ctx`、参数校验、统一错误映射
- [x] T1.2 把 `JobManager._build_cli` 抽成模块级 `build_job_cli`，行为零变化，现有测试全绿
- [x] T1.3 按 design §3 登记全部操作；补齐 handler，复用现有函数；新增 `project.frames`、`qc_explain`、`export_srt`、`reference.import/analyze`、`project.import_audio`
- [x] T1.4 `ops.py export` → `system/registry/ops.json`；`sync_registry.py` 加 `OPS_MANIFEST_STALE` 检查
- [x] T1.5 `test_ops_registry.py`、`test_ops_parity.py`；故意删一条映射，确认测试失败（S10-A1）

## T2 通用 CLI
- [x] T2.1 `tools/ops.py`：list、describe、call（含 `--wait`）、export
- [x] T2.2 `test_ops_cli.py`：对样例项目跑 `ops.py call` 和 `studio.py`，对照结果；覆盖四类拒绝（S10-A2、A5）

## T3 任务库跨进程共享
- [x] T3.1 任务记录增加 `ownerPid`/`ownerStart`；`_load` 只标记属主进程已不存在的任务
- [x] T3.2 `.workbench/locks/<PID>.lock` 文件锁实现写任务互斥；`project_lock` 外层加文件锁
- [x] T3.3 `JobStore.list` 读取其他进程写入的任务；跨进程测试（S10-A4 的单测部分）

## T4 MCP 服务
- [x] T4.1 `tools/mcp_server.py`：动态工具、`--scope-project`、`--levels`、审计日志、隐私初始化
- [x] T4.2 `pyproject.toml` 加可选依赖 `mcp` 并锁定版本；`scripts/install/` 补安装脚本；`studio.py doctor` 增加 MCP 就绪检查
- [x] T4.3 `test_mcp_server.py`（S10-A3）
- [x] T4.4 仓库根目录 `.mcp.json`；Codex 配置片段写入说明（Q4）
- [x] T4.5 外连实测：服务运行和一次完整调用期间抓外连记录，确认零外连（S10-A8）

## T5 工作台内置 Agent 挂载（Q3）—— 2026-12-08 已随内置 Agent 一并删除（ADR-013）
- [x] T5.1 `workbench_agent.build_command` 增加 `--mcp-config`，`allowed_tools` 增加 `mcp__avs__*` 名单；提示词增加一段说明
- [x] T5.2 用假 claude 测试命令行拼装；真实子进程跑一次 `toolbox.run`（抠像或超分）验证能用

## T6 实战冒烟与收口
- [x] T6.1 工作台与 MCP 同时运行做联合验证（S10-A4 实测部分）
- [x] T6.2 新开 Claude Code 非交互会话，只挂 MCP、不给 Bash，从现有样例脚本做到 checked 并读出质检结论，记录卡点（S10-A7，注明非用户本人）。证据写入 `specs/S10-agent-interface/evidence/`
- [x] T6.3 全量回归不改断言（S10-A6）
- [x] T6.4 `AGENTS.md` 增加简短一节；写 ADR-012；更新 README 和 `.claude/PROJECT.md`
