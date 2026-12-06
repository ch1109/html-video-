# S6 工作台生产力升级 · W1 修订闭环 — 设计（design.md）

> 状态：**已确认，实施中（2026-12-06，Q0–Q3 均按建议：保留 STYLE-003@1.0.0、跟随默认模型、默认预算 5 美元、沙箱副本 PROJECT-W1-SANDBOX）**｜需求见 `requirements.md`

## 1. 总体结构

```text
审片区（review.js）
  ├─ 批注列表：多选 → 「交给 Agent 修订」（模型 / 预算 / 自动渲染）
  ├─ 修订卡片：新版本 · 每条结果 · 花费 → 「逐条对照」
  └─ 并排对照 + 批注跳转条：已修好 / 退回重修 / 继续这次修订
        │ POST /api/projects/<id>/revisions
        ▼
workbench.py（路由） → workbench_api.JobManager（持久化 / 取消 / 并发锁）
        │ action = agent_revise
        ▼
tools/workbench_agent.py（新增，单一职责：Agent 修订）
  ├─ build_prompt()        批注 → 修订任务说明（含报告格式）
  ├─ build_command()       claude -p ... 权限白名单
  ├─ parse_stream_line()   stream-json → 人能读懂的步骤
  ├─ audit_outside_changes() 运行前后 git status 对比
  └─ finalize()            收集新版本 / 报告 / 花费 → 更新批注状态与 effort-ledger
tools/workbench_frames.py（新增）：只往项目 review/frames/ 写的抽帧工具，供 Agent 核查画面
```

CLI 生产链路（`tools/studio.py` 等）**不做任何改动**，AT-10 不受影响。

## 2. Agent 调用命令

```text
<claude_bin> -p <prompt>
  --output-format stream-json --verbose
  --permission-mode dontAsk
  --strict-mcp-config
  --setting-sources project
  --max-budget-usd <budget>
  [--model <model>]
  --session-id <uuid>          # 首次修订；「继续这次修订」改用 --resume <uuid>
  --allowedTools
     Read Glob Grep
     "Edit(./projects/<PID>/**)"  "Write(./projects/<PID>/**)"
     "Bash(.venv/bin/python tools/studio.py plan --project projects/<PID>:*)"
     "Bash(.venv/bin/python tools/studio.py assemble --project projects/<PID>:*)"
     "Bash(.venv/bin/python tools/studio.py check --project projects/<PID>:*)"
     "Bash(.venv/bin/python tools/studio.py render --project projects/<PID>:*)"
     "Bash(.venv/bin/python tools/studio.py revise --project projects/<PID>:*)"   # 2026-12-07 追加，见 §9
     "Bash(.venv/bin/python tools/workbench_frames.py --project projects/<PID>:*)"
     "Bash(ffprobe:*)"
  cwd = 仓库根目录；start_new_session=True（取消时整组终止）
```

- `claude_bin` 取值顺序：环境变量 `WORKBENCH_CLAUDE_BIN` → `~/.claude/local/claude` → `PATH` 中的 `claude`。**永远不传** `--dangerously-skip-permissions` 或 `bypassPermissions`。
- `studio.py` 放行 status/plan/assemble/check/render/revise，且必须带本项目路径；`promote-style`、`init` 与通用的 `project_state.py` 不放行。（`revise` 原列为不放行，2026-12-07 因 Agent 无法二次渲染而放行，见 §9。）
- 不放行裸 `ffmpeg`（它能写任意路径），抽帧统一走 `workbench_frames.py`，输出只落在 `projects/<PID>/review/frames/REV-NNN/`。
- `--setting-sources project`：只加载仓库内设置，不加载用户全局的 hooks 和插件，保证每次运行环境一致。仓库的 `CLAUDE.md` 和 `AGENTS.md` 照常生效。
- **T1.1 实测结论（2026-12-06，Claude Code 2.1.337，haiku 模型，两轮合计 0.009 美元）**：上述写法已锁定。
  - 放行：`Write projects/P1/a.txt`、`python3 tools/ok.py --project projects/P1 x`。
  - 拒绝：写 `projects/P2/`、写仓库根、写 `projects/P1/../P2/`；白名单外命令 `touch`；`&&` 串联；`$(...)` 命令替换；前缀撞车 `projects/P1X`；`projects/P1/../P2` 穿越。
  - `--setting-sources project` 下登录正常，`--strict-mcp-config` 下 MCP 服务器数为 0。
  - 子进程必须用 `stdin=DEVNULL`，否则命令行会先等 3 秒标准输入。
  - 被拒绝时 stream-json 会单独发出 `{"type":"system","subtype":"permission_denied"}` 事件，可以直接用来统计拒绝次数。
