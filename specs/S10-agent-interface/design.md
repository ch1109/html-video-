# S10 Agent 标准接口层 — 设计（design.md）

> 状态：**已确认（2026-12-08，Q1–Q5 均按 Claude 建议）** ｜ 需求：`requirements.md` ｜ 任务：`tasks.md`
> 实施结果与偏差（注册表文件名、长任务复用 start_job/start_command、内置 Agent 白名单、job.get waitSec）见 `system/decisions/ADR-012-s10-agent-interface.md` §5。

## 1. 总体结构

```text
        外部 Agent（Codex / Claude Code）        工作台内置 Agent（claude -p）      人（浏览器）
                 │ stdio                              │ --mcp-config（仅本项目）          │ HTTP
                 ▼                                    ▼                                   ▼
          tools/mcp_server.py  ◄──────── 同一份 ────────►  tools/ops.py（CLI）      tools/workbench.py（REST，原样不动）
                 │                                                                        │
                 └──────────────►  tools/ops/registry.py（操作注册表 = 唯一事实来源） ◄─ 对照测试 ─┘
                                           │ handler 直接调用现有函数
                                           ▼
             workbench_api.* / studio.* / qc_explain / export_srt / workbench_frames / ref_* / media_ingest …
                                           │ 长任务
                                           ▼
                    tools/workbench_jobs.JobStore（.workbench/jobs/，跨进程共享 + 文件锁）
```

设计原则：

- **注册表只登记和转发，不包含业务逻辑。** handler 是对现有函数的薄封装，每个控制在 10 行以内。
- **REST 层不改动。** 注册表通过 `rest` 字段与路由一一对照，由测试校验，不接管路由。这样可以把回归风险压到最低。
- **错误统一。** 现有的 `WorkbenchError`、`FirstCutError`、`LedgerError`、`ToolError` 统一映射为 `{ok:false, code, error, details}`。MCP 返回 `isError: true` 并带上这个结构，`ops.py` 输出同样的结构并返回非 0 退出码。

## 2. 注册表（`tools/ops/registry.py`）

```python
@dataclass(frozen=True)
class Op:
    id: str                 # "project.render"，点分命名：域.动作
    summary: str            # 中文一句话，进入 MCP tool description
    params: dict            # JSON Schema（draft 2020-12），additionalProperties: false
    level: Literal["read", "project", "library-add", "external", "human"]
    handler: Callable[[Ctx, dict], dict] | None   # human 级可为 None
    long: bool = False      # True → 走 JobStore，立即返回 {jobId}
    rest: tuple[str, str] | None = None           # ("POST", r"/api/projects/([^/]+)/deliver")
    cli: str | None = None  # 旧 CLI 对照，如 "studio.py render"；仅文档用途
    human_reason: str | None = None               # level=human 时必填
```

- `Ctx` 包含三项：`root`；`caller`，取值为 `mcp`、`cli`、`workbench-agent`；`scope_project`，工作台内置 Agent 只能访问的那个项目，其他调用方为 None。
- 参数用仓库已有的 `jsonschema` 校验。校验失败返回 `INVALID_PARAM`，并说明是哪个字段出错。
- `project` 级操作统一取 `projectId` 参数，先经 `validate_ident` 校验，再用 `safe_resolve` 解析路径。如果 `scope_project` 已设置但与 `projectId` 不一致，返回 `SCOPE_DENIED`。
- `external` 级操作先读取项目 `project.json` 的 `permissions` 和 `budget`，复用 `asset_acquire` 现有的守卫。未授权时返回 `PERMISSION_DENIED`。
- 长任务**复用 `JobManager._build_cli` 的命令构造**，不再另写一份参数白名单。具体做法是把 `_build_cli` 抽成模块级函数 `build_job_cli(root, action, pid, params)`，`JobManager` 原地调用它，行为不变。

### 生成 `system/registry/ops.json`

`ops.py export` 负责生成，内容为 `{id, summary, level, long, params}` 的列表。`sync_registry.py` 增加一项检查：清单落后于注册表时报 `OPS_MANIFEST_STALE`。

## 3. 首批操作清单

以下清单按工作台路由逐条映射。「新增」表示目前只有 CLI 或者需要补的操作。

