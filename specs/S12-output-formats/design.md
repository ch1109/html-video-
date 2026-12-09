# S12 输出格式补齐 — 设计（design.md）

> 状态：**已确认（2026-12-09，Q1–Q5 按建议）**（见 `requirements.md` §5）

## 1. 总体思路

- **透明是项目属性，不是导出时的选项**。透明成片要从创作阶段就按透明设计（不铺底色、对比度按任意背景设计），事后给不透明工程补透明没有意义。所以用 `delivery.alpha` 声明，渲染时由母版派生审片版。
- **作品包是版本的派生物**。它不改变画面内容，只换一种封装，所以按版本导出，并且要求与该版本的工程指纹一致。
- 新功能都登记进操作注册表（`tools/ops_registry.py`），CLI、MCP、工作台共用同一套接口；对等性测试会自动覆盖。

## 2. 透明项目与透明成片

### 2.1 项目字段

```json
"delivery": {"width": 1920, "height": 1080, "fps": 30, "audio": "optional",
             "format": "mp4", "alpha": true, "previewBackground": "#808080"}
```

- `alpha` 默认为 false，原有项目不受影响。
- `previewBackground` 是审片版的底色，默认中灰；只影响 MP4，不影响母版。
- `project.update_meta` 接受 `alpha`、`previewBackground`。已批准的项目拒绝修改；`implemented` 之后修改会让检查报告失效（指纹包含 `delivery.alpha`），必须重新检查。

### 2.2 各引擎的渲染路径

母版统一规格：ProRes 4444，`yuva444p10le`（解码显示为 yuva444p12le）。音频：导演引擎写 PCM s16le 48 kHz；HyperFrames 自带 AAC，剪辑软件都能读，不再转码（T0 实测，见 `evidence/t0-spike.md`）。

| 引擎 | 透明母版 | 需要改动 |
|---|---|---|
| hyperframes | `_hf.run(["render", "--format", "mov", "--quality", q, "-o", "../exports/vNNN.mov"])` | `engines/hyperframes.render` 按 `alpha` 选择格式；T0 核实根节点不铺底时输出确实透明，以及音频编码 |
| html-director | `export_html_video.mjs --alpha`：`page.screenshot({omitBackground: true, type: "png"})`，ffmpeg 用 `prores_ks -profile:v 4444 -pix_fmt yuva444p10le` | 导出器新增 `--alpha` 分支；默认路径（libx264）不变 |
| remotion | `--codec=prores --prores-profile=4444 --image-format=png --pixel-format=yuva444p10le` | `engines/remotion.render` 按 `alpha` 追加参数；实现前用 context7 核对 4.0.549 的参数名 |

审片版由母版派生，三个引擎共用一段代码（`tools/alpha.py`）：

```
ffmpeg -f lavfi -i color=c=<previewBackground>:s=WxH:r=fps -i vNNN.mov \
  -filter_complex "[0][1:v]overlay=shortest=1:format=auto" -map 1:a? \
  -c:v libx264 -pix_fmt yuv420p -crf 17 -c:a aac vNNN.mp4
```

导出条目新增字段（旧条目没有这个字段，读取方都按可选处理）：

```json
{"version": "v003", "path": "exports/v003.mp4", "sha256": "…",
 "alphaMaster": {"path": "exports/v003.mov", "sha256": "…", "codec": "prores", "profile": "4444",
                 "pixFmt": "yuva444p10le"},
 "packages": [{"kind": "html", "path": "exports/v003.html", "sha256": "…", "bytes": 4123456,
               "builtAt": "…", "fingerprint": "…", "verify": {"ssimMin": 0.987, "requests": 0}}]}
```

### 2.3 渲染前检查（R1.3、R1.4）

- **ALPHA_OPAQUE 阻断**：渲染前按分镜每幕中点抽帧，各引擎都用去背景截图（导演引擎用导出器 `--snapshots --alpha`，hyperframes 用 `snapshot --at`（T0 实测保留透明），remotion 用 `still --image-format=png`）。所有抽查帧的 alpha 最小值都高于 250 时阻断。
- **对比度**：只有 hyperframes 引擎有对比度检查。透明项目在临时副本的 index.html 里注入预览底色（默认中灰）后再跑 `hyperframes check`，原工程不动；报告的 contrast 项注明「近似值，实际取决于叠放画面」。导演和 remotion 引擎没有对比度检查，靠三底联系表人工看。
- 指纹函数（`_fingerprint`）把 `delivery.alpha` 和 `previewBackground` 纳入计算。

### 2.4 成片终检（R2.3、R2.4）

`check_output.inspect` 发现导出条目有 `alphaMaster` 时追加以下检查（`tools/alpha.py` 提供实现）：

