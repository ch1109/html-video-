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
    const fly = source.map((s, i) => el(stage, { position: "absolute", left: 0, top: 0, fontWeight: 900, fontSize: size, lineHeight: to[i].h + "px", whiteSpace: "pre", transformOrigin: "0 0", zIndex: 6, willChange: "transform" }, s.textContent));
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
