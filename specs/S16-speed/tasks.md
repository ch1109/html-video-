# S16 提速 — 任务（tasks.md）

> 状态：**草案，等用户确认 Q1–Q5**｜需求：`requirements.md`｜设计：`design.md`
>
> 规则：
> - 每个功能单元单独做一次原子提交，只 `git add` 本阶段的文件。另一个会话正在补 S15 的高级页面，会改 `index.html`、`app.js`、`assets.js`、`toolbox.js`、`words.js` 和 e2e。动这些共用文件之前先看 git log，不覆盖对方的改动。
> - 渲染相关的实测全部在写时复制沙箱（`cp -cR`）里做，正式项目的 `exports/` 不动。
> - 改完 UI 先跑 `baseline-ui` / `fixing-accessibility`，再跑 e2e。

## M0 基线
- [ ] T0.1 记录 `ffmpeg -version`、Chrome 版本，以及现行串行渲染 P-TASK v002 的用时，作为 A1 的对照。顺带复测 HyperFrames 冷启动，只记录。

## M1 渲染提速
- [ ] T1.1 先写 `tests/test_export_parallel.py` 和小夹具页面（一致性、出错退出、进度行），确认测试失败。
- [ ] T1.2 导出器：换快速截图、实现 `--workers`、交错调度加背压、失败清理、按时间报进度、输出中加 `workers` 和 `framesPerSec`，让 T1.1 的测试通过。
- [ ] T1.3 测进程数 1 / 2 / 4 / 6 / 8 的吞吐曲线，定下自动取法里的 `MAX`；把 `html_director.render` 接上进程数和 `meta` 字段。
- [ ] T1.4 写 `scripts/render_equiv.py`，跑 A1（P-TASK v002 全片）、A2（9 个导演工程各取前 3 秒）、A3（透明样例）。结果写进 `evidence/t1-render.md`；不一致的工程设为串行，并写明原因。

## M2 进度与预览
- [ ] T2.1 `snapshot_times` 加入首帧和末帧，补单测。
- [ ] T2.2 `task_progress` 的「大约还要」，补单测；任务卡和看片页显示。

## M3 用时
- [ ] T3.1 实现 `task_progress.timing()`，补单测，覆盖这些情况：只交付一次、两轮修改、用户退回、旧任务缺时间戳。
- [ ] T3.2 `task.get` / `task.list` / `/api/tasks` 带上 `timing`，并跑 ops 对等测试。
- [ ] T3.3 任务卡上的用时一行，以及时间线上每轮的用时（文案进 `words.js`）；e2e J2 补断言（A6）。

## M4 布局
- [ ] T4.1 调整 1024 宽度的断点；e2e 补 1024×768 和 1280×800 截图断言（A7）。

## M5 实测与收尾
- [ ] T5.1 A4：在沙箱里跑一轮修订，记录用时。
- [ ] T5.2 A9（Q2 选「跑」时）：模拟任务与 T3 对比，写进 `evidence/a9-sim-task.md`，注明非用户本人。
- [ ] T5.3 全量回归：pytest、min_regression、validate_recipes、e2e。
- [ ] T5.4 收尾文档：
  - ADR-019；
  - PRD「当前状态」中的「已知差距 3」；
  - README、PROJECT.md 的踩坑记录（`optimizeForSpeed`、交错调度的前提）；
  - 勾选本文件。
