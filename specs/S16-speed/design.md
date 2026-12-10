# S16 提速 — 设计（design.md）

> 状态：**已确认（2026-12-10 用户「按推荐」：Q1–Q5 全按推荐）**（见 requirements.md §6）。实测依据见 `evidence/t0-probe.md`。

## 1. 改动范围

| 文件 | 改动 |
|---|---|
| `tools/export_html_video.mjs` | 快速截图、多进程并行、按时间报进度、`--workers` 参数、输出中加速度字段 |
| `tools/engines/html_director.py` | 传入进程数；`meta` 中加 `workers` / `framesPerSec`；预览截图加首帧和末帧 |
| `tools/task_progress.py` | 渲染「大约还要」；新增 `timing()` 计算用时 |
| `tools/tasks.py` / `tools/workbench_api.py` | `task.get` / `task.list` / `/api/tasks` 返回 `timing` |
| `scripts/render_equiv.py`（新） | 比较串行和并行渲染是否逐帧一致，A1–A3 都用它 |
| `workbench/js/tasks.js`、`watch.js`、`words.js`、`styles.css` | 用时一行、「大约还要」、1024 宽度断点 |
| 测试 | `tests/test_export_parallel.py`（新）、`tests/test_task_progress.py`（补）、`tests/e2e_workbench.mjs`（补 J2 / J5 断言与 1024 截图） |

渲染内容的指纹（`director_fingerprint`）**不受影响**：进程数只是执行方式，不改变作品内容。

## 2. 导出器并行（`export_html_video.mjs`）

### 2.1 结构（T1.4 实测后修订，原「按帧号交错跳着截」方案见文末偏差 1）

```
主进程
 ├─ 静态文件服务（一个，各进程共用）
 ├─ 浏览器 0…K-1（puppeteer.launch × K，每个一页，加载完成后等 __ready）
 ├─ 每个进程 k：从第 0 帧起逐帧 seekTo(f/fps) → 两次 rAF；只在 f mod K = k 时 screenshot(optimizeForSpeed)，放进 pending[f]
 └─ 写出：next 从 0 开始；只要 pending[next] 已经有了，就写进 ffmpeg stdin，然后 next++（只编码一次）
```

**为什么每个进程都要逐帧走一遍全片：**

- Chrome 对正在缩放或旋转的图层，会沿用之前画好的纹理。所以同一时刻的画面，和「怎么播到这一帧」有关。
- 跳着截（每个进程只 seek 自己的帧）实测与串行差得多：780 帧里有 434 帧不同，最低 PSNR 36 dB（P-TASK-20261208-01，见 `evidence/t1-render.md`）。
- 不是自己的帧也逐帧 seek，只是不截图（每帧约 34 ms）。这样每个进程经历的播放过程和串行一样，截出的画面也就一样。
- 代价是每个进程都要走完全片：用时 ≈ 帧数 × 34 ms + 帧数 / K × 122 ms。26 秒的片子约 43 秒，跳着截是 21 秒。

**内存与背压**：各进程进度相近，内存里只攒少量帧。某个进程负责的帧如果比 `next` 领先超过 `4K` 帧，就先等一等。这样内存上限约为 `4K × 3 MB`，K = 6 时约 72 MB。

### 2.2 截图

- 普通片和透明片都改成 `screenshot({ type: "png", optimizeForSpeed: true, omitBackground: alpha })`。
- JPEG 选项（`delivery.exportFormat: "jpeg"`）保留不变。
- T0 已实测同一帧逐像素一致；T1 在 9 个工程上扩大验证。

### 2.3 进程数

优先级：命令行 `--workers N` > 项目 `delivery.renderWorkers` > 环境变量 `AVS_RENDER_WORKERS` > 自动。

自动的取法是下面四个值中最小的：

- `floor(CPU 核数 / 2)`；
- `floor(总内存 GB × 0.5 / 0.6)`，按每个浏览器约 600 MB 留余量。用总内存而不是瞬时空闲内存，同一台机器上的结果才固定；
- `ceil(总帧数 / 60)`，短片不必开太多进程；
- 上限 `MAX`。

`MAX` 取 T1 实测 1 / 2 / 4 / 6 / 8 个进程时的吞吐拐点，预计是 6。`N = 1` 时走与现在相同的串行路径（只换了截图方式）。

### 2.4 失败处理

- 任一进程出现 `pageerror`、`__ready` 超时、截图异常或浏览器断开，就停止调度，关掉所有浏览器，对 ffmpeg 发 SIGKILL，并删除未完成的输出文件。然后以非零码退出，在 stderr 写明 `[worker k] frame f: …`。
- `html_director.render` 原有的 `RENDER_FAILED`（retryable）不变。

### 2.5 进度与输出

- 进度按时间报：距上次报告满 2 秒，或渲染完成时，输出一行 `[export] n/m frames (t s)`。这里 n 是已写进 ffmpeg 的帧数。
- 渲染开始时多报一行 `[export] 0/m frames (0.0s) workers=K`，让任务进度一开始就能拿到总帧数。
- stdout 的 JSON 增加 `workers` 和 `framesPerSec`。`html_director.render` 把这两项抄进 `meta`。

## 3. 预览截图加首帧和末帧（`html_director.snapshot_times`）

