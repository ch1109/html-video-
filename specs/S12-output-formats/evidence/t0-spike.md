# S12-T0 可行性试片记录（2026-12-09，Claude 执行）

试片内容：1920×1080、30 fps、3 秒、根节点不铺底；包含半透明光晕（径向渐变）、半透明衬底人名条（rgba(10,20,40,.55)）、带阴影的标题字；导演引擎和 HyperFrames 带 3 秒 440 Hz 测试音。试片文件放在会话临时目录，没有进入仓库。

## T0.2 三个引擎的透明母版

| 引擎 | 命令要点 | 视频流 | 音频流 | 抽查第 90 帧（format=rgba 后取像素） |
|---|---|---|---|---|
| html-director | `export_html_video.mjs --alpha`（本次新增：`omitBackground` + `prores_ks 4444 yuva444p10le -vendor apl0`） | prores 4444，`ap4h`，解码为 yuva444p12le | pcm_s16le 48 kHz | 衬底 (9,20,40,141)；光晕 (255,200,80,185)；角落 (0,0,0,0) |
| hyperframes 0.10.15 | `render --format mov --quality delivery`（经 `_hf.run`） | 同上 | **aac LC 48 kHz**（HyperFrames 自带，不是 PCM） | 衬底 (9,20,40,141)；光晕 (255,200,79,185)；角落 (0,0,0,0) |
| remotion 4.0.549 | `--codec=prores --prores-profile=4444 --image-format=png --pixel-format=yuva444p10le`（context7 核对 4.0.546 文档） | 同上 | （试片无声） | 衬底 (9,20,40,141)；光晕 (255,200,80,185)；角落 (0,0,0,0) |

结论：
- 三个引擎都输出 **straight alpha**：半透明像素保留原色（光晕在 185 透明度下仍是 255,200,80），不是预乘。
- 三个引擎同一画面的像素几乎一致，第 0 帧（元素未出现）全透明。
- **坑**：ProRes 4444 解码为 12 位，`alphaextract` 直接统计得到的是 256–3760 的有限范围数值，透明区域显示为 256。必须先 `format=rgba` 再 `alphaextract`，才能得到 0–255 的值。
- HyperFrames 母版的音轨是 AAC；Final Cut 和 Premiere 都能读取 MOV 里的 AAC，所以不强制转成 PCM，终检只要求有音频流且时长一致（design §2.2 相应调整）。

## T0.3 HyperFrames snapshot 是否保留透明

`snapshot --at 1.5` 输出的 PNG 是 `rgba`，角落 (0,0,0,0)、衬底 (9,20,40,140)。**保留透明**，渲染前检查可以直接用它抽帧判断 `ALPHA_OPAQUE`。

## T0.4 HyperFrames 作品能否做成离线单文件

- HyperFrames 内部有 `bundleToSingleHtml(projectDir, {runtime: "inline"})`（`dist/compiler-*.js` 导出，0.10.15 锁版本），会把运行时、子合成和小于 2 MB 的资源内联。不需要自己写子合成展开。
- 打包结果在 `file://` 下用无头 Chrome 打开：零脚本错误，`window.__playerReady === true`；`window.__player` 提供 `play / pause / seek / getTime / getDuration / renderSeek` 等方法。
- `__player.seek(1.5)` 后去背景截图，像素与 MOV 母版一致：衬底 (9,20,40,140)、光晕 (255,200,80,184)。
- 没有内联的只有字体（8.4 MB 超过 2 MB 上限）和音频，由本系统的打包步骤再内联（子集化后体积很小）。
- 结论：**hyperframes 作品包可以做**（R3.6 不降级）。播放器对 hyperframes 用 `__player` 接口，对导演引擎用 `seekTo` 加音频时钟。
- 风险：`compiler-*.js` 文件名带构建哈希，不是公开 API。封装时按导出名在 `dist/` 里查找，找不到就报错并提示 HyperFrames 版本变了；升级 HyperFrames 时要重跑作品包测试。

## T0.5 fontTools 与体积

- 安装 `fonttools[woff]` 4.69.1（附带 brotli 1.2.1、zopfli 0.4.3），装进 `.venv`，并在 `pyproject.toml` 的可选依赖 `package` 中精确锁定。
- TASK-20261208-01：作品 HTML 和 plan/*.json 共用到 392 个字符（含 ASCII 可见字符）。
  - NotoSansSC-Black 8.86 MB → WOFF2 子集 97.7 KB；Regular 8.33 MB → 96.5 KB；
  - mix.wav 26 秒 4.99 MB → AAC 128 kbps 383 KB。
  - 预计整包约 1 MB（base64 后约 1.3 MB），远低于 30 MB 的复核线。
