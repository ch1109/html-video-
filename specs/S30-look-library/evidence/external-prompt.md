# 视觉创作指令

## 1. 表达目标与叙事
- 作品：什么算数据
- 画幅：1920×1080，30 帧/秒
- 需求：用数据安全法第三条第一款讲清“什么算数据”：纸质表格、聊天记录、录音都算。原文必须逐字准确。约 14 秒，横屏，无口播。
- 脚本：用数据安全法第三条第一款讲清“什么算数据”：纸质表格、聊天记录、录音都算。原文必须逐字准确。约 14 秒，横屏，无口播。
- 叙事策略（来自「证据放映机」）：让观众先看见原件，再看见被取出的那一句，最后才听到解读。证据在前，观点在后。
- 叙事策略（来自「瑞士国际主义」）：用可见的秩序建立可信度，信息的主次由位置和字号决定，不靠装饰。
- 叙事策略（来自「原句牵出」）：把“这句话出自这里”做成一个看得见的动作。
- 叙事策略（来自「字义挤压」）：让关键词看起来真的被两边的力压住，再还它原样。
- 先读懂内容再套用下面的规则。继承设计原则，不复制参考画面，也不让每个镜头长得一样。

## 2. 继承的风格特征
- 主风格「证据放映机」：文件原页占主画面，边栏保留来源和页码
  - 不能丢：文件原页始终占据主画面，不缩成小图标
  - 不能丢：边栏固定保留文件名、条目和位置
  - 不能丢：原句从原位牵出，原位留下定位框
  - 不能丢：原文与解读在位置、字色上明确分开
- 只从「瑞士国际主义」借用：构图网格、字体排版。它的其他特征不要带进来。

## 3. 各维度的要求
### 0.00–1.90 秒（第 0–57 帧，不含末帧）
- 构图网格：全部元素贴齐同一套 12 栏网格（竖屏 6 栏），左右页边为短边的 6% 至 7%，栏内左对齐，不居中；用一条粗横线分隔标题与说明；画面贴边不加圆角。（来自「瑞士国际主义」；依据：AI 推断）
- 字体排版：一种无衬线字体，只用常规与最粗两档字重；最大字号至少是正文的 5 倍；字距略紧；不用斜体和描边。（来自「瑞士国际主义」；依据：AI 推断）
- 色彩：深青黑底、暖纸白、单一荧光黄；红色只用来标“解读”。（来自「证据放映机」；依据：AI 推断）
- 材质光影：纸面平整，只有一道掠过的放映光；不加做旧纹理。（来自「证据放映机」；依据：AI 推断）
- 运动规律：先移动原页到条文处停稳，再划线，再牵出。原页移动与字的移动不同时发生。（来自「证据放映机」；依据：AI 推断）
- 镜头语言：机位固定，靠原页在窗口内上移来找到条文。（来自「证据放映机」；依据：AI 推断）
- 节奏停留：找条文约 1.2 秒，划线 0.8 秒，牵出 1.5 至 2 秒，原句停读按每秒 5 字计算且不少于 2 秒。（来自「证据放映机」；依据：AI 推断）
- 声画关系：划线处可配一次轻微笔触声；牵出时不加音效，避免盖住口播。（来自「证据放映机」；依据：AI 推断）
- 叙事方式：原件 → 定位 → 原句 → 解读 → 收线。（来自「证据放映机」；依据：AI 推断）

## 4. 动作时间表
- 动效「原句牵出」，作用于 1.90–4.90 秒（第 57–147 帧，不含末帧）
  - 动作：在原文下划线后把原句复制到侧栏，原位保留定位框。约束：字符逐字核对，禁改数字。
  - 1.90–2.70 秒（第 57–81 帧）：沿原句逐行划线
  - 2.63–2.90 秒（第 79–87 帧）：原位出现定位框。触发：划线到达句末
  - 2.87–4.20 秒（第 86–126 帧）：短语纸条依次移到落点并放大。触发：定位框闭合
  - 3.77–4.90 秒（第 113–147 帧）：纸条退去，文字换成落点的字色
  - 这段时间以外的画面不得因此改变。
- 动效「字义挤压」，作用于 11.33–13.40 秒（第 340–402 帧，不含末帧）
  - 动作：两侧字向中心挤压关键词，再释放至标准字宽。约束：字宽下限75%，阅读时复原。
  - 11.33–11.80 秒（第 340–354 帧）：两侧字加速冲向中间
  - 11.80–12.03 秒（第 354–361 帧）：关键词被压到最窄。触发：两侧字碰到关键词
  - 12.03–12.40 秒（第 361–372 帧）：顶住不动
  - 12.40–12.87 秒（第 372–386 帧）：松开，回到标准字宽
  - 这段时间以外的画面不得因此改变。
