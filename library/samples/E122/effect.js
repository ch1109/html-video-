/* 排名赛跑条形图。名次算法改自 HyperFrames 的 bar-chart-race（Apache-2.0，HeyGen，c2ba85df19）：每期插 10 个关键帧定名次，条的位置由名次解出，超车一定发生在数值相交那一刻。
 * 改动：中文数字单位、横竖版、行首图标、领先者变色、坐标轴随最大值平滑伸缩。
 * create({ root, x, y, w, h, periods, series: [{ name, values, icon? }], show, start, sec, unit, colors, size }) → seek(t) */
AVSLook.effect("E122", {
  create({ root, x = 0, y = 0, w, h, periods, series, show = 6, start = 0, sec = 1.2, unit = "", colors = {}, size = 40, label = 0 }) {
    const { el, clamp, lerp } = AVSLook, C = { ink: "#1f1d1b", bar: "#3b3733", hot: "#d2452b", line: "rgba(31,29,27,.16)", ...colors }, T = periods.length, K = 10, last = (T - 1) * sec;
    const n = Math.min(show, series.length), pitch = h / n, bh = pitch * .62, lw = label || Math.max(...series.map((s) => AVSLook.glyphs(s.name).length)) * size * 1.02 + (series.some((s) => s.icon) ? bh * 1.05 : 0) + size * .5, tw = w - lw - size * 3.9;
    const val = (t, s) => { const u = t / sec, i = clamp(Math.floor(u), 0, T - 2); return T < 2 ? s.values[0] : lerp(s.values[i], s.values[i + 1], clamp(u - i)); };
    const ranks = Array.from({ length: (T - 1) * K + 1 }, (_, m) => { const o = series.map((s, j) => [val(m * sec / K, s), j]).sort((a, b) => b[0] - a[0] || a[1] - b[1]), r = []; o.forEach(([, j], i) => { r[j] = i; }); return r; });
    const place = (t, j) => { const m = t / (sec / K), a = clamp(Math.floor(m), 0, Math.max(0, ranks.length - 2)), f = clamp(m - a), e = f * f * (3 - 2 * f); return lerp(ranks[a][j], (ranks[a + 1] || ranks[a])[j], e); };
    const box = el(root, { position: "absolute", left: x, top: y, width: w, height: h, overflow: "visible" }), axis = Array.from({ length: 9 }, () => { const l = el(box, { position: "absolute", left: 0, top: -size * .5, bottom: 0, width: 2, background: C.line }); return { l, s: el(l, { position: "absolute", left: 0, top: -size * .86, transform: "translateX(-50%)", fontSize: size * .56, color: C.ink, opacity: .55, whiteSpace: "nowrap" }) }; });
    const fmt = (v) => Math.round(v).toLocaleString("en-US") + unit, step = (v) => { const e = 10 ** Math.floor(Math.log10(v)), f = v / e; return e * (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10); };
    const rows = series.map((s) => {
      const r = el(box, { position: "absolute", left: 0, top: 0, width: "100%", height: pitch }), mid = { position: "absolute", top: "50%", whiteSpace: "nowrap" };
      const ic = s.icon ? el(r, { ...mid, left: lw - size * .4 - bh * .98, width: bh * .98, height: bh * .98, transform: "translateY(-50%)", background: `url("${s.icon}") center/contain no-repeat` }) : null;
      el(r, { ...mid, right: w - lw + size * .5 + (ic ? bh * 1.02 : 0), transform: "translateY(-50%)", fontSize: size, fontWeight: 900, color: C.ink }, s.name);
      return { r, bar: el(r, { position: "absolute", left: lw, top: (pitch - bh) / 2, height: bh, width: 10, borderRadius: `0 ${bh * .16}px ${bh * .16}px 0` }), num: el(r, { ...mid, left: lw + size * .34, fontSize: size, fontWeight: 900, fontVariantNumeric: "tabular-nums", color: C.ink }) };
    });
    return { end: start + last, leaderAt: (t) => { const u = clamp(t - start, 0, last); return series.map((s, j) => [val(u, s), j]).sort((a, b) => b[0] - a[0] || a[1] - b[1])[0][1]; }, periodAt: (t) => clamp(Math.floor((t - start) / sec + 1e-6), 0, T - 1),
      seek(t) {
        const g = clamp((t - start + .9) / .9), grow = 1 - (1 - g) ** 3, u = clamp(t - start, 0, last), v = series.map((s) => val(u, s)), max = Math.max(...v) * 1.02 || 1, st = step(max / 4), order = v.map((_, j) => j).sort((a, b) => v[b] - v[a] || a - b);
        axis.forEach(({ l, s }, i) => { const on = i * st <= max; l.style.opacity = on ? grow.toFixed(3) : 0; l.style.transform = `translateX(${(lw + i * st / max * tw).toFixed(2)}px)`; s.textContent = on ? fmt(i * st) : ""; });
        rows.forEach(({ r, bar, num }, j) => { const p = place(u, j), len = v[j] / max * tw * grow, lead = order[0] === j; r.style.transform = `translateY(${(p * pitch).toFixed(2)}px)`; r.style.opacity = clamp(n - p).toFixed(3); r.style.zIndex = 100 - order.indexOf(j); bar.style.width = Math.max(2, len).toFixed(2) + "px"; bar.style.background = lead ? C.hot : C.bar; num.style.transform = `translate(${len.toFixed(2)}px, -50%)`; num.style.color = lead ? C.hot : C.ink; num.textContent = fmt(v[j] * grow); });
      } };
  },
});
