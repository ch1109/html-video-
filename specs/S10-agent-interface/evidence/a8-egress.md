# S10-A8 实测：MCP 服务外连（2026-12-08，Claude 执行）

方法：经 SDK 的 stdio 客户端启动 `tools/mcp_server.py`，依次调用 `project_list` → `project_clone`（克隆 PROJECT-S4-REUSE-1 到临时项目）→
`project_plan / assemble / check / render`（每步 `job_get` 轮询到结束）→ `project_qc_explain` → `project_frames`。
全程每 0.15 s 对 `pgrep -f tools/mcp_server.py` 得到的进程及其全部子孙进程执行 `lsof -nP -i -a -p <pids>`，去重汇总。脚本保留在会话临时目录，未入库。

| 项 | 结果 |
|---|---|
| 四个长任务 | 全部 done；质检结论「需要你看 1 处（成片 v001）」（与 CLI 直跑一致：段内空帧待复核） |
| `mcp_server.py`（python）自身 | **没有任何网络套接字**：只走 stdio，不监听端口 |
| 子进程（HyperFrames 的 node、headless Chrome） | 94 条去重记录，全部是 `127.0.0.1` 回环（本地文件服务与浏览器调试通道，这是既有渲染行为） |
| 非本机连接 | **0** |

局限：lsof 轮询有采样间隔，极短的连接理论上可能漏采；Remotion 与第三方本机工具的外连实测见 ADR-010 / ADR-011，本次未重复测量。
