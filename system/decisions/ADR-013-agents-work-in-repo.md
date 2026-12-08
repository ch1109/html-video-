# ADR-013 · 系统主要给 Agent 用：Agent 直接在仓库里工作，平台不拉起 Agent

- **日期**：2026-12-08
- **状态**：已实施。全量 pytest、e2e_workbench 通过（见 §5）
- **取代**：ADR-007（工作台 Agent 修订）中「工作台拉起 `claude -p`」部分；ADR-009 的「Agent 首版导演」；ADR-012 §2 / §5 中工作台内置 Agent 挂载 MCP 的部分（S10-T5）

## 1. 背景与用户决定

S10 完成后，用户原话：「我觉得让 codex 或者 Claude code 直接在这个项目中工作，用这些工具产出内容就好了，而不是让这个平台去接入 codex 和 Claude code」。

2026-12-08 用户在问答中选定：

| 问题 | 决定 |
|---|---|
| 工作台里拉起 `claude -p` 的「交给 Agent 修订」和「Agent 首版」 | **移除，改为交接指令**（代码在 git 历史可找回） |
| MCP 服务（`tools/mcp_server.py` + `.mcp.json`） | **保留**。它是 Agent 在仓库里用工具的方式之一，不属于平台接入 Agent |

**定位更正（同日）**：本 ADR 初稿把它写成「工作台只给人用」，理解反了。用户原话：「我希望这个工作台主要是给你用的，你用这个工作台的功能、上下文、素材来快速制作下发给你的视频任务」。随后用户确认：

| 问题 | 决定 |
|---|---|
| 任务怎么交给 Agent | 对话里直接说，**也**可以在浏览器工作台填任务单、由 Agent 在会话里取用（平台本身不启动 Agent） |
| 浏览器界面的定位 | 用户用来审片和验收；保留并维护，不再往里加与此无关的功能 |
| 本 ADR 的删除 | 保留删除，只改定位说法 |
| 接下来的优化重点 | 用真实任务边做边补、上下文包、修掉 A7 冒烟卡点、充实素材库（另立规格，确认后实施） |

## 2. 分工

```text
用户 ──在仓库里打开──► Codex / Claude Code ──MCP avs 或 tools/ops.py──► 工具与项目文件
  │                                                         │
  └──浏览器──► 工作台界面 ◄── review/feedback.json ─────────┘
              审片 · 批注 · 复制修订指令 · 对照确认 · 批准 · 交付
```

- **Agent（系统的主要使用者）**：读 `AGENTS.md`，经 MCP / `ops.py` / `studio.py` 调用系统的工具、上下文和素材，快速完成用户下发的视频任务与修订。导演判断由 Agent 负责，确定性步骤由工具承担。
- **浏览器工作台界面**：供用户审片、批注和验收。它不启动、不托管、不计费任何 Agent，也不掌握 Agent 进程。
- **交接点**：批注文件 `projects/<id>/review/feedback.json`。

## 3. 修订闭环（新）

1. 用户在审片页记批注，勾选后点「复制修订指令」，调用 `GET /api/projects/<id>/handoff?ids=`，对应操作 `feedback.handoff`。
2. 用户把指令粘贴到自己的 Agent 会话。指令写明了边界和做法：`feedback.mark in_progress` → 修改 → `project.check` → `project.render` → `project.frames`（`tag=FIX-<新版本>`）→ `feedback.mark fixed`（version 和一句说明）；修不好时标为 `open` 并写明原因。
3. 工作台把 Agent 标记的 fixed 按修复版本归并成修订轮次 `FIX-vNNN`，实现在 `tools/workbench_revisions.py`。审片页的「逐条对照确认」和总览页的「待你确认」照常可用。历史 `REV-NNN` 记录只读保留，与 `FIX` 轮次合并展示。
4. 用户逐条确认已修好，或退回并附说明。`human` 级权限不变。

配套规则：

- **`feedback.mark fixed` 必须带已导出的版本号**（`VERSION_REQUIRED`）。没有版本就没法对照，用户也就无从确认。
- **用户可以把「修订中」的批注收回为待处理**。工作台不掌握外部 Agent 的进程，Agent 中途放弃时只能由人解锁。其余用户操作在修订中仍然锁定。

## 4. 删除与保留

| 删除 | 说明 |
|---|---|
| `tools/workbench_agent.py`（1173 行） | `RevisionRun`、`FirstCutAgentRun`、stream-json 翻译、git 快照、权限白名单、预算、启动恢复 |
| `POST /api/projects/<id>/revisions`、`POST /api/projects/<id>/agent-first-cut` | 以及注册表中的 `agent.revise` / `agent.first_cut` human 操作，任务动作 `agent_revise` / `agent_first_cut` |
| 审片页「交给 Agent 修订 / 继续会话」弹窗、首版弹窗的「Agent 导演」模式、`tests/test_workbench_agent.py`、`tests/fixtures/fake_claude.py` | e2e 改用 `tests/fixtures/fake_external_agent.py`，经同一套 ops 接口模拟外部 Agent |

| 保留 | 说明 |
|---|---|
| MCP 服务、`ops.py`、操作注册表与对等性测试 | 注册表现为 67 个操作：去掉 2 个 human 操作，新增 `feedback.handoff` |
| 跨进程任务库（ADR-012 §3） | 外部 Agent 与工作台同时运行仍需要它 |
| `.claude/skills/avs-*` 路由 | 在本仓库打开的 Claude Code 会自动发现 |
| 账本中的历史 Agent 花费 | 只统计已有记录。外部 Agent 的费用由其所在客户端计量，工作台不再记录 |

## 5. 验证

- `tests/test_workbench_revisions.py`：交接指令（全部或选中）、`fixed` 须带已导出版本、FIX 轮次归并与对照字段、收件箱、用户收回、状态机。
- `node tests/e2e_workbench.mjs`：记批注 → 复制修订指令 → `fake_external_agent.py` 经 ops 接口修完一轮 → 审片页出现 `FIX-v002 · v001 → v002` → 并排对照、切音轨、确认 → 质检跳帧 → 设封面 → 批准 → 交付。
  - 无头 Chrome 写剪贴板失败，界面按设计退回弹窗显示全文。测试兼容两条路径，并打印实际走的是哪条。
- 改动的旧断言：
  - `test_workbench.py` 删掉 Agent 首版一段；账本断言从 `totalRevisions == 1 / 0.68 美元` 改为 `0`，因为不再产生 Agent 花费；
  - 对等性测试的路由下限从 46 改为 45（删 2 条、增 1 条）；
  - human 操作清单去掉 2 个。
  - 这些都是功能删除的直接结果。

## 6. 影响与风险

- 失去「一键修订」，多了一步复制粘贴。换来的好处：
  - 平台不再维护 Agent 的权限、预算和会话管理代码；
  - Agent 能力跟随用户自己的 Codex / Claude Code 升级；
  - 修订会话里用户能直接和 Agent 对话。
- 外部 Agent 可能不按指令标记批注。用户仍可在工作台手动标「已修好」，或者收回后重新交接。
