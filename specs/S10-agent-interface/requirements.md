# S10 Agent 标准接口层 — 需求（requirements.md）

> 状态：**已确认并实施（2026-12-08，Q1–Q5 均按 Claude 建议；结果见 ADR-012）** ｜ 设计：`design.md` ｜ 任务：`tasks.md`
> 规范来源：用户粘贴的 V1.0 定位「任何人能够在工作台中完成的创作操作，AI 都应该能够通过标准化接口自主完成」；`PRD.md` §2（决策权）、§11.2（工具契约）、AT-10；方向诊断计划（2026-12-08，用户已批准）

## 0. 背景与问题

现在有三套各自独立的入口：

| 入口 | 使用者 | 现状 |
|---|---|---|
| `tools/studio.py` 等 35 个 CLI | 外部 Agent（Codex / Claude Code） | 覆盖生产主链路；审片批注、封面、项目元数据、脚本/分镜保存、批准等**只有工作台有** |
| 工作台 REST（`tools/workbench.py`，约 45 条路由） | 人（浏览器） | 功能最全；Agent 要用只能自己拼 HTTP，且要过 CSRF 校验，不现实 |
| `AGENTS.md` 文本协议 | 外部 Agent | 只描述原则，不是可调用接口 |

由此带来三个问题：

1. **没有统一的操作清单。** 同一件事在三处各写一遍；新增功能时只加到工作台、忘了 CLI 的情况已经出现过。比如批注和封面只能在工作台里做。
2. **没有 MCP。** Codex 和 Claude Code 只能读 Markdown 再拼命令行，参数错误要在运行后才发现。
3. **工作台内置 Agent 的权限比人窄。** 它只能运行 `studio.py` 的 10 个子命令，调不了工具箱里的抠像、超分、Blender、Manim、EffectCraft，也不能抽帧以外的方式看成片质检结论。

## 1. 目标

用**一张操作注册表**作为唯一来源，同时驱动三个入口：通用 CLI、MCP 服务、工作台 REST 对照。再用自动测试保证两条规则：

- **人在工作台能做的事，Agent 都有对应接口可做**；
- 按 PRD §2，明确属于「人的决策权」的操作（例如批准成片）**显式标注为仅人工**，不靠遗漏来实现限制。

## 2. 功能需求

### R1 操作注册表（单一事实来源）

1. 每个操作登记以下字段：
   - `id`，例如 `project.render`；
   - 中文说明；
   - 参数 JSON Schema；
   - 权限级别（见 R4）；
   - 是否长任务；
   - 实现函数，必须复用现有函数，不重写业务逻辑；
   - 对应的工作台路由（可为空）；
   - 对应的旧 CLI 命令（可为空）。
2. 由注册表自动生成机器可读清单 `system/registry/ops.json`。`sync_registry.py` 负责校验清单与代码一致。
3. 首批覆盖**工作台全部业务路由**，以及生产所需、但目前只有 CLI 的能力：`init`、质检结论、抽帧、SRT、参考片导入与解析、素材入库等。完整清单见 design §3。

### R2 通用 CLI

`tools/ops.py` 提供三个子命令：

- `list`：列出全部操作；
- `describe <op>`：查看参数和权限；
- `call <op> --json '<参数>'`：执行操作。

要求：

1. 注册表里每个非「仅人工」操作都能通过 `ops.py call` 执行，输出遵守 `_contract.py` 的统一结构，保持 AT-10 成立。
2. 现有 CLI（`studio.py` 等）**行为不变**。`ops.py` 是新增的统一入口，不替代旧入口。

### R3 本地 MCP 服务

1. 新增 `tools/mcp_server.py`，采用 stdio 传输，**不监听任何网络端口**。注册表里允许 Agent 使用的每个操作都暴露为一个 MCP tool，参数 Schema 直接取自注册表。
2. 长任务（plan、render、first_cut、toolbox_run 等）调用后立即返回 `jobId`，再通过 `job.get` 查询进度、`job.cancel` 取消。这些任务**和工作台共用同一个任务库**（`.workbench/jobs/`），人在工作台的任务控制台能看到 Agent 发起的任务，反过来也一样。
3. 同一项目同一时刻只允许一个写任务，这条互斥规则**跨进程生效**：工作台和 MCP 服务同时运行时也成立。
4. 仓库根目录提供 `.mcp.json`，Claude Code 在本仓库打开时即可发现这个服务。Codex 的配置方式写进文档（是否代写用户的 Codex 配置见 Q4）。
5. 每次调用都写审计记录，包括来源（`mcp`、`cli`、`workbench`）、操作、参数摘要、结果和耗时。

### R4 权限分级（落实 PRD §2 决策权）

| 级别 | 含义 | Agent 是否可调用 |
|---|---|---|
| `read` | 只读 | 可以 |
| `project` | 只写 `projects/<id>/` | 可以 |
| `library-add` | 向共享库**新增**候选条目，例如新参考片、风格候选、素材入库；不修改已有条目 | 可以，写审计记录 |
| `external` | 联网或付费操作，例如 Pexels、生图 | 仅当项目 `permissions` 或 `budget` 允许时可以，沿用现有守卫 |
| `human` | 人的决策权，例如批准成片、晋升 L5、确认或退回批注、打开图形界面 Studio | **不暴露给 Agent**；在注册表登记并写明原因 |