- **T4.2 真实运行更正（2026-12-06，opus）**：`&&` 串联并非一律被拒，而是**逐段**对照白名单。`studio.py check … && studio.py render …`（两段都在白名单内）被放行；`cd … && cat … && ls …`（含白名单外命令）被拒。T1.1 记录的「`&&` 串联被拒」属于后一种情况。边界没有因此放宽。

## 3. 修订任务说明（prompt）结构

1. 角色与边界：引用 `AGENTS.md`，并要求按 `system/workflows/revise-video.md` 做局部修订；只能改本项目；不能动已批准的风格和共享配方；不能把任何东西标为 approved 或 verified。
2. 本次要处理的批注：ID、时间码、帧号、Scene/Shot、类别、级别、原话、历史退回说明。
3. 完成标准：修改后用 `workbench_frames.py` 抽取每条批注时间点前后的帧并亲眼看图；自动渲染开启时用 `studio.py render --changes` 导出新版本。
4. 必须在最后写 `projects/<PID>/review/revisions/REV-NNN.json`，格式见 §4.2；没修好的批注要如实写 `not_fixed` 和原因。

## 4. 数据格式

### 4.1 `review/feedback.json`（向后兼容扩展）
```json
{"items": [{
  "id": "FB-001", "timeSec": 3.2, "frame": 96, "sceneId": "SC02", "shotId": null,
  "category": "动效", "attribution": "local-project", "severity": "must",
  "comment": "…", "exportVersion": "v004",
  "status": "fixed", "fixedIn": "v005", "revisionId": "REV-001",
  "history": [
    {"at": "2026-12-07T10:00:00", "by": "user",  "from": null,          "to": "open"},
    {"at": "2026-12-07T10:01:00", "by": "agent", "from": "open",        "to": "in_progress", "revisionId": "REV-001"},
    {"at": "2026-12-07T10:06:00", "by": "agent", "from": "in_progress", "to": "fixed", "version": "v005", "note": "…"}
  ]
}]}
```
- 状态集合：`open | in_progress | fixed | verified | reopened | ignored`；读到历史 `resolved` 时按 `verified` 处理。
- `PATCH` 接口拒绝来自 Agent 的 `verified`：只接受工作台界面带 `actor: "user"` 的请求。Agent 运行时没有 HTTP 权限，只能写文件；`finalize()` 读取 Agent 的报告后统一改状态，把它写出的 `verified` 一律降为 `fixed`。

### 4.2 `review/revisions/REV-NNN.json`
```json
{
  "id": "REV-001", "projectId": "PROJECT-W1-SANDBOX", "jobId": "JOB-…",
  "startedAt": "…", "finishedAt": "…", "model": "…", "sessionId": "uuid",
  "feedbackIds": ["FB-001", "FB-002"],
  "fromVersion": "v004", "toVersion": "v005",
  "changedFiles": ["projects/…/composition/index.html"],
  "outsideChanges": [],
  "results": [{"feedbackId": "FB-001", "outcome": "fixed", "summary": "…", "checkedFrames": [90, 96, 102]}],
  "costUsd": 0.84, "wallSec": 312.4,
  "reportSource": "agent | workbench-fallback",
  "status": "done | done-with-warnings | failed | cancelled | needs-attention"
}
```
`changedFiles`、`outsideChanges`、`toVersion`、`costUsd` 一律由工作台根据 git、`project.json`（exports）和命令行的 `result` 事件计算；Agent 只负责填 `results[].summary` 和 `checkedFrames`。

