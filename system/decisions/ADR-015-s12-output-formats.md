# ADR-015 · S12 输出格式：透明 MOV 母版与独立 HTML 作品包

- **日期**：2026-12-09
- **状态**：已实施（T0–T4、T6）；T5 部分完成：Claude 用 Apple 解码栈和 Chrome 实测，Final Cut Pro / Premiere / Safari 的界面实测**待用户**
- **前置**：规格 `specs/S12-output-formats/`；Q1–Q5 由用户「按你的建议来」确认

## 1. 决定

| 问题 | 决定 |
|---|---|
| Q1 透明成片覆盖哪些引擎 | 三个引擎（html-director、hyperframes、remotion）都支持 |
| Q2 剪辑软件和浏览器实测由谁做 | 由 Claude 实测并截图，记录注明「Claude 执行，非用户本人」；本次 computer-use 不可用，改用替代方式（§5） |
| Q3 作品包形态 | 单个 HTML 文件，双击离线可播 |
| Q4 依赖 | 允许联网安装 fontTools，锁定版本：`fonttools[woff]==4.69.1`、`brotli==1.2.1`、`zopfli==0.4.3` |
| Q5 透明 WebM | 不做 |

## 2. 透明成片

- **透明是项目属性**：`delivery.alpha`（布尔值）和 `delivery.previewBackground`（默认 #808080）。已批准的项目不能改（`ALPHA_LOCKED`）。只对透明项目在指纹里加盐，原有项目的指纹不变。
- **产物**：母版 `exports/vNNN.mov`（ProRes 4444，straight alpha），审片版 `exports/vNNN.mp4`（母版叠在预览底色上派生）。两者帧数必须一致。
- **渲染前**：`check` 抽两幕中点检查透明度，整片不透明时报 `ALPHA_OPAQUE` 并阻断，避免渲染半天才发现铺了底色。
- **终检**：追加五项，即 `alpha-spec`、`alpha-frames`、`alpha-audio`、`alpha-coverage`、`alpha-edges`；其中 `alpha-edges` 固定为待复核，必须有人看过三底联系表（棋盘格 / 纯白 / 纯黑）。
- **各引擎的透明参数**（均实测）：

| 引擎 | 母版 | 颜色标记 | 音频 |
|---|---|---|---|
| html-director | `export_html_video.mjs --alpha`：`omitBackground`，`prores_ks 4444 yuva444p10le -vendor apl0`，BT.709 矩阵 | bt709 / **sRGB** / bt709，Apple 解码精确 | PCM 48 kHz |
| hyperframes 0.10.15 | `render --format mov` | bt709 / bt709 / bt709（引擎自带） | AAC（引擎自带，FCP 和 Premiere 都能读） |
| remotion 4.0.549 | `--codec=prores --prores-profile=4444 --image-format=png --pixel-format=yuva444p10le --color-space=bt709` | bt709 / bt709 / bt709 | — |

- **颜色（T5 实测发现）**：母版没有颜色标记时，Apple 解码（Final Cut Pro 用的是同一套）会把朱红 #DF3628 显示成 #F14F2A。导演引擎改为写 sRGB 传递标记后，Apple 解码精确还原。HyperFrames 和 Remotion 的传递函数标的是 bt709，Apple 解码约为 #E33E2D，有轻微偏差，引擎不提供 sRGB 选项，不再处理。ffmpeg 解码时**不会自动采用标记里的矩阵**，所以内部解码母版一律经 `alpha.decode_rgba()` 按标记显式指定。
- **alpha 统计**：ProRes 4444 解码为 12 位，必须先 `format=rgba` 再 `alphaextract`，否则得到 256–3760 的有限范围数值。

## 3. HTML 作品包

- **与版本绑定**：`exports/vNNN.html` 登记在导出条目的 `packages[]` 里。工程改过之后（指纹不符）报 `VARIANT_STALE`。Remotion 作品报 `ENGINE_UNSUPPORTED`，建议用 MP4 或 MOV。
- **内联方式**：
  - CSS 和 JS 原样内联，保持可读；
  - 字体用 fontTools 按实际用字子集化为 WOFF2，以 data URL 写进 `@font-face`，原有的 `format(...)` 一并替换（否则整条 src 失效，退回系统字体）；
  - 图片就地内嵌，脚本运行时按路径加载的图片（序列帧等）进 `#avs-files` 图片表，由 src 垫片映射；
  - 作品读取的 JSON 进数据块，由 fetch 只读垫片返回；
  - 音频转 AAC，放在文件末尾。
