# ADR-012 · S10 Agent 标准接口层：操作注册表、通用 CLI、MCP 与对等性测试

> **2026-12-08（ADR-013）**：工作台内置 Agent 已删除，§2 中「内置 Agent ─--mcp-config」一路、§5 的 `MCP_AGENT_OPS` 白名单与证据 `t5-builtin-agent-mcp.md` 仅作历史记录；`agent.revise` / `agent.first_cut` 两个 human 操作随之删除，新增 `feedback.handoff`，现为 67 个操作。

- **日期**：2026-12-08
- **状态**：已实施（S10 T0–T6）。全量 pytest 483 passed、min_regression 10/10、validate_recipes 14/14、e2e_workbench 通过，**已有断言零改动**
- **前置**：方向诊断（2026-12-08，用户批准）；规格 `specs/S10-agent-interface/`；ADR-007（工作台 Agent）、ADR-011（工具箱）

## 1. 背景与用户决定

产品理念：「任何人能够在工作台中完成的创作操作，AI 都应该能够通过标准化接口自主完成。」S10 之前有三套入口各管一摊：35 个 CLI、约 46 条工作台 REST 路由、`AGENTS.md` 文本协议。没有统一的操作清单，也没有 MCP。工作台内置 Agent 能用的工具反而比人少，调不了工具箱。

用户在 2026-12-08 答复「按建议」，以下决定按 Claude 的建议执行：

| 编号 | 决定 |
|---|---|
| Q1 | 用官方 Python SDK `mcp`，精确锁定 **2.3.0**，只用底层 `Server(on_list_tools, on_call_tool)` |
| Q2 | human 级操作：批准成片、晋升 L5、确认/退回/忽略批注、删除批注、从 Agent 再拉起内置 Agent、打开图形界面 Studio |
| Q3 | 工作台内置 Agent 本期挂载 MCP，只开本项目的 read/project 级；原 Bash 白名单不动 |
| Q4 | 只在仓库写 `.mcp.json`；Codex 配置只写进文档（见 §6），**不改用户的 `~/.codex/config.toml`** |
| Q5 | 实战验收 A7 由 Claude 新会话执行，并注明非用户本人；真实需求验收放到 S9 |

## 2. 结构

```text
外部 Agent ─stdio─► tools/mcp_server.py ┐
内置 Agent ─--mcp-config（限本项目）────┤
Codex/脚本 ─────────► tools/ops.py ──────┼─► tools/ops_registry.py（68 个操作，唯一事实来源）─► 现有函数
人（浏览器）────────► tools/workbench.py（REST 原样）◄── tests/test_ops_parity.py 对照
                                              长任务 ─► JobStore（.workbench/jobs/，跨进程共享）
```

- **注册表 `tools/ops_registry.py`**：每个操作登记 id、中文说明、参数 JSON Schema、级别、是否长任务、实现、对照路由和任务动作。实现都是对现有函数的薄封装（`workbench_api` / `studio` / `qc_explain` / `workbench_frames` / `ref_import` 等）。
  - 级别分布：read 27、project 29、library-add 4、external 1、human 7。
  - 每次调用都写审计记录到 `.workbench/ops-log.jsonl`。只记参数键名和 sha256 摘要，不记录脚本全文。
- **`tools/ops.py`**：提供 `list` / `describe` / `call` / `export`。长任务在 CLI 下阻塞到结束。输出遵守 `_contract.py`；human 级操作返回 `HUMAN_ONLY`，退出码 2。
- **`tools/mcp_server.py`**：只走 stdio。启动时 `_privacy.apply_in_process()`。工具从注册表动态生成，human 级操作不列出。
  - `--levels` / `--scope-project` 用于收窄权限，限定项目时同时隐藏全局操作。
  - 长任务立即返回 jobId，`job_get` 可带 `waitSec` 等待结束。
  - 服务退出时，终止由它发起的任务。
- **清单 `system/registry/ops.json`**：由 `ops.py export` 生成。`sync_registry.py` 检查清单是否过期（`OPS_MANIFEST_STALE`）。
- **对等性测试**：从 `workbench.py` 的 `_dispatch` 提取 (method, 路径)，必须与注册表加豁免清单**完全相等**，任务白名单中的每个动作也都要有对应操作。另有反例测试：注入一条新路由，测试必须失败。

## 3. 关键改动：任务库跨进程共享（T3）

规格阶段发现两处隐患，必须先修，否则工作台与 MCP 服务不能同时运行：