现有安全约束全部保留，并在 MCP 和 `ops.py` 路径上同样生效：

- 隐私和外连限制：`_privacy.py`、`_hf.py` 白名单、`_local_tools.py` 断网沙箱；
- 路径约束：`safe_resolve` 防目录穿越；
- 参数白名单。

### R5 对等性测试

新增 `tests/test_ops_parity.py`，检查四件事：

1. 工作台里每一条业务路由都必须在注册表中有对应操作，或者被明确标为豁免（例如静态文件路由）。遗漏时测试失败，并列出缺失的路由。
2. 每个非 `human` 操作都能经 `ops.py` 和 MCP 列出并通过 Schema 校验。
3. `human` 操作在 MCP 工具列表里**不存在**。直接调用时返回 `HUMAN_ONLY`。
4. `ops.json` 和注册表保持一致。

### R6 工作台内置 Agent 能力补齐（范围见 Q3）

在保留现有 Bash 白名单的前提下，内置 Agent 子进程通过 `--mcp-config` 挂载同一个 MCP 服务，**只放行本项目的 `read`、`project` 级操作**。这样它就能使用工具箱工具、质检结论、抽帧和 SRT。

### R7 Agent 文档

`AGENTS.md` 增加一节简短说明：优先使用 MCP 或 `ops.py`，用 `ops.py list` 发现能力，权限级别的含义。不新增长文档。

## 3. 非目标

- 不重写工作台的路由层和前端。REST 保持原样，注册表只**对照**路由，不接管路由。
- 不做远程或多用户 MCP，不做 HTTP 传输，不做鉴权系统。
- 不把 `human` 级操作开放给 Agent，也不提供绕过方式。
- 不新增生产能力。只把已有能力统一暴露出来。

## 4. 验收

| 编号 | 内容 |
|---|---|
| S10-A1 | 注册表覆盖工作台全部业务路由。故意删掉一条映射时，`test_ops_parity.py` 失败并指出这条路由 |
| S10-A2 | `ops.py list` 和 `describe` 可用；对样例项目调用 `ops.py call` 跑通 `project.plan` → `project.render` → `qc.explain`，结果与直接运行 `studio.py` 一致 |
| S10-A3 | 用 MCP 内存客户端做测试：列出工具（不含任何 `human` 操作），并在临时项目上完成「建项目 → 保存脚本 → 首版到 check → 查任务 → 读质检」 |
| S10-A4 | 工作台和 MCP 服务同时运行：Agent 发起的渲染出现在工作台任务控制台；同一项目第二个写任务被拒绝（跨进程）；重启任一进程都**不会**误把另一进程的运行中任务标成 interrupted |
| S10-A5 | 调用批准、晋升、确认批注时返回 `HUMAN_ONLY`；`external` 操作在项目未授权时返回 `PERMISSION_DENIED`；路径穿越和非法参数被拒绝 |
| S10-A6 | 回归测试**不改任何断言**全部通过：`pytest`、`min_regression.py`、`validate_recipes.py`、`e2e_workbench.mjs` |
| S10-A7 | 实战冒烟：新开一个 Claude Code 非交互会话，**只挂 MCP、不给 Bash**，从一份现有样例脚本做到 checked 并读出质检结论，同时记录卡点。文档注明「Claude 执行，非用户本人」 |
| S10-A8 | MCP 服务运行期间抓取外连记录：除本机外**零外连**。stdio 模式下不监听任何端口 |

## 5. 用户决策（2026-12-08 用户答复「按建议」，下表建议即为决定）

实装锁定：`mcp==2.3.0`（T0.1 实测：底层 `Server(on_list_tools=…, on_call_tool=…)` 动态工具与内存 `Client` 可用；SDK 不校验入参，由注册表自行校验）。


| 编号 | 问题 | Claude 建议 |
|---|---|---|
| Q1 | MCP 怎么实现：使用官方 Python SDK `mcp`（新增依赖，锁定版本），还是手写 stdio JSON-RPC（零依赖） | **官方 SDK。** 协议细节多（能力协商、分页、取消），手写容易出错。SDK 主干 API 正在变动（`FastMCP` → `MCPServer`），所以只锁定实装时验证过的发布版，并且只用底层 `list_tools`/`call_tool` 接口，降低升级影响 |
| Q2 | `human` 级操作的名单 | 包括：批准成片、晋升 L5、批注的确认/退回（verified、reopened）、打开图形界面 Studio、从 Agent 再拉起工作台内置 Agent（防止嵌套）。批注「新增」和「标记已修」允许 Agent 做 |
| Q3 | 工作台内置 Agent 本期是否挂载 MCP（R6） | **挂载，只开本项目的 read/project 操作。** 现有 Bash 白名单保留不动，避免回归 |
| Q4 | 注册到哪里 | 在仓库根目录写 `.mcp.json`，供 Claude Code 使用（首次打开仓库时 Claude Code 会请你批准）。Codex 只在文档里给出配置片段，**不擅自改你的 `~/.codex/config.toml`**；你明确说「写」时才写 |
| Q5 | 实战验收 A7 由谁做 | 本期由 Claude 用新会话跑冒烟并如实标注，用你本人的真实需求做的验收放到 S9 |
