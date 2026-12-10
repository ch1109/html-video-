# S16 规格前测速（2026-12-10，Claude 在临时目录执行，正式项目未改）

测试机器：14 核，内存 36 GB，Node v24.9.0，使用 puppeteer 自带的 chrome-headless-shell。
测试素材：`projects/P-TASK-20261208-01/output_video.html`（导演直写，1080×1920，30 帧/秒）。输出全部写到 scratchpad，项目目录里的文件只读不写。

## 1. 现状：时间都花在渲染上

`projects/P-TASK-20261208-01/runs/` 里各步骤的实测耗时（来自 RUN-*.json 的 metrics）：

| 步骤 | 耗时 |
|---|---|
| 配音（tts_preview） | 几秒 |
| 对齐（align_audio.funasr） | 6.3 s |
| 装配（assemble） | 13 ms |
| 预览截图（studio.preview） | 2.8 s |
| 检查（studio.check） | 0.3–0.7 s |
| **渲染 v001（render）** | **329 s**，其中逐帧导出 322 s |

渲染日志 `checks/render-v002.log` 显示：780 帧用了 321.6 s，约 **2.4 帧/秒**。
首条真实任务（S11-T3）全程约 22 分钟，其中两次渲染约 11 分钟，占一半。

## 2. 一帧的时间花在哪

在同一个页面上测 30 帧，取平均：

| 环节 | 平均每帧 |
|---|---|
| `seekTo(t)` | 0.6 ms |
| 两次 requestAnimationFrame（等待重绘） | 29.8 ms |
| **`page.screenshot({type:"png"})`（现行方式）** | **382.2 ms** |
| `page.screenshot({type:"png", optimizeForSpeed:true})` | **122.1 ms** |
| 同上，加 `omitBackground`（透明母版用） | 127.4 ms |
| `page.screenshot({type:"jpeg", quality:95})` | 56.4 ms（有损，不采用） |
| `page.screenshot({type:"webp", quality:100})` | 1210.8 ms |

- **瓶颈是 Chrome 内部的 PNG 压缩**，不是动画计算。
- `optimizeForSpeed` 只把压缩换成更快的 zlib 档位。同一帧解码成 RGBA 后，与现行方式**逐像素一致**（md5 相同）。文件变大：3.08 MB，现行为 2.48 MB。

## 3. 多进程并行

用 4 个导出进程同时各渲染 120 帧，每个进程各自启动一个浏览器：

| 方式 | 每个进程用时 | 墙钟 |
|---|---|---|
| 单进程 | 49.9 s | 50.8 s |
| 4 个进程并发 | 51.0–52.3 s | 54 s |

- 4 个进程并发时，每个进程的速度几乎不变，吞吐接近线性提升到 4 倍。
- 原因同上：每帧主要在等截图的 PNG 压缩，没有吃满 CPU。

## 4. 编码不是瓶颈

把 120 张 1080×1920 PNG 用现行参数编码，用时 1.06 s，约 110 帧/秒。参数为 libx264、preset medium、crf 17、BT.709。

## 5. 其他引擎

- HyperFrames：`hyperframes render --workers` 默认 `auto`，本来就多进程。
- Remotion：自带并发渲染。
- **只有导演直写引擎（`tools/export_html_video.mjs`）是单页串行**，而第一条真实任务用的正是这个引擎。

## 6. 估算

每帧约 122 ms（截图）+ 30 ms（重绘）≈ 152 ms。按 6 个进程计算：780 帧约 20 s，加上启动约 5 s。
26 秒的片子预计从 **322 s 降到 30 s 左右**。这只是估算，以 T1 实测为准。