- **HyperFrames** 用引擎内部的 `bundleToSingleHtml`（在 `dist/compiler-*.js` 中按导出名查找，不是公开 API；找不到时报 `HF_BUNDLER_MISSING`，升级 HyperFrames 后必须重跑作品包测试）。
- **外壳播放器**（`tools/runtime/avs_player.*`）：按窗口等比缩放，有声作品以音频时钟驱动，支持空格和方向键。导演作品如果自带播放器，作品包会在 `<head>` 最前面补上 `?export=1`，统一由外壳控制。
- **验证阈值与依据**：
  - **主判据**：与源工程同一时刻的无损截图比较，SSIM ≥ **0.99**。真实任务 6 幕全部为 1.0；S3 两个已批准导演作品修好字体问题后也是 1.0。
  - **辅助判据**：与 MP4 比较，SSIM ≥ **0.90**，只用来防版本错配。原计划直接与 MP4 比、阈值 0.97，但颗粒质感作品仅压缩损失就只有约 0.975，会误报。
  - 断网打开时零外部请求（作品包自身以外的 file:// 请求也算，以发现漏内联的动态资源）。
  - 文本里不能有本机路径。
  - 播放 0.6 秒后时间至少前进 0.3 秒。
  - 体积超过 30 MB 待复核，超过 100 MB 判失败。
- **实测体积**：真实任务 v002 为 1.23 MB；透明样例为 0.63 MB；S3-FULL-OISP（300 张序列帧）为 34.8 MB，判为待复核。

## 4. 验收样例（T4）

- `PROJECT-S12-ALPHA-SAMPLE`：10 秒透明叠加片，STYLE-002 朱红光束点亮章节标题后落下，变成人名条的主干。v002 终检没有失败项，待复核三项：人名条停留的静止段、叠加片本来就有的空帧转场、透明边缘。三底联系表上没有黑边或白边。这是 **Agent 看图后的结论，不是用户验收**。
- TASK-20261208-01 v002 作品包：验证通过，不改变 v002 待用户验收的状态。

## 5. 实测方式与局限（T5）

- computer-use 本次不可用，改用：
  1. Swift + AVFoundation 解码母版（与 FCP 同一解码栈），读取格式描述和 `alphaInfo`，合成到白底和黑底上，与 ffmpeg 结果比较；
  2. puppeteer 驱动 Chrome，用 file:// 打开作品包，真实点击、按键、拖动，核对音频时钟。
- Safari：safaridriver 要求在 Safari 设置里开启「允许远程自动化」，这是用户的设置，Claude 没有改。
- **待用户**：FCP 和 Premiere 里导入 v002 母版叠到彩色画面上看；Safari 双击打开作品包。

## 6. 顺带修复

- 分镜 cue 缺少 `name` 时，`plan` 崩溃 → 报 `CUE_INVALID`。
- `qc_explain` 词典补上 alpha 系列检查项的条目。
- 已知未修：`project.revise` 不带 sceneId 时抛 ValueError，没有返回结构化错误。

## 7. 留给用户决定

- 导演引擎的**普通 MP4** 同样没有颜色标记，RGB→YUV 用的是 BT.601 矩阵，在按 BT.709 解读的播放器里也会轻微偏色。改成与透明母版一致（BT.709 + sRGB 标记）后，所有导演项目重新渲染时颜色都会变化（更接近设计值）。这会影响已批准作品的复渲结果，所以本阶段没有改，等用户决定。

## 8. 2026-12-10 后续决定（S13，用户授权 Claude 按推荐）

- **§7 导演普通 MP4 颜色标记：改，只对新渲染生效。**
  - 改法：`tools/export_html_video.mjs` 的普通 MP4 改为与透明母版相同的写法。按 BT.709 矩阵编码，并写明 bt709 / iec61966-2-1 / bt709 标记。
  - 测试：`tests/test_alpha.py::test_director_plain_mp4_tagged_bt709_and_color_accurate`。
  - 已导出的成片文件不动。已批准项目如果复渲，颜色会变化（更接近设计值），交付说明要写明这一点。
  - 实测：ffmpeg 7.1 解码带标记的 libx264 yuv420p 时，默认就按标记处理。不带和带显式 `in_color_matrix=bt709` 都得到 `#DD3426`（设计值 `#DF3628`，差值在 4:2:0 舍入范围内），所以联系表、封面、审片帧这些内部抽帧不需要改。`alpha.decode_rgba` 显式指定矩阵的要求只针对 ProRes 透明母版。
- **HyperFrames 作品包交互定位精度**（SSIM 0.9932，`renderSeek` 为 0.99997）：记为已知局限，不修。