1. `JobStore._load` 会把**所有** running 任务标为 interrupted。MCP 服务一启动，就会把工作台正在跑的渲染误标为中断。
2. 同项目写任务互斥和 `project_lock` 都只在进程内生效。

修法：

- 每个 JobStore 实例持有 `.workbench/owners/<token>.lock` 的排他 flock，作为存活凭证；spawn 时在任务上记录 owner。
  - 重新加载时，只把属主已不存活的 running 任务标为中断。没有 owner 的旧数据沿用原行为。
  - `list` / `get` / `find_running` 会合并其他进程写到磁盘的任务。
  - 取消其他进程的任务时，写入 `cancelRequested` 标记并向它的进程组发信号；属主收尾时读到标记，记为 cancelled。
- `project_lock` 在原有的线程 RLock 外再加一层 `.workbench/locks/project-<PID>.lock` 的 flock。同一线程重入时不会对同一文件二次加锁。
- 同项目写任务的「检查 + 登记」放在同一把锁里完成。
- 两条旧测试（重启恢复）原先用「同一进程里另开一个实例」来模拟崩溃，而这正是本次修掉的误判。修法是补一行 `store.close()` 来模拟原进程真正退出，**断言不变**。

## 4. 实测证据（`specs/S10-agent-interface/evidence/`）

| 文件 | 结论 |
|---|---|
| `t5-builtin-agent-mcp.md` | 真实 `claude -p` 内置 Agent：`toolbox_run` 抠像 → `job_get` → done。权限拒绝 0 次，0.15 美元 |
| `a4-joint.md` | 工作台与 MCP 同时运行的 7 项检查全部符合：任务互相可见、跨进程 409、不能取消用户发起的任务、任意一方重启都不误标另一方 |
| `a8-egress.md` | `mcp_server` 自身零网络套接字；渲染子进程只连 127.0.0.1；非本机连接 0 |
| `a7-smoke.md` | 只挂 MCP 的全新 Claude 会话两次从零做到 checked（0.41 / 1.16 美元）。整理出卡点清单 6 条，其中 1 条已修（`waitSec` + 隐去 pid） |

**由谁判断**：以上全部由 Claude 执行和判读，不是用户本人的验收。

## 5. 与设计稿的偏差

- 注册表文件名改为 `tools/ops_registry.py`，没用 `tools/ops/registry.py`，因为后者会与 `tools/ops.py` 同名冲突。
- 长任务没有抽 `build_job_cli`。原因是 REST 已有动作直接复用 `JobManager.start_job`（命令构造和参数白名单零复制），新动作（`libs`、`reference_analyze`）走新增的 `JobManager.start_command`。两者共用 `_launch_cmd`，互斥规则一致。
- 内置 Agent 没有放开全部 read/project 级操作。按 `MCP_AGENT_OPS` 白名单只放行补能力和看结果的 18 个操作；批注状态、交付、封面仍由工作台管理，避免和修订流程打架。
- 新增 `job.get waitSec` 并隐去 pid、owner：A7 冒烟首轮暴露的问题，不在原设计中。

## 6. Codex 配置（只给片段，不代写）

在 `~/.codex/config.toml` 加入以下内容，路径换成本机仓库的绝对路径：

```toml
[mcp_servers.avs]
command = "/绝对路径/AI_Video_Studio_V2.2/.venv/bin/python"
args = ["/绝对路径/AI_Video_Studio_V2.2/tools/mcp_server.py"]
```

不用 MCP 时，Codex 也可以直接执行 `.venv/bin/python tools/ops.py call <op> --json '{…}'`。

## 7. 局限与后续

- 外连抓取用 lsof 轮询，有采样间隔；Remotion 与第三方本机工具的外连以 ADR-010 / ADR-011 为准。
- A7 卡点 2–4 不属于接口问题，留给 S9 用真实需求排序：
  - 2：自动草拟分镜的参数与脚本无关；
  - 3：已批准配方的数值字对比度不足；
  - 4：先 assemble 后 plan 会触发状态回退。
- `/files/*` 静态路由没有对应操作。Codex 和 Claude Code 都能直接读文件；纯远程、没有文件系统的客户端需要时再加只读操作。

## 2026-12-10 后续决定（S13，用户授权 Claude 按推荐，见 `specs/S13-polish/decisions.md`）

- **不写** `~/.codex/config.toml`，只提供配置片段，不改用户全局配置。