### 4.3 任务持久化 `.workbench/jobs/`
- `<jobId>.json`：任务元数据，状态变化时整体重写（先写临时文件再改名，保证不出现半截文件）。
- `<jobId>.log`：人能读懂的日志；Agent 任务额外保存 `<jobId>.stream.jsonl` 原始流。
- 启动时加载最近 200 条；发现状态还是 `running` 的记为 `interrupted`。

## 5. API 变更

| 方法与路径 | 用途 |
|---|---|
| `POST /api/projects/<id>/revisions` | 发起 Agent 修订 `{feedbackIds?, model?, budgetUsd?, autoRender?, resumeRevisionId?, note?}` → 返回 job；同项目已有进行中的修订返回 409 |
| `GET /api/projects/<id>/revisions` | 列出修订报告 |
| `GET /api/projects/<id>/revisions/<revId>` | 读取单份修订报告 |
| `PATCH /api/projects/<id>/feedback/<fbId>` | 扩展：`{status: verified|reopened|ignored, note, actor: "user"}`，写入 history |
| `POST /api/jobs/<jobId>/cancel` | 取消任务（终止进程组） |
| `GET /api/inbox` | 「待我确认」：跨项目汇总 `fixed` 批注 |

`agent_revise` 加入 `ALLOWED_JOB_ACTIONS`，但只能通过 `/revisions` 接口发起，不能从通用的 `/api/jobs` 接口直接调用。

## 6. 前端变更

- `review.js`：
  - 批注列表加复选框、状态徽标和「交给 Agent 修订」按钮（弹出选项：模型、预算、自动渲染）；
  - 新增修订卡片；
  - 并排模式新增「批注跳转条」（左右视频同步跳转到批注时间点并暂停），以及「已修好 / 退回重修 / 继续这次修订」按钮。
- `jobs.js`：显示取消按钮；Agent 任务按步骤显示日志；任务结束时发浏览器通知并在标签页标题提示。
- `projects.js`：顶部加「待我确认 N」入口。
- 视觉沿用 S4 的「Studio Paper & Obsidian Stage」设计系统和 CSS 变量，不引入新风格。

## 7. 测试策略

- `tests/fixtures/fake_claude.py`：按场景回放预录的 stream-json（正常完成、超预算、越界写、没交报告、长时间运行等待取消），并按场景写入项目文件、伪造新导出版本。
- `tests/test_workbench_agent.py`：覆盖命令构建（白名单内容、不出现危险参数）、prompt 内容、流解析、越界识别、`finalize()` 状态流转、`verified` 降级、并发 409、取消、持久化与重启后标为 `interrupted`。
- 真实调用只在 T1.1（权限实测）和 T4（端到端验收）中进行，花费记入修订报告。

## 8. 风险

| 风险 | 对策 |
|---|---|
| 权限规则写法与设想不符，导致 Agent 写到项目外 | T1.1 先实测，再锁定写法；第二层 git 审计兜底 |
| 并发会话同时改仓库，被误判为 Agent 越界 | 只标 `needs-attention` 并列出文件，不自动回滚 |
| 渲染时间长、花费高 | 设预算上限；可关闭自动渲染；可以取消 |
| Agent 声称修好了，实际没修好 | 状态最多到 `fixed`，必须经用户对照确认；报告中的客观字段由工作台计算 |
| `--setting-sources project` 导致登录信息缺失 | T1.1 实测；如果不行，改为默认设置来源并改用 `--bare` 等方式排除 hooks，再复测 |

## 9. 实施偏差记录（T2–T4，2026-12-06）

