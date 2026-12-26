/* 深绿底、米白大字，只演示字怎么落下来。底下那条线是地面，被砸的时候会沉一下。
 * 先用网页排版量好每个字的位置，再画到画布上：每一帧都重画，跳着看和导出的画面一样。 */
AVSLook.sample("E124", {
  duration: 3.2,
  create({ root, w, h, params: p, tall }) {
    const { el, glyphs, rect, fit } = AVSLook, wide = w * (tall ? 0.84 : 0.8), floor = h * (tall ? 0.6 : 0.7), LINE = 1.16;
    root.style.background = p.paper;
    const box = el(root, { position: "absolute", left: (w - wide) / 2, bottom: h - floor, width: wide, textAlign: "center", fontWeight: 900, lineHeight: LINE, textWrap: "balance", visibility: "hidden" });
    // 标点跟着前一个字走，不会掉到行首
    const units = glyphs(p.text).reduce((r, c) => { if (r.length && /[，。！？、；：,.!?;:”》）]/.test(c)) r[r.length - 1] += c; else r.push(c); return r; }, []);
    const all = units.map((c) => el(box, { display: "inline-block", whiteSpace: "pre" }, c, "span"));
    const size = fit(box, wide, h * (tall ? 0.42 : 0.56), Math.min(w, h) * (tall ? 0.24 : 0.34), 40);
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas"), g = cv.getContext("2d");
    cv.width = w; cv.height = h;
    g.font = `900 ${size}px "Noto Sans SC"`; g.textAlign = "center"; g.textBaseline = "alphabetic";
    const m = g.measureText("好"), base = (size * LINE - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent, foot = size * 0.09;
    const marks = all.filter((x) => x.textContent.trim()).map((x) => { const r = rect(x); return { text: x.textContent, x: r.x + r.w / 2, y: r.y + base }; });
    const fx = AVSLook.effects.E124.create({ count: marks.length, away: marks.map((c) => Math.abs(c.x - w / 2) / size), height: size, amount: p.amount, seconds: p.seconds, gap: p.gap, order: p.order });
    const long = wide * 0.5, thick = Math.max(8, size * 0.05);
    return {
      seek(t) {
        g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, w, h);
        g.fillStyle = p.accent; g.beginPath(); g.roundRect((w - long) / 2, floor + size * 0.03 + fx.line(t), long, thick, thick / 2); g.fill();
        g.fillStyle = p.ink;
        marks.forEach((c, i) => { const s = fx.pose(i, t); g.setTransform(s.sx, 0, 0, s.sy, c.x, c.y + foot + s.y); g.globalAlpha = s.alpha; g.fillText(c.text, 0, -foot); });
      },
      facts: () => ({ hit: fx.hit, end: fx.end }),
    };
  },
});
