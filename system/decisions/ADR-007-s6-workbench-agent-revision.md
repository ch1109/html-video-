# ADR-007 工作台升级为主要生产入口：「批注 → Agent 修订 → 新版本 → 对照」闭环

- 状态：**W1 已实现并完成真实沙箱验收（W1-A1–A5 有证据）；W1-A6 等待用户本人确认**
- 日期：2026-12-06
- 关联：`specs/S6-workbench/{requirements,design,tasks}.md`、`tools/{workbench,workbench_api,workbench_agent,workbench_feedback,workbench_jobs,workbench_frames}.py`、`workbench/`、`tests/test_workbench_{agent,jobs,frames}.py`、`tests/fixtures/fake_claude.py`、`projects/PROJECT-W1-SANDBOX/review/`、`specs/S6-workbench/evidence/`
- 修订：`PRD.md` §16「人工审核工作台（零自研策略）」——见下文第 2 节

---

## 1. 决议

1. **本地工作台（`tools/workbench.py` + `workbench/`）从「审核辅助」升级为日常主要生产入口**。用户在审片页按时间码写批注，勾选后「交给 Agent 修订」，工作台以无交互的 Claude Code 子进程修改**本项目**工程、检查、渲染新版本、抽帧自查并写报告；用户在并排对照里逐条「已修好 / 退回重修」，退回的可在同一会话里续修。
2. **权限边界由 Claude Code 命令行规则强制，而非提示词约定**：`--permission-mode dontAsk` + `--allowedTools` 白名单（只读工具、只写 `projects/<PID>/**`、`studio.py {status,plan,assemble,check,render} --project projects/<PID>`、`workbench_frames.py`、`ffprobe`）；`--setting-sources project`、`--strict-mcp-config`；**永不**传 `--dangerously-skip-permissions` 或 `bypassPermissions`。第二层是运行前后 git 快照比对，项目外的新改动标 `needs-attention`（不回滚，可能是并发会话）。
3. **客观字段由代码计算，Agent 只自报逐条结论**：Agent 只写 `REV-NNN.agent.json`；`REV-NNN.json` 中的改动文件、越界、版本、花费、耗时、权限拒绝次数、成片终检摘要均由工作台生成；花费只追加进 `runs/effort-ledger.json` 的 `agentRevisions`。
4. **批注状态机**：`open / in_progress / fixed / verified / reopened / ignored`；Agent 最多把批注推到 `fixed`，`verified` 只能由人设置；退回必须附说明。
5. **AT-10 继续成立**：工作台只是调用同一套 `tools/studio.py` 的外壳，不引入任何只能在工作台里完成的步骤；`min_regression.py` 9/9 通过。

## 2. PRD §16 修订

PRD §16 原定「零自研：首期复用 HyperFrames Studio + 静态 HTML 审核页」。现状是自研本地工作台已覆盖 §16 表中 P0/P1 各项（对照、联系表与质检、结构化反馈回写），并新增「Agent 修订闭环」。修订为：

- 本地工作台是主要审核与修订入口；HyperFrames Studio 保留为时间线级微调的可选工具；
- 「结构化反馈回写」由 P1 升为已实现，并扩展为批注状态机 + Agent 修订；
- 「复杂多轨拖拽编辑」仍为 P2 非目标；
- §16 末句「任何界面微调与自然语言指令均读写同一份项目文件；修改 L1 锁定规则须走风格候选审批」继续有效——Agent 写权限只到本项目目录，已批准项目拒绝发起修订（409）。

## 3. 真实验收（W1-A4，2026-12-06）

沙箱 `PROJECT-W1-SANDBOX`（复制自 `PROJECT-S4-REUSE-1`，原项目未动），模型跟随用户默认（实际 `claude-opus-5-5`），预算 5 美元/次：

| 步骤 | 结果 |
|---|---|
| 批注 | FB-001（4.0s 切幕几乎全黑像卡住，要求用变化代替消失）；FB-002（5.6s「实际税负超表象三倍」落点太弱） |
| REV-001 | v002 → v003，**$1.41 / 320s / 47 轮**；两条自报 fixed；1 次越权被拒（`cd … && cat …`）；沙箱外零改动 → `done-with-warnings` |
| 审片 | FB-001：卡片收成天平横梁，无空场 → 确认；FB-002：「三倍」入场时与上一行重叠、引线悬空 → 附说明退回 |
| REV-002 | 续接同一会话（`resumedFrom: REV-001`，sessionId 相同），v003 → v004，**$1.82 / 95s / 12 轮** → `done` |
| 结果 | 两条均 `verified`；收件箱归零；项目经 `revising` 回到 `awaiting_review`；v004 1080×1920@30、7.33s |

合计 **$3.23、约 7 分钟 Agent 时间**。证据：`projects/PROJECT-W1-SANDBOX/review/{feedback.json,revisions/}`、`specs/S6-workbench/evidence/`。

**如实说明**：

- 本次的「确认 / 退回」由 Claude 以审片人身份在界面中操作，批注历史中的 `by: user` 实为 Claude；**W1-A6 必须由用户本人完成**。
- 成片终检仍为 `needs-review`：片头 F0–18 黑场（原片遗留，不在本次批注范围）；切幕 F110–135（0.87s）内容像素 < 2.5%，较 v002 的 F106–142（1.23s）缩短但**未消除**。肉眼看是细横梁 + 渐隐数字而非黑屏，是否可接受由用户判断。
- Agent 自述「check 通过」指渲染前的 `studio check`，并未提及成片终检的提醒。据此新增：修订收尾时用 sha256 核对 `checks/output.json` 与新版本，needs-review / fail 项写入警告与 `outputCheck`，提示词也要求 Agent 如实列出。REV-001/002 生成于该改动之前，报告中无此字段。

## 4. 验收对照

| 编号 | 证据 | 状态 |
|---|---|---|
| W1-A1 假 claude 完整闭环 | `tests/test_workbench_agent.py`（22 项） | 通过 |
| W1-A2 越界拒绝 + 第二层识别 | T1.1 真实调用（design §2）+ REV-001 真实拒绝 1 次 + `test_outside_change_marks_needs_attention_without_rollback` | 通过 |
| W1-A3 409 / 取消 / 重启恢复 | `test_concurrency_lock_and_cancel`、`test_restart_recovers_interrupted_revision`、`tests/test_workbench_jobs.py` | 通过 |
| W1-A4 真实端到端 | 第 3 节 | 通过（由 Claude 代审） |
| W1-A5 AT-10 回归 | 全量 `pytest` 退出码 0；`min_regression.py` 9/9 | 通过 |
| W1-A6 用户本人确认更快 | — | **待用户** |

## 5. 已知局限与后续

- 一次修订的 Agent 时间为分钟级（首次 5 分钟、续修 1.5 分钟），花费 1–2 美元；续修因加载会话上下文，单轮成本不低。
- 只能确认静帧，Agent 不看连续播放；动效节奏类批注仍依赖人在对照中播放判断。
- 后续路线 W3 → W2（W4 穿插），在 W1-A6 确认后启动。