| 检查项 | 方法 | 判定 |
|---|---|---|
| `alpha-spec` | ffprobe：`codec_name=prores`、档位含 4444、`pix_fmt` 以 `yuva` 开头、宽高和帧率与 `delivery` 一致 | 任一不符即 fail |
| `alpha-frames` | `-count_frames` 数母版帧数，与审片版对比 | 不相等即 fail |
| `alpha-audio` | 项目需要音频时，母版有音频流，且时长与审片版相差不超过 1 帧 | fail / not-applicable |
| `alpha-coverage` | 抽查帧用 `alphaextract,signalstats` 取 alpha 的最小值、最大值、平均值 | 全部帧最小值 > 250 → `ALPHA_OPAQUE` fail；全部帧最大值 < 5 → `ALPHA_EMPTY` fail；否则 pass，并附每帧数值 |
| `alpha-edges` | 生成三底联系表 `checks/alpha-sheet-vNNN.png`（棋盘格、纯白、纯黑各一行） | 恒为 `needs-review`，由 Agent 看图后在交付说明里写结论 |

审片版的 `blank-run`（空帧）检查改用 `previewBackground` 的亮度作为底色基准，否则会把透明区域误判成空帧。

### 2.5 交付与工作台

- `deliver.build_delivery_bundle`：存在 `alphaMaster` 时把母版放进「成片」目录，「可编辑边界」里注明「母版为 ProRes 4444 straight alpha」；作品包同样放入。
- 工作台审片页：版本信息里增加「透明母版（.mov）」「HTML 作品」两个下载链接，以及三底联系表缩略图。只读展示，不新增交互。

## 3. 独立 HTML 作品包

### 3.1 结构（单文件）

```html
<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<!-- 作品包说明：版本、生成时间、可编辑边界（R3.4）-->
<title>作品标题 · v002</title>
<style>/* 播放器外壳样式（命名空间 .avs-player，不污染作品）*/</style>
<style>/* 作品 CSS 原样，@font-face 的 src 改写为 avs-asset:NotoSansSC-Black */</style>
</head><body>
<div class="avs-player"> 舞台（作品 DOM 原样）+ 控制条 </div>
<script>/* GSAP 3.15.0（含许可声明注释）*/</script>
<script>/* 作品 JS 原样 */</script>
<script>/* 播放器：缩放、时钟、控件、键盘 */</script>
<script type="application/json" id="avs-assets">{ "NotoSansSC-Black": "data:font/woff2;base64,…", "audio": "data:audio/mp4;base64,…" }</script>
<script>/* 引导：读取 avs-assets → 用 Blob URL 注册字体和音频 → 等 __ready → 显示首帧 */</script>
</body></html>
```

- **资源内嵌**（实现时调整，见 ADR-015）：
  - 字体用 fontTools 按作品实际用到的字子集化成 WOFF2，以 data URL 就地写进 `@font-face`（同时替换原有的 `format(...)`，否则整条 src 失效）。不再用「末尾数据块 + 引导脚本注册字体」的方案：作品脚本在解析时同步执行，引导脚本来不及先注册字体。
  - 图片以 data URL 就地内嵌；脚本运行时按路径加载的图片（如模板字符串拼出的序列帧）放进 `<head>` 的 `#avs-files` 图片表，由 `src` 垫片替换。
  - 音频转成 AAC 128 kbps 放在文件末尾的播放器里；作品自带的 `<audio>` 去掉 src，避免两路声音。
  - 作品的 CSS 和 JS 原样内联，保持可读。
- **作品读取的 JSON**（例如 `fetch("plan/audio-timestamps.json")`）在双击打开时会被浏览器拦下。打包时把作品用到的 JSON 内嵌进 `<head>` 的数据块，并给 `fetch` 加一层只读垫片：只返回数据块里登记过的路径，其他请求一律拒绝。
- **导出模式**：导演作品按 director-craft §5 自带播放器、`?export=1` 时隐藏。作品包在 `<head>` 最前面用 `history.replaceState` 补上 `export=1`（Chrome 实测 file:// 下可行），统一由外壳播放器控制。
- **路径改写**：只改写资源引用（`src`、`href`、CSS 的 `url()`），改写表写进说明注释，可追溯。

### 3.2 播放器

- 舞台保持原始宽高，用 `transform: scale()` 按窗口等比缩放，居中显示，四周黑边。
- 时钟：有音频时以 `audio.currentTime` 为准，每帧调用 `window.seekTo(t)`；没有音频时用 `performance.now()`。确定性规则（`_HTML_NONDET`）只扫描作品源码，不扫描播放器。
- 控件：播放 / 暂停、进度条（拖动时调用 seekTo 并同步音频）、当前时间与总时长、全屏；空格键播放和暂停，左右方向键各跳 1 秒。播完停在最后一帧。
- 打开时先 `seekTo(0)` 显示首帧和居中的播放按钮（R3.3）。

### 3.3 各引擎