- 「证据放映机」单镜参考节奏（以 9 秒为例，按实际镜长等比调整，口播停顿优先）：
  - 0.00–1.70 秒（第 0–51 帧）：放映窗打开，原页上移，条文停在窗口中上部
  - 1.07–1.80 秒（第 32–54 帧）：边栏出现条号与出处。触发：原页开始减速
  - 1.90–4.87 秒（第 57–146 帧）：执行原句牵出。触发：原页完全停稳
  - 4.23–5.23 秒（第 127–157 帧）：原页压暗，视线交给边栏。触发：最后一条短语落位
  - 5.23–7.67 秒（第 157–230 帧）：出现解读，停读
  - 7.67–8.47 秒（第 230–254 帧）：荧光退成细线，定位框留下
- 当前分镜：
  - 第 1 幕 0.00–6.60 秒（第 0–198 帧，不含末帧）：
  - 第 2 幕 6.60–11.00 秒（第 198–330 帧，不含末帧）：
  - 第 3 幕 11.00–14.00 秒（第 330–420 帧，不含末帧）：

## 5. 必须遵守与禁止
- 锁定文案：保持原样，不得改动
- 禁止：编造引文、页码或文件名
- 禁止：把解读写进原页
- 禁止：原文与解读用同一种样式
- 禁止：翻页动画替代定位
- 禁止：居中排版
- 禁止：圆角、阴影、渐变
- 禁止：同屏超过三种字号
- 禁止：改字、改数字、改标点
- 禁止：逐字乱飞
- 禁止：原文在移动后消失
- 禁止：移动途中经过其他重点文字时停留
- 动效约束：字符逐字核对，禁改数字
- 禁止：字宽低于 75%
- 禁止：停下后仍保持变形
- 禁止：上下方向同时压扁
- 动效约束：字宽下限75%，阅读时复原
- 用户补充：原文和解读必须一眼分得开
- 不编造引文、数据、出处和品牌。没有依据的内容标明“示意”。

## 6. 可以自主发挥
- 放映窗的打开方式
- 原页中非重点段落的取舍
- 收尾后与下一镜的衔接物
- 网格线出现的先后
- 图片的裁切位置
- 纸条的投影与边缘
- 短语间隔随口播重音微调
- 倾斜角度
- 回摆幅度
- 可按内容调整：横屏左右分区，竖屏改为上下分区
- 可按内容调整：原页可用扫描件或重排页，重排页须标明
- 可按内容调整：一镜只牵出一句；多句拆成多镜
- 可按内容调整：底色、荧光色可随项目配色替换，保持深底托浅纸
- 可按内容调整：栏数随画幅调整，横屏 12 栏，竖屏 6 栏
- 可按内容调整：网格线可以可见也可以隐藏
- 可按内容调整：图片贴齐栏边，不加圆角
- 可按内容调整：短语按落点换行切分
- 可按内容调整：纸条颜色跟随项目的强调色
- 可按内容调整：落点可在右侧、下方或另一画面
- 可按内容调整：关键词 1 到 2 字
- 可按内容调整：冲入距离随画幅调整
- 没有指定的维度由你决定：转场衔接

## 7. 实现参考与降级
- 「证据放映机」可用技术：Revideo、Konva.js（候选，按环境选依赖最少的）
- 「证据放映机」已有可运行实现，用到：DOM、CSS transform。画面只由时间决定，可逐帧导出。
- 做不到的：没有原件时只能使用标明“解读”的摘要，不能展示引文
- 做不到的：扫描件需要人工给出原句所在坐标
- 「瑞士国际主义」可用技术：CSS（候选，按环境选依赖最少的）
- 做不到的：字数很多的长句会破坏大字号对比，需先提炼主词
- 「原句牵出」可用技术：Revideo、Konva.js（候选，按环境选依赖最少的）
- 「原句牵出」已有可运行实现，用到：DOM、CSS transform。画面只由时间决定，可逐帧导出。
- 做不到的：原句超过 90 字时一镜放不下
- 做不到的：需要知道原句每个字的位置；图片扫描件须先标注坐标
- 做不到的：目标区间短于 2 秒时不建议使用
- 「字义挤压」可用技术：GSAP、GSAP SplitText、CSS 可变字体（候选，按环境选依赖最少的）
- 「字义挤压」已有可运行实现，用到：DOM、CSS transform。画面只由时间决定，可逐帧导出。
- 做不到的：整句须排在一行
- 某项做不到时，保留动作的先后和因果，用位移、裁切或硬切代替，并说明换了什么。

