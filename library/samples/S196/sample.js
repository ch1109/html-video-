/* S196 搜索显微镜：所有候选词先散排；输入词根后，命中的词移到同一条竖轴上，词根逐字对齐。
 * 0.3–1.1 秒输入；1.3–2.3 秒命中者归位、其余退场；2.4–7.4 秒镜片逐条放大；7.6 秒起给出条数。
 * 镜片里是同一幅画面放大后的样子，不是另画的一份。 */
AVSLook.sample("S196", {
  duration: 9,
  create({ root, w, h, params: p, wide, tall }) {
    const { seg, ease, clamp, lerp, rng, glyphs } = AVSLook, X = AVSDraw, c = X.canvas(root, w, h), u = Math.min(w, h) / 1080;
    const q = p.query.trim(), words = [...new Set(p.words.split(/[\n，,、]/).map((x) => x.trim()).filter(Boolean))].slice(0, 12), hits = words.filter((x) => q && x.toLowerCase().includes(q.toLowerCase())), pale = X.mix(p.bg, p.ink, 0.42), faint = X.mix(p.bg, p.ink, 0.12);
    const bar = wide ? { x: 120 * u, y: 96 * u, w: 620 * u, h: 104 * u } : { x: 72 * u, y: (tall ? 170 : 64) * u, w: w - 144 * u, h: (tall ? 120 : 100) * u };
    const lens = wide ? { x: w * 0.66, y: h * 0.5, r: 372 * u } : tall ? { x: w * 0.5, y: h * 0.565, r: 440 * u } : { x: w * 0.5, y: h * 0.585, r: 330 * u };
    const gap = (wide ? 122 : tall ? 142 : 108) * u, fs = Math.min(gap * 0.46, (tall ? 62 : 54) * u);
    const head = (s) => s.slice(0, Math.max(0, s.toLowerCase().indexOf(q.toLowerCase())));
    c.font = X.font(fs); const wide1 = (s) => c.measureText(s).width;
    // 散排：横屏占左侧和镜片周围，竖屏占搜索框以下；用固定种子轻微错落
    const cols = wide ? 3 : 2, R = rng(196), rowsN = Math.ceil(words.length / cols), area = wide ? { x: 150 * u, y: 330 * u, w: w - 300 * u, h: h - 470 * u } : { x: 100 * u, y: bar.y + bar.h + 130 * u, w: w - 200 * u, h: h - bar.y - bar.h - (tall ? 420 : 210) * u };
    const nodes = words.map((s, i) => {
      const cx = area.x + ((i % cols) + 0.5) * (area.w / cols) + (R() - 0.5) * area.w * 0.07, cy = area.y + (Math.floor(i / cols) + 0.5) * (area.h / rowsN) + (R() - 0.5) * area.h * 0.05, k = hits.indexOf(s), full = wide1(s);
      return { s, x: cx - full / 2, y: cy, k, axis: k < 0 ? 0 : lens.x - wide1(head(s)) - wide1(s.slice(head(s).length, head(s).length + q.length)) / 2, pre: head(s), hit: s.slice(head(s).length, head(s).length + q.length), i };
    });
    // 镜片够放的最长词决定放大倍数上限
    const zoom = Math.min(p.zoom, ...nodes.filter((n) => n.k >= 0).map((n) => (lens.r * 0.93) / Math.max(lens.x - n.axis, n.axis + wide1(n.s) - lens.x)));
    // 收尾时整列都要放进镜片：按每个词的外角到圆心的距离反推倍数
    const mid = (hits.length - 1) / 2, last = Math.min(zoom, ...nodes.filter((n) => n.k >= 0).map((n) => (lens.r * 0.86) / Math.hypot(Math.max(lens.x - n.axis, n.axis + wide1(n.s) - lens.x), Math.abs(n.k - mid) * gap + fs * 0.6)));
    const T0 = 2.5, T1 = 7.3, slot = (T1 - T0) / Math.max(1, hits.length);
    const focus = (t) => { if (!hits.length) return 0; let f = 0; for (let i = 1; i < hits.length; i++) f += seg(t, T0 + i * slot - Math.min(0.24, slot * 0.3), T0 + i * slot + Math.min(0.24, slot * 0.3), ease.io); return lerp(f, (hits.length - 1) / 2, seg(t, 7.35, 8.0, ease.io)); };
    function list(g, t, f, inside) {
      const typedAt = seg(t, 1.0, 1.35, ease.out);
      nodes.forEach((n) => {
        const go = seg(t, 1.35 + (n.k < 0 ? n.i * 0.03 : n.k * 0.09), 2.0 + (n.k < 0 ? n.i * 0.03 : n.k * 0.09), ease.io), a = n.k < 0 ? 1 - go : 1;
        if (a <= 0.01) return;
        const y1 = lens.y + (n.k - f) * gap, x = n.k < 0 ? n.x : lerp(n.x, n.axis, go), y = n.k < 0 ? n.y + go * 26 * u : lerp(n.y, y1, go);
        const keep = n.k >= 0 && !inside ? 1 - seg(t, 1.95, 2.2) : 1; // 镜片打开后，外面不再留半截的词
        if (y < bar.y + bar.h + 24 * u && n.k >= 0 && !inside) return;
        g.save(); g.globalAlpha = a * keep;
        g.font = X.font(fs); const pw = g.measureText(n.pre).width, hw = g.measureText(n.hit).width, on = n.k >= 0 ? typedAt : 0;
        if (on > 0) { g.fillStyle = X.rgba(p.accent, on); g.beginPath(); g.roundRect(x + pw - 5 * u, y - fs * 0.64, hw + 10 * u, fs * 1.28, 9 * u); g.fill(); }
        X.text(g, n.s, x, y, fs, n.k < 0 ? X.mix(p.ink, pale, typedAt) : p.ink, { base: "middle" });
        g.restore();
      });
    }
    return {
      facts: () => ({ query: q, hits, zoom: +zoom.toFixed(2) }),
      seek(t) {
        const f = focus(t), open = seg(t, 1.9, 2.5, ease.out5), out = lerp(1, 0.94, seg(t, 7.35, 8.0, ease.io)), r = lens.r * open * out, z = lerp(1, lerp(zoom, last, seg(t, 7.35, 8.0, ease.io)), open);
        c.fillStyle = p.bg; c.fillRect(0, 0, w, h);
        // 散排与归位阶段的词
        c.save(); if (r > 1) { c.beginPath(); c.rect(0, 0, w, h); c.arc(lens.x, lens.y, r, 0, 7); c.clip("evenodd"); } c.globalAlpha = 1; list(c, t, f, false); c.restore();
        if (r > 1 && hits.length) {
          c.save(); c.beginPath(); c.arc(lens.x, lens.y, r, 0, 7); c.fillStyle = "#ffffff"; c.fill(); c.clip();
          c.fillStyle = X.rgba(p.accent, 0.16); const hw = wide1(hits[0].slice(head(hits[0]).length, head(hits[0]).length + q.length)) * z; c.fillRect(lens.x - hw / 2 - 5 * u * z, lens.y - r, hw + 10 * u * z, 2 * r); // 词根的竖轴
          c.translate(lens.x, lens.y); c.scale(z, z); c.translate(-lens.x, -lens.y); list(c, t, f, true); c.restore();
          const rim = c.createRadialGradient(lens.x, lens.y, r * 0.8, lens.x, lens.y, r); rim.addColorStop(0, X.rgba(p.ink, 0)); rim.addColorStop(1, X.rgba(p.ink, 0.13)); c.fillStyle = rim; c.beginPath(); c.arc(lens.x, lens.y, r, 0, 7); c.fill();
          c.strokeStyle = p.ink; c.lineWidth = 15 * u; c.beginPath(); c.arc(lens.x, lens.y, r, 0, 7); c.stroke();
          c.strokeStyle = "rgba(255,255,255,.75)"; c.lineWidth = 5 * u; c.beginPath(); c.arc(lens.x, lens.y, Math.max(0, r - 24 * u), 3.5, 4.35); c.stroke();
          if (!tall || w > 0) { const a = 0.78, x1 = lens.x + Math.cos(a) * (r + 8 * u), y1 = lens.y + Math.sin(a) * (r + 8 * u), l = 190 * u * open; c.lineCap = "round"; c.strokeStyle = p.ink; c.lineWidth = 40 * u; c.beginPath(); c.moveTo(x1 + 20 * u, y1 + 20 * u); c.lineTo(x1 + Math.cos(a) * l, y1 + Math.sin(a) * l); c.stroke(); }
        }
        // 横屏左侧留一份命中目录，正在看的那条加粗标出
        if (wide && hits.length) { const top = lens.y - ((hits.length - 1) / 2) * 84 * u + 40 * u, all = seg(t, 7.35, 8.0, ease.io); hits.forEach((s, i) => { const on = seg(t, 2.2 + i * 0.07, 2.6 + i * 0.07, ease.out), now = Math.max(all, clamp(1 - Math.abs(i - f) * 1.6)), y = top + i * Math.min(84, 560 / hits.length) * u; c.save(); c.globalAlpha = on; c.fillStyle = p.accent; c.fillRect(bar.x, y - 22 * u, 8 * u, 44 * u * now); X.text(c, s, bar.x + 34 * u, y, 44 * u, X.mix(X.mix(p.bg, p.ink, 0.6), p.ink, now), { base: "middle" }); c.restore(); }); }
        // 搜索框始终在最上层
        const box = seg(t, 0.02, 0.35, ease.out), typed = glyphs(q).slice(0, Math.floor(seg(t, 0.4, 1.0, ease.lin) * glyphs(q).length + 0.001)).join(""), size = bar.h * 0.5;
        c.save(); c.globalAlpha = box; c.fillStyle = "#ffffff"; c.strokeStyle = p.ink; c.lineWidth = 5 * u; c.beginPath(); c.roundRect(bar.x, bar.y, bar.w, bar.h, bar.h / 2); c.fill(); c.stroke();
        const ix = bar.x + bar.h * 0.55, iy = bar.y + bar.h * 0.46; c.beginPath(); c.arc(ix, iy, bar.h * 0.17, 0, 7); c.moveTo(ix + bar.h * 0.125, iy + bar.h * 0.125); c.lineTo(ix + bar.h * 0.26, iy + bar.h * 0.26); c.lineWidth = 7 * u; c.lineCap = "round"; c.stroke();
        const tw = X.text(c, typed, bar.x + bar.h * 1.02, bar.y + bar.h * 0.53, size, p.ink, { base: "middle" });
        if (t < 1.4 ? (t * 1.6) % 1 < 0.6 : false) { c.fillStyle = p.ink; c.fillRect(bar.x + bar.h * 1.02 + (typed ? tw + 8 * u : 0), bar.y + bar.h * 0.25, 4 * u, bar.h * 0.5); }
        const done = hits.length ? seg(t, 7.6, 8.1, ease.out) : seg(t, 2.1, 2.6, ease.out), msg = hits.length ? `${words.length} 个词，命中 ${hits.length} 个` : "没有命中的词";
        c.globalAlpha = done; X.text(c, msg, wide || !hits.length ? bar.x + 4 * u : w / 2, wide ? bar.y + bar.h + 78 * u : hits.length ? (tall ? h - 150 * u : bar.y + bar.h + 62 * u) : lens.y, (wide ? 40 : 38) * u, p.ink, { align: wide || !hits.length ? "left" : "center" });
        c.restore();
      },
    };
  },
});
