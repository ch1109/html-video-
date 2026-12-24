每条交两样：一个能直接打开的 HTML 文件，和 `条目.json` 里的一条详情。上面写了“已有文字，只补示例”的，详情不用重写，照下面的格式填就行。

### HTML 必须这样写

- 一个文件写完：样式和脚本都在里面。不引用任何外部地址、字体、图片、脚本库，不联网，不存数据，不弹窗，不用 iframe。图形用 SVG、CSS 或画布自己画。
- 舞台固定 1920×1080，没有滚动条。重要内容离四边至少 90 像素。
- 必须提供 `window.DURATION`（秒数，4 到 12）和 `window.render(t)`。`render(t)` 收到第几秒，就画出那一秒的画面。
- 画面只由 `t` 决定。不用 `Math.random()`、系统时间、CSS 动画、`transition`、`setTimeout`，也不把上一帧的结果累加到下一帧。需要不规则效果时，把固定数字写成数组。先画 5 秒再画 1 秒，结果也要对。
- 自己打开看时循环播放。播放循环照抄下面这份骨架，不要改：

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>效果名称</title>
<style>
  * { box-sizing: border-box; margin: 0; }
  html, body { width: 1920px; height: 1080px; overflow: hidden; }
</style>
</head>
<body>
<!-- 画面 -->
<script>
  window.DURATION = 6;
  const clamp = (x) => Math.min(1, Math.max(0, x));
  const span = (t, from, to) => clamp((t - from) / (to - from));  // 这段时间走了多少，0 到 1
  const out = (x) => 1 - Math.pow(1 - x, 4);                      // 先快后慢，用于进场
  const inn = (x) => x * x * x;                                   // 先慢后快，用于退场
  window.render = (t) => {
    // 只根据 t 设置每样东西的位置、大小、透明度
  };
  const t0 = performance.now();
  (function loop(now) {
    if (!window.__still) { window.render(((now - t0) / 1000) % window.DURATION); requestAnimationFrame(loop); }
  })(t0);
</script>
</body>
</html>
```

连接了文件夹时，先看 `公共资料/HTML示例/标题逐行揭开.html`，那是一份合格的成品。
- 用画布时，`render(t)` 第一行先还原画笔：`ctx.setTransform(1,0,0,1,0,0); ctx.globalAlpha = 1; ctx.lineCap = 'butt'; ctx.setLineDash([]);`，再清空画面。
- 不相连的形状各自 `beginPath()`、各自 `fill()`，否则中间会多出一条线。
- 墙、地面、天空要画到画面外面，任何一秒四边都不能露出空白。

### 画面怎么才算好

- 先保证看完明白为什么要用它。照“看完要明白”那句话看成品：把名称和说明都遮住，第一次看的人能不能自己得出这句话？只看出“动了”“变好看了”不算，要改到看得出为止。
- 那句话不要写在画面上，要让动作和前后变化自己说明。
- 时间、位置和大小照“生成提示词”里写的做。它是画面说明，不是给生图工具用的。
- 同一时刻只让一样东西当主角。关键画面静止够久，字要读得完：每行不超过 14 个字，正文不小于 40 像素。
- 中文字体写成 `"PingFang SC", "Noto Sans SC", sans-serif` 或 `"Songti SC", "Noto Serif SC", serif`。
- 每个画面只用一个主色、一个强调色和两三个中性色。人和物用简洁、比例正确的图形画，要一眼认得出。
- 不要紫蓝渐变、发光描边、玻璃卡片、漂浮光点、表情符号，也不要每样东西都弹跳。
- 不要在画面里写效果名称、说明文字或“演示”字样，除非提示词里要求。

### 做完怎么检查

- 你不能运行程序，就逐段代入 `t` 检查：开头、每次变化的起止、停留时和最后一帧，算出每样东西的位置和大小，确认不重叠、不出界、不突然跳。
- 单独检查第一帧：要藏到后面才出现的东西，开头真的看不到吗？要看到的主体，有没有被前面的东西挡住？
- 照“必须看得到”逐条写“自查”：写“是”或“否”，再写是第几秒、由哪段代码做到的。没有真的看过画面，就写“按代码推算”。
- “文件”里的“生成提示词”照抄任务里的画面说明，改过的地方写改后的。“工具”写“Gemini 编写 HTML”。
- 审核方会断网打开，逐帧录成视频再看。打不开、联网、同一秒两次画面不同，会直接退回。
