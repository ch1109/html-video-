# T3 第 1 次尝试：真实任务（2026-12-08，**Claude 执行，非用户本人**；中途因用量上限中断）

- 任务：Claude 按用户「用你的专业观点代替我的决定」的授权自拟。9:16 视频号竖屏，STYLE-002@1.0.0，占位配音，主题是跨境服务费付汇的三步材料检查。提示原文见本次会话的临时目录，未入库。
- 设置：`claude -p` 全新会话，只挂 MCP `avs`。放行 Read/Glob/Grep，Edit/Write 只放行 `projects/**`；Bash 不放行。预算上限 8 美元。
- 结果：**未完成**。59 轮，2.43 美元，墙钟 477 s，最后报「5 小时用量上限」中止。用户打分：无（成片未出）。
- 走到的步骤：studio_brief → task_create（TASK-20261208-01，claim）→ save_script → tts_preview → align_audio → save_storyboard → assemble → audio_mix。

## 卡点（初步）
| # | 现象 | 归类 |
|---|---|---|
| T3-K1 | 调了 13 次 Grep、11 次 Read、8 次 Glob 翻标杆片（PROJECT-M3-DIRECTOR）的美术素材和 STYLE_PACK；上下文包没有给出「标杆片可复用的美术资产清单」 | 上下文包 |
| T3-K2 | Agent 自己写了 `plan/build_audio.py`，想用 Bash 生成配音时间表和混音（被拒）；说明它没把 tts_preview / align_audio / audio_mix 当作完整路径 | 接口说明 / 工作流知识 |
| T3-K3 | 想用 Bash 把风格字体复制进项目（被拒）；接口里没有「把风格资产带进项目」的操作 | 接口缺口 |

项目 `projects/P-TASK-20261208-01` 与任务单保留现场，供续跑或删除。
