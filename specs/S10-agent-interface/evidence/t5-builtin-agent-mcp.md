# S10-T5 实测：工作台内置 Agent 经 MCP 调用工具箱（2026-12-08，Claude 执行）

- 命令：`workbench_agent.build_command(...)` 原样拼装（`--permission-mode dontAsk`、`--strict-mcp-config`、`--setting-sources project`、
  `--mcp-config` 指向 `tools/mcp_server.py --scope-project ZZ-S10-T5 --levels read,project --caller workbench-agent`），
  模型跟随用户默认（opus），预算上限 1 美元。
- 临时项目 `projects/ZZ-S10-T5`（html-director），输入为 ffmpeg 生成的 640×360 纯色卡片 `assets/media/card.png`。
- 提示：只做一件事——调用 `mcp__avs__toolbox_run`（tool=matte，model=general），再用 `mcp__avs__job_get` 轮询到结束并报告。

## 结果

| 项 | 值 |
|---|---|
| MCP 连接 | `avs` connected（source: dynamic） |
| 调用序列 | ToolSearch → `toolbox_run`（立即返回 jobId、status running）→ `job_get` ×2（running → done） |
| 任务 | JOB-172223-97fe67，done，exitCode 0，耗时约 2 s |
| 产物 | `assets/generated/matte/t5card/t5card.png`（640×360，rgba） |
| Agent 报告 | 如实转述了工具警告「源图授权未核实，抠出来的图也不能用在商用成片里」 |
| 权限拒绝 | 0 |
| 花费 | 0.148 美元（claude -p 自报） |

## 说明

- MCP 服务侧列出的工具多于 Agent 被放行的工具（服务开放本项目全部 read/project 级）；Agent 实际能调用的由
  `--allowedTools` 中的 `MCP_AGENT_OPS` 白名单决定，`dontAsk` 模式下名单外一律拒绝。
- 临时项目实测后已删除。
