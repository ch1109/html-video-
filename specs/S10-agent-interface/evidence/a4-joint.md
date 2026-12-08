# S10-A4 实测：工作台与 MCP 服务同时运行（2026-12-08，Claude 执行）

方法：同一进程内启动工作台 HTTP 服务（`WorkbenchServer`，127.0.0.1 随机端口），另以真实 stdio 子进程启动 `tools/mcp_server.py`，
对克隆自 PROJECT-S4-REUSE-1 的临时项目交替发起任务。脚本保留在会话临时目录；临时项目结束后删除。

| 检查 | 结果 |
|---|---|
| Agent（MCP）发起的 check 出现在工作台 `GET /api/jobs`，`requestedBy: mcp`，状态 running | ✓ |
| 工作台对同项目再发 render → `409 PROJECT_JOB_RUNNING` | ✓ |
| 工作台发起 render 期间，MCP 对同项目发 revise → `PROJECT_JOB_RUNNING` | ✓ |
| MCP 能用 `job_get` 看到工作台发起的任务（running） | ✓ |
| Agent 取消用户发起的任务 → `NOT_YOUR_JOB` | ✓ |
| MCP 服务退出后，工作台的 render 继续运行并 done | ✓ |
| MCP 的 check 运行中启动工作台（加载任务库）→ 仍为 running；工作台退出后 MCP 任务正常 done | ✓ |

过程记录：第一次跑「工作台重启」检查时，MCP 任务结果为 failed。查日志确认是脚本漏了 plan/assemble，check 被门禁 `TOKEN_CSS_MISSING`
按预期拦下（exitCode 1，约 1 ms），不是被误杀；补齐前置步骤后，check 在工作台启动时确实处于 running，结论成立。