- **html-director**：直接使用 `output_video.html`。
- **hyperframes**：调用 HyperFrames 自带的 `bundleToSingleHtml`（运行时与子合成内联，T0 实测可离线播放），再按上面的规则内联字体和音频；播放器经 `window.__player.seek` 定位。
- **remotion**：`ENGINE_UNSUPPORTED`，`nextAction` 建议使用 MP4 或 MOV。

### 3.4 验证（R4.1）

`tools/html_package.py verify`：

1. 无头 Chrome 打开 `file://…/vNNN.html`，开启请求拦截：除作品包自身和 `data:`、`blob:`、`about:` 外，任何请求都记为违规（包括 file:// 下的其他文件，能发现漏内联的动态资源）。
2. 等播放器就绪，在分镜各幕中点（取整到帧）定位并截图。
3. **主判据**：与源工程同一时刻的无损截图比较 SSIM，不低于 **0.99**（取法与成片一致：透明项目去背景后铺预览底色）。真实任务实测 6 幕全部为 1.0。**辅助判据**：与同版本 MP4 对应帧比较，不低于 **0.90**，只用来发现版本错配。原计划直接与 MP4 比较、阈值 0.97，但颗粒质感的作品只因压缩就只有约 0.975，会误报。
4. 播放器开始播放 0.6 秒后，时间要前进至少 0.3 秒。
5. 扫描文件文本：出现 `/Users/`、本机用户目录或带具体路径的 `file:///…` 判失败（运行时报错文案里单独的 `file://` 不算）。其他 `http(s)://` 网址只记录在报告里（库代码和注释里常有），是否真的外连以第 1 步的请求拦截为准。
6. 体积超过 30 MB 给 `needs-review`，超过 100 MB 判 fail。

结果写入导出条目的 `packages[].verify` 和 `checks/html-package-vNNN.json`。

## 4. 操作接口

| 操作 | 级别 | 说明 |
|---|---|---|
| `project.update_meta`（扩展） | project | 新增 `alpha`、`previewBackground` |
| `project.render`（行为扩展） | project | 透明项目同时产出母版和审片版，终检追加 alpha 检查 |
| `project.export_html_package` | project（长任务，返回 jobId） | 参数 `{projectId, version}`；构建、验证，然后登记到导出条目 |
| `project.alpha_sheet` | project | 参数 `{projectId, version}`；重新生成三底联系表（终检已自动生成，这个操作用于单独查看） |

错误码：`ENGINE_UNSUPPORTED`、`VARIANT_STALE`（工程指纹与版本不一致）、`VERSION_NOT_FOUND`、`ALPHA_OPAQUE`、`ALPHA_EMPTY`、`PACKAGE_VERIFY_FAILED`（附失败时刻和 SSIM 值）。每个错误都带 `nextAction`。

## 5. 风险与预案

| 风险 | 预案 |
|---|---|
| 剪辑软件把 ProRes 4444 的 alpha 当成预乘处理，出现暗边 | Chrome 截图得到的是 straight alpha；实测发现暗边时，试 ffmpeg 的 `alpha_mode` 元数据，或改为预乘输出，并把结论写进 ADR 和上下文包 |
| （T5 实测发现）母版没有颜色标记，Apple 解码偏色（朱红 #DF3628 显示为 #F14F2A） | 已处理：导演导出器按 BT.709 矩阵编码，并写入 bt709 / sRGB / bt709 标记；Remotion 加 `--color-space=bt709`；ffmpeg 解码母版时按标记显式指定矩阵（`alpha.decode_rgba`）。详见 evidence/t5-software.md |
| HyperFrames 的 `snapshot` 或渲染在根节点透明时仍铺黑底 | T0 先实测；不行就对 hyperframes 改用导出器截帧，或标为暂不支持 |
| 子集化后，用户在作品包里改文字时缺字 | 说明注释写清楚；作品包另附一个「完整字体」选项（`fullFonts: true`），体积会大很多 |
| Safari 对 AAC、`history.replaceState`（file://）的支持有差异 | T5 在 Safari 实测；replaceState 失败时作品自带控件会和外壳并存，不影响播放 |
| 子合成里有相互依赖的运行时脚本，展开内联后行为改变 | SSIM 比对兜底；不通过就不交付这个包 |

## 6. 测试

- **单元测试**：
  - 用 ffmpeg lavfi 合成三种 ProRes 4444 短片（半透明、全不透明、全透明），覆盖 `alpha-coverage` 的三种判定；
  - 审片版派生的帧数与底色；
  - 作品包的路径改写、fetch 垫片白名单、隐私扫描（构造包含 `/Users/` 的样例，应判失败）；
  - 指纹包含 `alpha` 字段。
- **集成测试**：`projects/ZZ-PYTEST-S12-*` 临时项目各跑一遍导演引擎的透明渲染和作品包导出，用完清理。
- **回归**：pytest、`scripts/min_regression.py`、`scripts/validate_recipes.py`、`node tests/e2e_workbench.mjs`。e2e 增加一个断言：审片页上有母版下载链接。
- **对等性测试**：新操作自动纳入，不需要单独写。
