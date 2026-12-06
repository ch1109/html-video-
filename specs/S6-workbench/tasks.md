# S6 工作台生产力升级 · W1 修订闭环 — 任务清单（tasks.md）

> 状态：**已确认，实施中（2026-12-06，Q0–Q3 均按建议：保留 STYLE-003@1.0.0、跟随默认模型、默认预算 5 美元、沙箱副本 PROJECT-W1-SANDBOX）**｜需求见 `requirements.md`，设计见 `design.md`

## W0 修地基（已完成）
- [x] W0.1 全量 `pytest` 恢复全绿（之前的失败来自另一会话 S5-T6.2 的中间状态，`50f172b` 后已恢复）
- [x] W0.2 `.gitignore` 统一忽略 `projects/*/assets/vendor/` 与 `projects/*/compare/local/`（`57d41ce`）
- [x] W0.3 用户确认保留 `STYLE-003@1.0.0`（2026-12-06）

## T1 地基：权限实测与任务系统
- [x] T1.1 **权限实测**（真实调用，模型用最便宜的，预算 ≤ 0.5 美元）：在临时目录验证 `dontAsk`、`Edit(./x/**)` 和 Bash 前缀规则能拦住目录外写入和白名单外命令，并验证 `--setting-sources project` 下能正常登录。根据结果修正 design §2
- [x] T1.2 `JobManager` 持久化到 `.workbench/jobs/`（原子写入、重启后标 `interrupted`），并加入 gitignore
- [x] T1.3 任务取消（`start_new_session` + 终止进程组）与 `POST /api/jobs/<id>/cancel`
- [x] T1.4 单测：持久化、重启恢复、取消

## T2 后端：Agent 修订
- [x] T2.1 `tools/workbench_frames.py`：只写入 `projects/<PID>/review/frames/` 的抽帧工具 + 单测
- [x] T2.2 `tools/workbench_agent.py`：`build_prompt` / `build_command` / `parse_stream_line` / `audit_outside_changes` / `finalize`
- [x] T2.3 批注状态机（6 个状态 + history、`resolved` 兼容、`verified` 只允许用户操作）
- [x] T2.4 API：`/revisions`（发起、列表、读取，同项目并发返回 409）、`PATCH feedback` 扩展、`/api/inbox`
- [x] T2.5 `tests/fixtures/fake_claude.py` + `tests/test_workbench_agent.py`（覆盖 design §7 全部场景）

## T3 前端
- [x] T3.1 批注多选、状态徽标、「交给 Agent 修订」弹窗
- [x] T3.2 任务控制台：取消按钮、按步骤显示 Agent 日志、浏览器通知和标签页标题提示
- [x] T3.3 修订卡片 + 并排模式「批注跳转条」+ 已修好 / 退回重修 / 继续这次修订
- [x] T3.4 总览页「待我确认 N」入口
- [x] T3.5 用 headless Chrome 截图走查，逐张看图，至少打磨 1 轮

## T4 真实端到端验收
- [x] T4.1 把 `PROJECT-S4-REUSE-1` 复制为 `PROJECT-W1-SANDBOX`（原项目不动）
- [x] T4.2 写 2 条真实批注 → 交给 Agent → 新版本 → 对照 → 1 条确认、1 条退回 → 继续修订 → 两条都 `verified`；记录花费、耗时和截图（W1-A4）
- [x] T4.3 回归：全量 `pytest`、`min_regression.py`（W1-A5）

## T5 收口
- [x] T5.1 ADR-007：说明工作台升级为主要生产入口，PRD §16 相应修订，AT-10 继续成立
- [x] T5.2 更新 `README.md`、`.claude/PROJECT.md`，原子提交
- [x] T5.3 交付给用户实际使用，**停下等待用户确认 W1-A6**，再进入 W3（2026-12-07 用户授权改由 Claude 模拟真实用户评估并删除沙箱，结论见 ADR-007 §6；是否进入 W3 仍待用户决定）