- 结果改为 `[0.0] + 每幕中点 + [时长 − 1/fps]`，去重后按时间排序。
- 文件仍然命名为 `snap-NN-at-…`。
- 门禁只要求截图不少于 3 张，所以多出的两张不影响门禁。
- 首帧和末帧正好是 S11-T3「片尾残字」那类问题出现的位置。

## 4. 用时（`task_progress.timing`）

只从已有记录推算，不新增 Agent 要写的字段。

| 量 | 计算 |
|---|---|
| `firstCut.sec` | 第一条 `to=delivered` 历史的 `at` − `createdAt` |
| `firstCut.renderSec` | 项目 `runs/` 中，这段时间内 `step=render` 且 `status=pass` 的记录，`metrics.wallSec` 求和 |
| `rounds[i].sec` | 第 i+1 次交付 − 这一轮的开始时间。开始时间取「第 i 次交付后，用户第一次交出意见（feedback 由 draft 变成 open 的时间），或用户退回任务」两者中较早的一个 |
| `rounds[i].renderSec` | 同上，对这一段时间求和 |
| `rounds[i].version` | 第 i+1 次交付的版本号 |

- 时间戳缺失（旧任务）时，对应项写 `null`，界面上不显示，**不估算**。
- `runs/` 文件按名称里的时间戳筛选，每个文件只读一次。
- `task.list` 一次最多返回几十条任务，开销可以接受。

**界面**（`tasks.js`，文案进 `words.js`）：

- 交付后，卡片要点下方加一行：「第 1 版用了 12 分钟，其中生成视频 1 分钟」。
- 时长不到 1 分钟写「不到 1 分钟」；渲染时间不到 90 秒时按秒写，例如「40 秒」。
- 「Agent 的进展」时间线里，每条交付记录后面附上这一轮的用时。

## 5. 「大约还要」

- `task_progress.render_frames()` 已经解析了 `n/m`。改成同时取出 `t`（秒）。
- 剩余时间 `eta = t / n × (m − n)`，在 `n ≥ 30` 之后才给出。
- 显示时四舍五入到 5 秒；超过 90 秒按分钟显示。
- 看片页和任务卡复用同一个格式函数（放在 `ui.js`）。

## 6. 1024 宽度（`styles.css`）

- `@media (max-width: 1080px)` 里的 `.wz-grid` 单栏规则移到 `@media (max-width: 900px)`。
- 新增 `@media (max-width: 1280px) { .wz-grid { grid-template-columns: minmax(0, 1fr) 320px; } }`。
- `.task-body` 的单栏规则保持在 1080 px 不变。
- 用 e2e 截图检查 1024×768 和 1280×800 两种窗口。

## 7. 验证方法

### 7.1 `scripts/render_equiv.py`

```
render_equiv.py --project <ID> [--seconds 3] [--workers 1,6] [--root <沙箱>]
```

- 对同一工程分别用不同进程数导出前 N 秒到临时目录，用 `ffmpeg -f framemd5` 逐帧比较，最后输出 JSON：`{project, frames, equal, firstDiffFrame}`。
- 透明片多比一次 alpha 平面，先 `format=rgba`，再 `alphaextract`。
- A1 的比较对象是现有的 `exports/v002.mp4`。

**A1 需要注意：**

- ffmpeg 或 x264 的版本如果和 12-08 渲染时不同，码流可能对不上。
- 所以先检查 `ffmpeg -version`。如果对不上，就改成比较「现行串行导出器的新渲染」和「并行渲染」的逐帧 md5，并在证据里写明原因。

### 7.2 单测

`tests/test_export_parallel.py` 用一个约 2 秒、320×568 的小夹具页面，每秒 30 帧，页面上有 GSAP 和 canvas。

- 测试 1：`--workers 1` 和 `--workers 3` 逐帧一致。
- 测试 2：夹具在第 37 帧故意抛错。并行渲染应该失败退出，并且不留下输出文件。
- 测试 3：进度行至少有 2 行，并且有开头那一行 `0/m`。

### 7.3 A4 修订一轮

在写时复制沙箱（`cp -cR`）里，对 P-TASK-20261208-01-S14DEMO：

1. 用 `tools/ops.py call studio.revise` 改一句旁白文字；
2. 一直跑到新版本能在看片页播放；
3. 记录墙钟时间。

### 7.4 A9 模拟任务（Q2 选「跑」时）

- 在沙箱里用 `claude -p --output-format json` 新开会话，只挂 MCP `avs`。
- 放行的工具与 T3 相同：Read / Glob / Grep；Edit / Write 只放行 `projects/**`；不放 Bash。
- 提示词沿用 T3，脚本也是同一份。
- 从客户端 JSON 里抄录轮数、花费和墙钟时间，写进 `evidence/a9-sim-task.md`，并标注「客户端自报、Claude 执行、非用户本人」。

## 8. 风险

| 风险 | 应对 |
|---|---|
| 某些工程的 `seekTo` 依赖播放历史，例如粒子累积、canvas 不清屏 | A2 逐个工程验证；不一致的设为串行，并在 ADR 里点名 |
| 多个浏览器同时跑 WebGL（SwiftShader）时 CPU 吃满，变慢 | 用 T1 的拐点决定 `MAX`；以 S8 的 three.js 样例做抽测 |
| 并发渲染时，工作台和 Agent 同时操作 | 已有的项目互斥锁（S10 跨进程锁）不变，一个项目同时只有一个渲染任务 |
| 换截图方式后，PNG 文件变大 | 截图不落盘，直接送进 ffmpeg，没有影响 |