## 8. 验收标准
可以直接核对：
- [ ] 牵出的字与原文逐字相同
- [ ] 文件名与条目在原句停读期间可见
- [ ] 画面标明是否为扫描件
- [ ] 原句停读不少于 2 秒
- [ ] 主要元素左边缘落在栏线上
- [ ] 同屏字号不超过三档
- [ ] 副本文字与原文逐字相同
- [ ] 动作结束后原文与定位框仍在
- [ ] 移动途中没有短语重叠
- [ ] 最窄处不低于标准字宽的 75%
- [ ] 结束时缩放为 1
- [ ] 跳到任意一帧，画面与顺序播放时相同
- [ ] 文字没有被裁切或重叠
- [ ] 动效区间以外的画面没有变化
需要人看片判断：
- [ ] 观众能否分清哪句是原文、哪句是解读
- [ ] 原句移动时视线是否跟得上
- [ ] 去掉颜色后主次是否仍然清楚
- [ ] 是否一眼看出两处是同一句话
- [ ] 看起来是被压住，而不是自己缩小

## 9. 动效参考代码
依赖的小工具（缓动、取位置）见末尾运行时。可改写到你的框架里，保留动作顺序和时间比例。
### 原句牵出
```js
/* E024 原句牵出：在原文下划线后把原句逐字复制到侧栏，原位保留定位框。
 * create({stage, source: 原句逐字 span 数组, target: 侧栏容器(已定宽高与字色), color, mark, size})
 * 复制的字就是最终的字，逐字取自原文节点，不另写一遍，因此不会改字改数。 */
AVSLook.effect("E024", {
  duration: 3,
  create({ stage, source, target, mark = "#F5C542", maxSize = 64, minSize = 30, height = null }) {
    const { el, set, seg, ease, lerp, rect, fit } = AVSLook;
    const from = source.map(rect);
    const text = source.map((s) => s.textContent).join("");
    // 侧栏先排好版量位置，再让飞行的字落到同一处
    const ghost = el(target, { visibility: "hidden", fontWeight: 900, lineHeight: 1.42, wordBreak: "break-all" });
    const slots = AVSLook.spans(ghost, text);
    const size = fit(ghost, target.clientWidth, height || target.clientHeight, maxSize, minSize);
    const to = slots.map(rect);
    // 同一行的字合成一段线
    const lines = [];
    from.forEach((r, i) => {
      const last = lines[lines.length - 1];
      if (last && Math.abs(last.y - r.y) < r.h * 0.5) { last.x2 = r.x + r.w; last.to = i; } else lines.push({ x: r.x, x2: r.x + r.w, y: r.y, h: r.h, from: i, to: i });
    });
    const under = lines.map((l) => el(stage, { position: "absolute", left: l.x, top: l.y + l.h * 0.62, width: l.x2 - l.x, height: l.h * 0.34, background: mark, transformOrigin: "0 50%", mixBlendMode: "multiply", zIndex: 4 }));
    const frames = lines.map((l) => el(stage, { position: "absolute", left: l.x - 6, top: l.y - 2, width: l.x2 - l.x + 12, height: l.h + 6, border: `2px solid ${mark}`, zIndex: 5 }));
    const srcSize = parseFloat(getComputedStyle(source[0]).fontSize);
    const ink = getComputedStyle(source[0]).color, out = getComputedStyle(target).color;
    const fly = source.map((s, i) => el(stage, { position: "absolute", left: 0, top: 0, fontWeight: 900, fontSize: size, lineHeight: to[i].h + "px", whiteSpace: "pre", transformOrigin: "0 0", zIndex: 6 }, s.textContent));
    // 按「落点行 × 原文行」分成短语，每条短语是一张荧光纸条：飞行途中整句可读，字不会互相穿过
    const rows = [], groups = [];
    to.forEach((r, i) => {
      let y = rows.findIndex((v) => Math.abs(v - r.y) < r.h * 0.5);
      if (y < 0) y = rows.push(r.y) - 1;
      const line = lines.findIndex((l) => i >= l.from && i <= l.to), g = groups[groups.length - 1];
      if (g && g.row === y && g.line === line) g.to = i; else groups.push({ row: y, line, from: i, to: i });
    });
    const gap = Math.min(0.42, 1.0 / Math.max(1, rows.length - 1));
    const span = (r, g) => ({ x: r[g.from].x, y: r[g.from].y, w: r[g.to].x + r[g.to].w - r[g.from].x, h: r[g.from].h });
    for (const g of groups) {
      g.a = span(from, g); g.b = span(to, g);
      g.strip = el(stage, { position: "absolute", left: 0, top: 0, background: mark, zIndex: 5, boxShadow: "0 10px 26px rgba(0,0,0,.22)" });
      for (let i = g.from; i <= g.to; i++) fly[i]._g = g;
    }
    return {
      duration: 3, size, text,
      seek(t) {
        const total = lines.reduce((s, l) => s + (l.x2 - l.x), 0);
        let walked = 0;
        const pen = seg(t, 0, 0.8, ease.sine) * total;
        lines.forEach((l, i) => {
          const w = l.x2 - l.x;
          under[i].style.transform = `scaleX(${AVSLook.clamp((pen - walked) / w)})`;
          walked += w;
          set(frames[i], { opacity: seg(t, 0.75, 1.0, ease.out) });
        });
        for (const g of groups) {
          const at = 0.95 + g.row * gap;
          g.k = seg(t, at, at + 0.95, ease.io); g.land = seg(t, at + 0.9, at + 1.2, ease.out);
          g.arc = Math.sin(Math.PI * g.k) * -26;
          const hh = lerp(g.a.h, g.b.h, g.k);
          set(g.strip, { visibility: g.k > 0 && g.land < 1 ? "visible" : "hidden", width: lerp(g.a.w, g.b.w, g.k) + "px", height: hh * 0.86 + "px",
            transform: `translate(${lerp(g.a.x, g.b.x, g.k)}px,${lerp(g.a.y, g.b.y, g.k) + g.arc + hh * 0.07}px)`, clipPath: `inset(${100 * g.land}% 0 0 0)` });
        }
        fly.forEach((f, i) => {
          const g = f._g, k = g.k;
          set(f, { visibility: k > 0 ? "visible" : "hidden", color: g.land > 0.3 ? out : ink,
            transform: `translate(${lerp(from[i].x, to[i].x, k)}px,${lerp(from[i].y, to[i].y, k) + g.arc}px) scale(${lerp(srcSize / size, 1, k)})` });
        });
      },
      /** 收线：荧光退成细线，定位框留下。k 为 0 到 1。 */
      settle(k) { under.forEach((u) => { u.style.opacity = 1 - 0.55 * k; u.style.clipPath = `inset(${70 * k}% 0 0 0)`; }); },
      copied: () => fly.map((f) => f.textContent).join(""),
    };
  },
});
```
### 字义挤压
```js
/* E001 字义挤压：两侧字向中心压住关键词，关键词变窄，再一起松开回到标准字宽。
 * create({left: [节点], key: 节点, right: [节点], travel, min}) → {seek(t), width(t)}
 * 三组节点须已经按标准字宽排好在同一行；这里只加位移和横向缩放，停下时全部归零。字宽下限 0.75，不可调低。 */
AVSLook.effect("E001", {
  duration: 1.8,
  create({ left, key, right, travel = 400, min = 0.75 }) {
    const { seg, ease, lerp, set } = AVSLook;
    min = Math.max(0.75, min);
    const kw = key.getBoundingClientRect().width;
    // 0–0.42 冲入；0.42–0.62 压到最窄；0.62–0.92 顶住；0.92–1.35 松开并轻微回摆
    const width = (t) => {
      if (t < 0.42) return 1;
      if (t < 0.92) return lerp(1, min, seg(t, 0.42, 0.62, ease.out));
      return lerp(min, 1, seg(t, 0.92, 1.35, ease.back));
    };
    key.style.transformOrigin = "50% 60%";
    return {
      width,
      seek(t) {
        const s = Math.min(1.04, width(t)), gap = (kw * (1 - s)) / 2;
        const come = (1 - seg(t, 0, 0.42, ease.in)) * travel;
        set(key, { transform: `scaleX(${s})` });
        const shear = seg(t, 0.1, 0.42) * (1 - seg(t, 0.42, 0.7, ease.out)) * 7;
        left.forEach((n) => set(n, { transform: `translateX(${gap - come}px) skewX(${-shear}deg)` }));
        right.forEach((n) => set(n, { transform: `translateX(${come - gap}px) skewX(${shear}deg)` }));
      },
    };
  },
});
```
### 运行时
```js
/* 样片运行时。画面只由 seek(t) 决定，预览与导出运行同一份代码。
 * 样片：AVSLook.sample(id, {duration, create(ctx) -> {seek(t), destroy?, facts?}})
 * 动效：AVSLook.effect(id, {duration, create(opts) -> {seek(t)}})，t 为动效自身的秒数，可单独取用。
 */
(() => {
  "use strict";
  const samples = {}, effects = {};
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, k) => a + (b - a) * k;
  const ease = {
    lin: (x) => x, in: (x) => x ** 3, out: (x) => 1 - (1 - x) ** 3, out5: (x) => 1 - (1 - x) ** 5,
    io: (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2),
    sine: (x) => 0.5 - Math.cos(Math.PI * x) / 2,
    back: (x) => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2,
  };
  /** t 在 [a, b] 内的进度，套缓动。 */
  const seg = (t, a, b, fn = ease.io) => fn(clamp((t - a) / (b - a)));
  const rng = (seed) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  function el(parent, css = {}, text = null, tag = "div") {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(css)) n.style[k] = typeof v === "number" && !["opacity", "zIndex", "fontWeight", "lineHeight", "flex", "order"].includes(k) ? v + "px" : v;
    if (text !== null) n.textContent = text;
    if (parent) parent.appendChild(n);
    return n;
  }
  const set = (n, css) => { for (const k in css) n.style[k] = css[k]; };
  /** 逐字包成 span，便于取每个字的真实位置。按字素切分，不拆开表情。 */
  const glyphs = (s) => (window.Intl && Intl.Segmenter ? [...new Intl.Segmenter("zh", { granularity: "grapheme" }).segment(s)].map((x) => x.segment) : [...s]);
  function spans(node, text) {
    return glyphs(text).map((c) => {
      const s = document.createElement("span");
      s.textContent = c;
      node.appendChild(s);
      return s;
    });
  }
  /** 把字号缩到放得下为止；放不下最小字号时记为溢出，由检查报告。 */
  const overflow = [];
  function fit(node, w, h, max, min = 24) {
    let size = max;
    node.style.fontSize = size + "px";
    while (size > min && (node.scrollWidth > w + 1 || node.offsetHeight > h + 1)) {
      size = Math.max(min, Math.floor(size * 0.95));
      node.style.fontSize = size + "px";
    }
    if (node.scrollWidth > w + 1 || node.offsetHeight > h + 1) overflow.push(node.textContent.slice(0, 20));
    return size;
  }
  /** 相对舞台的矩形。舞台自身不带变换，创建时量一次即可。 */
  const rect = (n) => { const r = n.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };

  window.AVSLook = {
    sample: (id, d) => { samples[id] = d; }, effect: (id, d) => { effects[id] = d; }, effects, samples,
    clamp, lerp, ease, seg, rng, el, set, spans, glyphs, fit, rect, overflow,
  };

  async function boot() {
    const cfg = JSON.parse(document.getElementById("look-config").textContent);
    const root = document.getElementById("stage");
    const say = (m) => { if (window.parent !== window) window.parent.postMessage(m, "*"); };
    window.addEventListener("error", (e) => say({ avs: "error", message: String(e.message).slice(0, 300) }));
    try {
      await Promise.all([400, 900].map((w) => document.fonts.load(`${w} 40px "Noto Sans SC"`, "字Aa1")));
      const d = samples[cfg.id];
      if (!d) throw new Error("没有找到样片 " + cfg.id);
      const s = await d.create({ root, w: cfg.width, h: cfg.height, fps: cfg.fps, params: cfg.params, asset: (p) => cfg.assetBase + p,
        wide: cfg.width > cfg.height * 1.15, tall: cfg.height > cfg.width * 1.15 });
      const native = s.duration || d.duration, total = cfg.duration || native;
      const seek = (t) => s.seek(clamp(t, 0, total) * native / total);
      window.seekTo = seek;
      seek(0);
      window.__facts = () => ({ ...(s.facts ? s.facts() : {}), overflow });
      window.addEventListener("message", (e) => {
        const m = e.data;
        if (!m || e.source !== window.parent) return;
        if (m.avs === "seek" && Number.isFinite(m.t)) { seek(m.t); if (m.ack) requestAnimationFrame(() => say({ avs: "painted", t: m.t })); }
        if (m.avs === "destroy") { s.destroy?.(); root.replaceChildren(); window.seekTo = () => {}; }
      });
      window.__ready = true;
      say({ avs: "ready", duration: total, facts: window.__facts() });
    } catch (e) {
      say({ avs: "error", message: String(e.message || e).slice(0, 300) });
      throw e;
    }
  }
  if (!document.getElementById("look-config")) return; // 嵌进作品时由作品自己驱动
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
```