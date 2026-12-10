# S16 提速 — 任务（tasks.md）

> 状态：**已实施（2026-12-11，ADR-019）**；规格已确认（2026-12-10 用户「按推荐」：Q1–Q5 全按推荐）｜需求：`requirements.md`｜设计：`design.md`
>
> 规则：
> - 每个功能单元单独做一次原子提交，只 `git add` 本阶段的文件。另一个会话正在补 S15 的高级页面，会改 `index.html`、`app.js`、`assets.js`、`toolbox.js`、`words.js` 和 e2e。动这些共用文件之前先看 git log，不覆盖对方的改动。
> - 渲染相关的实测全部在写时复制沙箱（`cp -cR`）里做，正式项目的 `exports/` 不动。
> - 改完 UI 先跑 `baseline-ui` / `fixing-accessibility`，再跑 e2e。

## M0 基线
- [x] T0.1 记录 `ffmpeg -version`、Chrome 版本，以及现行串行渲染 P-TASK v002 的用时，作为 A1 的对照。顺带复测 HyperFrames 冷启动，只记录。

## M1 渲染提速
- [x] T1.1 先写 `tests/test_export_parallel.py` 和小夹具页面（一致性、出错退出、进度行），确认测试失败。
- [x] T1.2 导出器：换快速截图、实现 `--workers`、交错调度加背压、失败清理、按时间报进度、输出中加 `workers` 和 `framesPerSec`，让 T1.1 的测试通过。
- [x] T1.3 测进程数 1 / 2 / 4 / 6 / 8 的吞吐曲线，定下自动取法里的 `MAX`；把 `html_director.render` 接上进程数和 `meta` 字段。
- [x] T1.4 写 `scripts/render_equiv.py`，跑 A1（P-TASK v002 全片）、A2（9 个导演工程各取前 3 秒）、A3（透明样例）。结果写进 `evidence/t1-render.md`；不一致的工程设为串行，并写明原因。

## M2 进度与预览
- [x] T2.1 `snapshot_times` 加入首帧和末帧，补单测。
- [x] T2.2 `task_progress` 的「大约还要」，补单测；任务卡和看片页显示。

## M3 用时
- [x] T3.1 实现 `task_progress.timing()`，补单测，覆盖这些情况：只交付一次、两轮修改、用户退回、旧任务缺时间戳。
- [x] T3.2 `task.get` / `task.list` / `/api/tasks` 带上 `timing`，并跑 ops 对等测试。
- [x] T3.3 任务卡上的用时一行，以及时间线上每轮的用时（文案进 `words.js`）；e2e J2 补断言（A6）。

## M4 布局
- [x] T4.1 调整 1024 宽度的断点；e2e 补 1024×768 和 1280×800 截图断言（A7）。

## M5 实测与收尾
- [x] T5.1 A4：在沙箱里跑一轮修订，记录用时。（61 秒，其中渲染 46.9 秒，见 `evidence/t1-render.md` §4）
- [x] T5.2 A9（Q2 选「跑」时）：模拟任务与 T3 对比，写进 `evidence/a9-sim-task.md`，注明非用户本人。（13.3 分钟、5.17 美元、0 次介入，对照 T3 约 22 分钟、13.09 美元）
- [x] T5.3 全量回归：pytest、min_regression、validate_recipes、e2e。（在只含 S16 改动的副本里：pytest 607 项全过、min_regression 10/10、配方 15 个全过、e2e 通过）
- [x] T5.4 收尾文档：
  - ADR-019；
  - PRD「当前状态」中的「已知差距 3」；
  - README、PROJECT.md 的踩坑记录（`optimizeForSpeed`、交错调度的前提）；
  - 勾选本文件。

## 与规格的偏差

1. **并行调度从「交错跳着截」改为「每个进程逐帧走全片、只截自己的帧」。**
   - T1.4 实测发现：Chrome 对缩放或旋转中的图层会沿用旧纹理，画面和播放历史有关。跳着截时，780 帧里有 434 帧与串行不同，最低 PSNR 36 dB。
   - 改成逐帧走以后只剩 14 帧有 ±1 色阶的差异。代价是用时从 21 秒变成 43 秒，仍在 60 秒的验收线以内。
   - 详见 `evidence/t1-render.md` §3，`design.md` §2.1 已改。
2. **A1 不再和 12-08 的 `exports/v002.mp4` 比。**
   - 一是 S13-B2 之后的色彩编码变了；二是改造前的导出器在机器负载不同时，自己就会出不同的结果。
   - 现在改为和同一版导出器的串行渲染比，判定为「逐帧 PSNR ≥ 50 dB」，用无损 FFV1 比对。
3. **「用时」放在 `progress.timing` 里，不是任务单顶层的 `timing`。**
   - `task.get`、`task.list` 和 `/api/tasks` 原本就带 `progress`，放进去就不用改三处接口，操作对等也自然保持。
   - 渲染时间取自 `project.json` 的 `exports[].render.wallSec`，不读 `runs/`：修改和续跑里的渲染不会单独留下 render 记录。
4. **自动进程数里的内存一项，改用「总内存的一半」，不看瞬时空闲内存。** 这样在同一台机器上，自动选出的进程数是固定的。
5. **导出器新增 `--lossless`（无损 FFV1）**，只供 `scripts/render_equiv.py` 逐像素比对用。比对脚本还能处理没有 `project.json` 的早期手工工程，必要时用 `--width` / `--height` 指定尺寸。
