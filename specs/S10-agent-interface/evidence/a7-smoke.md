# S10-A7 实战冒烟：只挂 MCP 的全新 Claude 会话（2026-12-08，**Claude 执行，非用户本人**）

设置：`claude -p`（模型跟随用户默认 opus），`--strict-mcp-config --mcp-config` 只挂 `tools/mcp_server.py`（全部 Agent 级别），
`--permission-mode dontAsk --allowedTools mcp__avs`（不放行 Bash / Edit / Write），`--setting-sources project`，预算上限 3 美元。
提示只像用户一样提需求，不指定用哪些工具：

> 用 STYLE-002@1.0.0 风格给下面这段脚本做一条 9:16 竖屏短片，先不用渲染成片，做到渲染前检查通过就行，然后告诉我质检结论和还差什么。
> 项目 ID 用 ZZ-S10-A7，标题自拟。配音先用占位配音。脚本：同样一笔跨境研发留存资金，名义税率看起来相差不大，放进真实回流账本对比却立判高下。

| 轮次 | 结果 | 墙钟 | 轮数 | 花费 | 权限拒绝 | job_get 次数 |
|---|---|---|---|---|---|---|
| 第 1 次（修复前） | checked；质检结论如实（含「尚未导出」阻断属预期） | 46 s | 18 | 0.41 美元 | 1（Bash 等子进程） | 7 |
| 第 2 次（`job.get waitSec` + 隐去内部字段后） | checked；Agent 自行重写两幕分镜 | 140 s | 37 | 1.16 美元 | 2（Bash 读 JSON、Edit 分镜） | 9（全部带 waitSec） |

两次都只靠接口从零做到 `checked`，并给出与 `qc_explain` 一致的结论；第 2 次更长是因为 Agent 主动做了导演工作（重写分镜、修标签复读），不是接口阻塞。

## 卡点清单（供 S9 排序）

| # | 卡点 | 归类 | 处理 |
|---|---|---|---|
| 1 | 长任务只能反复轮询；Agent 拿到任务记录里的子进程 pid 后尝试用 Bash 等待（被拒） | 接口 | **已修**：`job.get` 增加 `waitSec`（≤120 s），任务结果隐去 pid / owner 等内部字段；第 2 次不再出现 |
| 2 | `draft_storyboard` 自动草稿的配方参数与脚本无关（带出配方示例文案「实体质押 / 0%」），1 幕 1 镜 | 生产能力（W2 首版） | 待办：S9 用真实脚本复现后决定修法 |
| 3 | 已批准配方 SCN-lightbox-balance 的数值字对比度 2.74:1（< 3:1），参数改不到 | 风格资产 | Agent 正确停下并请求授权；待用户决定是否出配方候选版本 |
| 4 | 先 assemble 后 plan 触发 `STATE_BACKWARD` | 流程知识 | Agent 自行恢复；可在 `project_pipeline` 结果里给出「下一步」提示（未做） |
| 5 | 只挂 MCP 时读不到时间戳 JSON 的便捷方式（Agent 用 Read 读了文件；Bash 读 JSON 被拒） | 接口（边缘） | 不改：Codex / Claude Code 都有文件读取能力，`/files/*` 豁免的理由成立 |
| 6 | 占位配音对齐有 3 处转写差异、最大停顿误差 3.3 帧 | 素材 | 预期：真人配音后复核（S9） |

临时项目 `projects/ZZ-S10-A7` 冒烟后已删除；流式日志只在会话临时目录，未入库。
