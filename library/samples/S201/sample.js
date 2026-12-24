/* S201 排名赛道：所有色条共用左侧起跑线，长度只由数值决定；两条数值相等的那一刻开始换位。
 * 0.1–1.0 秒刻度与起始值就位；1.2–5.8 秒赛跑；6 秒起停住，领先者留下标记。 */
AVSLook.sample("S201", {
  duration: 8,
  create({ root, w, h, params: p, wide, tall }) {
    const { seg, ease, clamp, lerp } = AVSLook, X = AVSDraw, c = X.canvas(root, w, h), u = Math.min(w, h) / 1080;
    const COL = ["#ff5a4a", "#ffc23a", "#4a9aff", "#3fc98a", "#a87af0", "#ff8f3c", "#4fd0d8"], A = 1.2, B = 5.8;
    const rows = p.rows.split("\n").map((l) => l.split(/[，,\t]/).map((x) => x.trim())).filter((r) => r.length >= 3 && r[0] && Number.isFinite(+r[1]) && Number.isFinite(+r[2]) && r[1] !== "" && r[2] !== "" && +r[1] >= 0 && +r[2] >= 0).slice(0, 7).map((r, i) => ({ name: r[0].slice(0, 10), a: +r[1], b: +r[2], i, col: COL[i] }));
    if (rows.length < 2) throw new Error("数据至少要两行，每行写：名称，起始，结束");
    const dark = X.luma(p.bg) < 0.35, ink = dark ? "#f4f6fa" : "#171a21", soft = X.mix(p.bg, ink, 0.68), rule = X.mix(p.bg, ink, 0.15), dec = Math.max(...rows.flatMap((r) => [r.a, r.b]).map((v) => (String(v).split(".")[1] || "").length));
    const say = (v) => v.toLocaleString("en-US", { minimumFractionDigits: Math.min(dec, 2), maximumFractionDigits: Math.min(dec, 2) });
    // 刻度取整：最大值落在满刻度的八成到十成
    const top = Math.max(...rows.flatMap((r) => [r.a, r.b])) || 1, raw = top / 4, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 1.25, 2, 2.5, 5, 10].find((k) => k * mag >= raw) * mag, max = step * 4;
    // 两条在哪一刻相等：按同一进度插值，可直接解出
    const prog = (t) => ease.sine(clamp((t - A) / (B - A))), when = (q) => A + (B - A) * Math.acos(1 - 2 * q) / Math.PI;
    const above = (i, j, t) => { // j 压在 i 上面的程度，0–1
      const x = rows[j], y = rows[i], d0 = x.a - y.a, d1 = x.b - y.b, s0 = d0 ? d0 > 0 : j < i, s1 = d1 ? d1 > 0 : s0;
      if (s0 === s1) return s0 ? 1 : 0;
      const at = when(clamp(d0 / (d0 - d1))), k = seg(t, at, at + p.swap, ease.io);
      return s1 ? k : 1 - k;
    };
    const n = rows.length, m = wide ? 96 * u : 72 * u;
    const topY = wide ? 236 * u : tall ? 400 * u : 214 * u, bottom = h - (tall ? 250 : 112) * u, lane = (bottom - topY) / n;
    const stack = !wide, nameSize = Math.min(lane * (stack ? 0.27 : 0.36), (wide ? 46 : 50) * u);
    const nameW = wide ? Math.max(...rows.map((r) => { c.font = X.font(nameSize); return c.measureText(r.name).width; })) : 0;
    c.font = X.font(nameSize * 1.12); const valW = Math.max(...rows.map((r) => c.measureText(say(r.b) + p.unit).width)) + 30 * u;
    const x0 = wide ? m + Math.min(nameW, w * 0.2) + 34 * u : m, span = w - m - valW - x0, X0 = (v) => x0 + (v / max) * span;
    const barH = lane * (stack ? 0.44 : 0.66), titleSize = X.fit(c, p.title, w - 2 * m, (wide ? 68 : 80) * u, 30 * u);
    return {
      facts: () => ({ rows: n, axisMax: max }),
      seek(t) {
        const k = prog(t), val = (r) => lerp(r.a, r.b, k), on = seg(t, 0.1, 0.8, ease.out), grow = seg(t, 0.3, 1.05, ease.io), end = seg(t, 5.95, 6.45, ease.out);
        c.fillStyle = p.bg; c.fillRect(0, 0, w, h);
        c.save(); c.globalAlpha = on; X.text(c, p.title, m, (wide ? 118 : tall ? 210 : 112) * u, titleSize, ink); c.restore();
        // 刻度线从上往下长出，之后全程不动
        for (let i = 0; i <= 4; i++) { const g = seg(t, 0.1 + i * 0.07, 0.6 + i * 0.07, ease.io), x = X0(step * i); c.fillStyle = rule; c.fillRect(x - 1 * u, topY - 14 * u, 2 * u, (bottom - topY + 14 * u) * g); c.save(); c.globalAlpha = g; X.text(c, say(step * i).replace(/\.0+$/, ""), x, topY - 30 * u, (wide ? 28 : 36) * u, soft, { align: i ? "center" : "left", weight: 400 }); c.restore(); }
        const rank = rows.map((_, i) => rows.reduce((s, __, j) => (j === i ? s : s + above(i, j, t)), 0)), lead = rank.indexOf(Math.min(...rank));
        // 正在上升的压在上层，换位时看得清是谁超过了谁
        [...rows].sort((a, b) => rank[b.i] - rank[a.i]).forEach((r) => {
          const y = topY + rank[r.i] * lane, v = val(r) * grow, len = Math.max(4 * u, X0(v) - x0), by = stack ? y + lane * 0.42 : y + (lane - barH) / 2, first = clamp(1 - rank[r.i]);
          const col = p.scheme === "team" ? r.col : X.mix(X.mix(p.bg, ink, 0.3), r.col, first);
          c.save(); c.globalAlpha = on;
          c.fillStyle = X.mix(p.bg, ink, 0.045); c.fillRect(x0, by, span, barH); // 赛道
          c.fillStyle = col; c.beginPath(); c.roundRect(x0, by, len, barH, [0, 7 * u, 7 * u, 0]); c.fill();
          // 跑动时条尾有前进的斜纹，停下即消失
          const speed = clamp(Math.sin(Math.PI * clamp((t - A) / (B - A))) * 1.4) * clamp(Math.abs(r.b - r.a) / max * 2);
          if (speed > 0.02) { c.save(); c.beginPath(); c.roundRect(x0, by, len, barH, [0, 7 * u, 7 * u, 0]); c.clip(); c.fillStyle = `rgba(255,255,255,${0.2 * speed})`; for (let q = 0; q < 4; q++) { const sx = x0 + len - (28 + q * 42) * u, sl = barH * 0.32; c.beginPath(); c.moveTo(sx, by); c.lineTo(sx + 14 * u, by); c.lineTo(sx + 14 * u + sl, by + barH / 2); c.lineTo(sx + 14 * u, by + barH); c.lineTo(sx, by + barH); c.lineTo(sx + sl, by + barH / 2); c.fill(); } c.restore(); }
          // 换位途中被压在下面的一条先收起名字和数字，避免两行字叠在一起
          const hid = Math.min(1, ...rows.filter((o) => rank[o.i] < rank[r.i]).map((o) => clamp((rank[r.i] - rank[o.i] - 0.45) / 0.4)));
          c.globalAlpha = on * hid;
          const ns = X.fit(c, r.name, wide ? w * 0.2 : span * 0.7, nameSize, 18 * u);
          if (stack) X.text(c, r.name, x0 + 2 * u, by - lane * 0.09, ns, ink); else X.text(c, r.name, x0 - 30 * u, by + barH / 2, ns, ink, { align: "right", base: "middle" });
          const vw = X.text(c, say(dec ? +v.toFixed(Math.min(dec, 2)) : Math.round(v)), x0 + len + 18 * u, by + barH / 2, nameSize * 1.12, ink, { base: "middle" });
          X.text(c, p.unit, x0 + len + 24 * u + vw, by + barH / 2, nameSize * 0.62, soft, { base: "middle", weight: 400 });
          c.restore();
          if (r.i === lead && end > 0) { // 终点：条尾一道竖线和“领先”二字，不改变条长
            c.save(); c.globalAlpha = end; c.fillStyle = p.lead; c.fillRect(x0 + len - 8 * u, by, 8 * u, barH);
            const tag = "领先", ts = barH * 0.42, on2 = X.luma(col) > 0.36 ? "#141414" : "#ffffff"; X.text(c, tag, x0 + len - 32 * u, by + barH / 2, ts, on2, { align: "right", base: "middle" }); c.restore();
          }
        });
        c.fillStyle = ink; c.globalAlpha = on; c.fillRect(x0 - 5 * u, topY - 14 * u, 5 * u, (bottom - topY + 14 * u) * seg(t, 0.1, 0.6, ease.io)); // 起跑线
        X.text(c, p.source, m, h - (tall ? 150 : 48) * u, (wide ? 28 : 36) * u, soft, { weight: 400 }); c.globalAlpha = 1;
      },
    };
  },
});
