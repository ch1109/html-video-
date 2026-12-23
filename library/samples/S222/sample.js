/* S222 铅字重力场：标题的每个字是一枚有重量的铅字，砸在基线上再归位；正文从头到尾纹丝不动。 */
AVSLook.sample("S222", {
  duration: 8,
  create({ root, w, h, params, wide }) {
    const { el, set, seg, ease, glyphs, fit } = AVSLook;
    const C = { bg: "#F2B705", ink: "#15130E", face: "#F8EFD6", edge: "#3A3427" };
    root.style.background = C.bg;
    const m = Math.min(w, h) * 0.07, rows = params.title.split(/[/／]/).filter(Boolean).map(glyphs), most = Math.max(...rows.map((r) => r.length));
    const floor = wide ? h * 0.8 : h * 0.72;
    const s = Math.min((w - 2 * m) / most, (floor - (wide ? h * 0.12 : h * 0.24)) / rows.length), size = s * 0.965;
    // 正文先于标题存在，标题怎么砸都不受影响
    const lead = el(root, { position: "absolute", left: m, width: wide ? w * 0.52 : w - 2 * m, top: wide ? floor + m * 0.45 : floor + m * 0.7, color: C.ink, lineHeight: 1.6 }, params.body);
    fit(lead, 9999, h - floor - m * 1.1, Math.min(w, h) * 0.038, 24);
    const by = el(root, { position: "absolute", right: m, top: wide ? floor + m * 0.45 : m, color: C.ink, fontWeight: 900, fontSize: Math.min(w, h) * 0.034 }, params.by);
    const line = el(root, { position: "absolute", left: 0, top: floor, width: w, height: 7, background: C.ink });
    const blocks = [];
    rows.forEach((r, y) => r.forEach((c, x) => {
      const hot = params.key && params.key.includes(c);
      const node = el(root, { position: "absolute", left: 0, top: 0, width: size, height: size, background: hot ? "#D3321D" : C.ink, color: C.face, fontWeight: 900, fontSize: size * 0.78, lineHeight: size * 0.97 + "px", textAlign: "center", boxShadow: `inset 0 ${-size * 0.035}px 0 ${hot ? "#8E1D0F" : C.edge}` }, c);
      // 上面的行后落，压在下面的行上，和真实排字一样自下而上垒起来
      blocks.push({ node, x: m + s * (x + 0.5), y: floor - s * (rows.length - y) + s / 2, w: size, h: size, batch: rows.length - 1 - y });
    }));
    const fx = AVSLook.effects.E043.create({ blocks, floor, width: w, seed: 11, gap: 0.95 });
    const start = 0.45;
    return {
      duration: Math.max(6.5, start + fx.end + 2.6),
      seek(t) {
        fx.seek(t - start);
        // 只有基线回应撞击，正文不抖
        let dip = 0;
        for (const k of fx.hits) { const d = t - start - k.t; if (d >= 0 && d < 0.25) dip = Math.max(dip, Math.min(1, k.v / 26) * (1 - d / 0.25)); }
        set(line, { transform: `scaleY(${1 + dip * 1.8})`, transformOrigin: "0 0" });
      },
      facts: () => ({ overlaps: fx.overlaps(), stepHz: 120 }),
    };
  },
});