| 原设计 | 实际实现 | 原因 |
|---|---|---|
| Agent 直接写 `REV-NNN.json` | Agent 只写 `REV-NNN.agent.json`（results / notes），`REV-NNN.json` 全部由工作台生成 | 防止 Agent 覆盖工作台计算的客观字段（改动文件、版本、花费） |
| 白名单含 `tools/check_output.py` | 移除 | 它会往 `--project` 指定的任意目录写运行记录；`studio.py render` 已内含同一终检 |
| studio 子命令放行 plan/assemble/check/render | 另加只读的 `status` | 方便 Agent 查看项目状态 |
| 未规定项目状态如何回退 | 发起时由工作台调用 `project_state.advance(..., "revising", note=…)` | `render` 要求 `checked`，从 `awaiting_review` 回退必须经 `revising` 并写原因；确定性步骤交给代码 |
| 未规定已批准项目 | 已批准项目发起修订返回 409 `PROJECT_APPROVED` | 遵守「未经批准不得改变历史资产」 |
| `agent_revise` 加入 `ALLOWED_JOB_ACTIONS` | 不加入；只能通过 `POST /api/projects/<id>/revisions` 发起 | 避免绕过参数校验 |
| 无 | 工作台重启时 `recover_interrupted()` 把被中断修订锁定的批注退回原状态 | 否则批注会永久锁在 in_progress |
| 无 | 发起前项目外已有的未提交改动不计入越界（按 mtime 对比快照） | 并发会话的既有改动不应归到 Agent 头上 |
| 批注模块在 `workbench_api.py` 内 | 拆出 `tools/workbench_feedback.py` 状态机 | 单一职责，Agent 模块与 API 共用 |
| 未规定模型默认值的落实方式 | 未指定模型时读取用户 `~/.claude/settings.json` 的 `model` 字段（只读这一项）显式传 `--model` | `--setting-sources project` 不加载用户设置，「跟随默认模型」否则不成立 |
| 修订完成只看 Agent 自报 | 收尾时读取渲染后成片终检 `checks/output.json`，用 sha256 核对对应新版本，needs-review / fail 项记为警告，写入 `outputCheck` | T4.2 发现 Agent 所说「check 通过」指渲染前检查，成片终检仍有转场低内容提醒 |
| 无 | 路由渲染加序号，过期渲染在异步加载后退出 | 连续点击「待你确认」时后一次渲染冲掉对照 |
| 无 | 对照槽位允许收缩、标签不换行；长说明两行折叠 | 真实仓库项目多、Agent 说明长，导致两侧视频错位 |
| `revise` 不放行 | 放行 `studio.py revise --project projects/<PID>` | REV-004 实测：render 后项目进入 awaiting_review，再次 check/render 必须先回 revising，Agent 只能带着自己发现的缺陷交付；revise 只失效本项目缓存并切状态，`--execute` 的步骤均已在白名单内 |
| 提示词只列命令 | 提示词写明「看文件只用 Read/Glob/Grep、Bash 不加 cd、被拒 ≠ Bash 不可用」及渲染后迭代步骤 | REV-003 实测：首条 `cd && ls` 被拒后 Agent 误判 Bash 全禁，什么都没改；修复后 REV-005 全新会话 0 次被拒 |
| 未改动时项目停在 revising | 工程与成片均未变时恢复发起前状态（门禁不过则保持），并警告「没有改动任何工程文件」 | 项目显示「修订中」会被误以为 Agent 仍在运行 |
| 续修只限退回的批注 | 也包括上一轮处理过但未修好、已回到待处理的批注 | 用户想让 Agent「按你提的方案改」时没有入口 |
| 批注不推断所属幕 | 未手选时按分镜帧区间自动填 sceneId / shotId | 给 Agent 更准的上下文 |
| 修订卡片只显示警告 | 另外展示 Agent 的整体说明（agentNotes），三行折叠 | 已知瑕疵、误报判断、待用户决定的方向此前只能翻日志 |
| — | 实测补充：`studio.py check … 2>&1 \| tail -30` 这类接只读命令的管道被放行；`cd …` 开头的串联被拒 | 记录权限行为，不影响写入边界 |