| 域 | 操作 id | 级别 | 长任务 | 对照 |
|---|---|---|---|---|
| 总览 | `studio.overview` / `studio.engines` / `studio.benchmark` / `studio.ledger` / `studio.inbox` | read | | GET overview/engines/benchmark/ledger/inbox |
| 维护 | `studio.doctor` / `studio.sync_registry` / `studio.min_regression` | read | ✓ | jobs |
| 项目 | `project.list` / `project.get` / `project.pipeline` / `project.status` | read | | GET projects、`/pipeline`、`studio.py status` |
| 项目 | `project.create` | project | | POST projects（另覆盖 `studio.py init` 的参数） |
| 项目 | `project.clone` / `project.update_meta` / `project.set_cover` | project | | clone / meta / cover |
| 输入 | `project.save_script` / `project.save_storyboard` / `project.draft_storyboard` | project | | script / storyboard / draft-storyboard |
| 输入 | `project.import_audio`（参数为本机路径，对应浏览器上传；源文件必须在仓库 `inbox/` 或项目内） | project | | POST audio |
| 生产 | `project.plan` / `assemble` / `preview` / `check` / `render` / `revise` / `libs` | project | ✓ | jobs |
| 生产 | `project.tts_preview` / `align_audio` / `audio_mix` / `first_cut` / `compare_variants` / `draft_scene_preview` / `export_static_review` | project | ✓ | jobs |
| 观察（新增） | `project.frames`（抽帧，`workbench_frames.py`）/ `project.qc_explain` / `project.export_srt` | read / project | | CLI |
| 交付 | `project.deliver` | project | ✓ | deliver（交付草案需 `allowDraft`；正式交付仍要求项目已被人批准） |
| 批注 | `feedback.list` / `feedback.add`（记为 `author: agent`）/ `feedback.mark`（只能转为 in_progress 或 fixed，走 `transition(by="agent")`） | read / project | | GET/POST feedback、PATCH（Agent 可做的部分） |
| 修订记录 | `revision.list` / `revision.get` | read | | GET revisions |
| 工具箱 | `toolbox.list` / `toolbox.run` | read / project | ✓ | GET toolbox、jobs `toolbox_run` |
| 资产 | `style.list` / `recipe.list` / `media.search` / `reference.list` / `promote.compat` / `promote.mix` / `promote.triage` | read | | 对应 GET/POST |
| 资产 | `style.create_candidate` / `media.ingest`（对应浏览器上传）/ `reference.import` / `reference.analyze`（新增） | library-add | ✓（analyze） | styles/candidate、media/upload、`ref_import.py`、`ref_analyze.py` |
| 外部 | `acquire.providers`（read）/ `acquire.search` | external | | acquire/* |
| 任务 | `job.list` / `job.get` / `job.cancel`（只能取消本调用方发起的任务） | read / project | | jobs |
| **仅人工** | `project.approve`、`style.promote`、`feedback.review`（转为 verified/reopened/ignored/open）、`studio.open_engine`（打开图形界面 Studio）、`agent.revise`、`agent.first_cut` | human | | approve / styles/promote / PATCH feedback / jobs open_* / revisions POST / agent-first-cut |

**豁免路由**（不对应任何操作，测试中显式列出）：

- `GET /`、`/assets/*`：工作台前端静态资源；
- `/files/*`：静态文件服务。Agent 直接读文件系统，或通过 `project.frames` 获取画面。

## 4. 通用 CLI（`tools/ops.py`）

```text
ops.py list [--level read,project] [--json]
ops.py describe project.render            # Schema + 级别 + 说明 + 示例
ops.py call project.render --json '{"projectId":"PROJECT-X","changes":"…"}' [--wait]
ops.py export                             # 写 system/registry/ops.json
```

- 输出遵守 `_contract.py` 的统一结构，`tool` 字段填 `ops:<id>`。
- 长任务默认立即返回 `jobId`。加 `--wait` 时阻塞到任务结束，并输出最终状态和日志尾部，方便在 Codex 里直接使用。
- `human` 级操作返回 `HUMAN_ONLY`，退出码为 2，提示「请在工作台由用户操作」。

## 5. MCP 服务（`tools/mcp_server.py`）

- 依赖官方 Python SDK `mcp`，按 Q1 锁定精确版本，写入 `pyproject.toml` 的 `[project.optional-dependencies] mcp`。只使用底层 `Server` 的 `list_tools` 和 `call_tool` 两个处理器：工具从注册表动态生成，`inputSchema` 直接取 `Op.params`。不使用依赖类型注解的装饰器 API，以减少 SDK 主干变动带来的影响。
- 工具名把 `.` 换成 `_`（例如 `project_render`），兼容只允许 `[a-zA-Z0-9_-]` 的客户端。description 取 `summary`，并在开头标注级别。
- `call_tool` 的返回：`structuredContent` 放结果字典，`content` 放一段中文文本摘要。长任务返回 `{jobId, status:"running", next:"job_get"}`。
- 启动参数：`--root`（默认取仓库根）、`--scope-project <PID>`（供工作台内置 Agent 使用）、`--levels read,project`（缩小可用范围）。
- 运行环境：进程启动时调用 `_privacy.apply()`，不打开任何 socket。外连实测见验收 A8。
- 审计：每次调用追加一行到 `.workbench/ops-log.jsonl`，字段为 `{ts, caller, op, projectId, paramsDigest, ok, code, ms}`。只记录参数的 sha256 摘要和键名，不记录脚本全文。

### `.mcp.json`（仓库根）

```json
{ "mcpServers": { "avs": { "command": ".venv/bin/python", "args": ["tools/mcp_server.py"] } } }
```

Codex 的配置片段只写进 `system/toolbox/` 下的说明，不改用户的配置文件（Q4）。

## 6. 任务库跨进程共享（关键改动）

现状有两个问题，必须先修：

1. `JobStore._load` 会把**所有** `running` 状态的任务标为 `interrupted`。如果 MCP 服务在工作台运行时启动，工作台正在跑的任务会被误标。
2. 同项目写任务互斥（`JobManager.find_running`）和 `workbench_feedback.project_lock` 都只在进程内有效。

修复方式：

- 任务记录增加两个字段：`ownerPid`（发起任务的服务进程 pid）和 `ownerStart`（进程启动时间，防止 pid 被复用）。`_load` 只把**属主进程已经不存在**的 running 任务标为 `interrupted`；属主进程还活着的任务原样保留，并由属主进程负责更新状态。
- 新增 `.workbench/locks/<PID>.lock`，用 `fcntl.flock` 实现。写任务启动前先取得非阻塞排他锁，拿不到时返回 `PROJECT_BUSY`（REST 对应 409，与现有语义一致）；任务结束或被取消时释放锁。锁文件里写入 jobId，方便定位是哪个任务占用。
- `project_lock` 在保留现有线程 RLock 的基础上，外面再套一层同一项目的 `flock`。批注读写因此能跨进程互斥。
- 工作台显示其他进程发起的任务，依赖读取元数据文件。`JobStore.list` 增加两项：按 mtime 重新加载外部写入的任务记录，以及只读跟随日志尾部。

以上改动由特征测试保护：先写测试固定现有单进程行为，再加跨进程测试。

## 7. 工作台内置 Agent 挂载（R6，Q3）

- `workbench_agent.build_command` 增加 `--mcp-config <临时 json>`，指向 `mcp_server.py --scope-project <PID> --levels read,project`。同时保留 `--strict-mcp-config`，确保只加载这一个服务。
- `allowed_tools` 增加 `mcp__avs__*` 的显式名单（从注册表生成，只含 read 和 project 级）。现有的 Bash、Edit、Write 白名单不变。
- 提示词增加一段：「需要抠像、超分、Blender、Manim、质检结论、SRT 时调用 `mcp__avs__…`」。

## 8. 测试计划

| 测试 | 内容 |
|---|---|
| `test_ops_registry.py` | id 唯一；Schema 本身合法；每个 human 级操作都有 `human_reason`；每个非 human 级操作都有 handler；`ops.json` 与注册表一致 |
| `test_ops_parity.py` | 用正则从 `workbench.py` 的 `_route` 提取 (method, pattern)，必须与注册表的 `rest` 字段加上豁免列表完全相等；同时校验 `ALLOWED_JOB_ACTIONS` 中每个动作都有对应操作 |
| `test_ops_cli.py` | list、describe、call（读操作、项目写操作、长任务加 `--wait` 走假任务）；HUMAN_ONLY、SCOPE_DENIED、INVALID_PARAM、PERMISSION_DENIED 四类拒绝 |
| `test_mcp_server.py` | SDK 内存客户端：工具列表不含 human 级操作；`--levels` 和 `--scope-project` 生效；端到端流程为建项目 → 保存脚本 → first_cut 截止到 check → job_get → qc_explain，使用临时项目 `projects/ZZ-PYTEST-OPS-*` 并在结束后清理 |
| `test_workbench_jobs.py`（扩充） | 属主进程存活时不误标中断；`flock` 跨进程互斥（用 multiprocessing 起第二个进程）；锁随任务结束释放 |
| 回归 | 全量 pytest、`min_regression.py`、`validate_recipes.py`、`e2e_workbench.mjs`，**不改任何断言** |

## 9. 风险

| 风险 | 应对 |
|---|---|
| MCP SDK API 变动 | 锁定精确版本；只用底层接口；T0 先实测 list 和 call 能跑通再写其余代码 |
| 正则提取路由不稳定 | 测试先断言提取数量不少于当前路由数（约 45 条），防止正则静默漏匹配；路由写法一旦改动，测试会失败并提示更新 |
| 跨进程锁遗留（进程崩溃） | `flock` 随进程退出自动释放；锁文件里的 jobId 只用于展示，不参与判定 |
| 长任务在 MCP 客户端超时 | 一律异步返回 jobId，不阻塞 `call_tool` |
| Agent 借 `library-add` 污染共享库 | 只允许新增，不允许覆盖：目标已存在时返回 `ALREADY_EXISTS`；所有调用写审计；新增条目一律为 candidate 或 unverified 状态 |
