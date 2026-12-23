/* 中性底版：一张卡片变成一页，标题等比移动。 */
AVSLook.sample("E014", {
  duration: 4,
  create({ root, w, h, params, wide }) {
    const { el } = AVSLook, m = Math.min(w, h) * 0.08;
    root.style.background = "#E4E4E1";
    const shell = el(root, { position: "absolute", background: "#fff", overflow: "hidden" });
    const S = [{ x: m, y: h * 0.32, w: Math.min(w, h) * 0.34, h: Math.min(w, h) * 0.44, r: 18, shadow: 20 },
      { x: wide ? w * 0.4 : m, y: m, w: wide ? w * 0.6 - m : w - 2 * m, h: h - 2 * m, r: 34, shadow: 70 }];
    const bars = (n, s, top, W) => { const p = el(shell, { position: "absolute", left: 0, top: 0, width: s.w, height: s.h }); for (let i = 0; i < n; i++) el(p, { position: "absolute", left: s.w * 0.09, top: top + i * W, height: W * 0.42, width: s.w * [0.8, 0.72, 0.78, 0.5][i % 4], background: "#D9D9D5" }); return p; };
    const pages = [bars(4, S[0], S[0].h * 0.42, S[0].h * 0.11), bars(8, S[1], S[1].h * 0.34, S[1].h * 0.07)];
    const title = el(shell, { position: "absolute", fontWeight: 900, whiteSpace: "nowrap", lineHeight: 1.2, color: "#151515" }, params.title);
    const fx = AVSLook.effects.E014.create({ shell, states: S, pages, title, titles: [{ x: S[0].w * 0.09, y: S[0].h * 0.14, size: (S[0].w * 0.8) / Math.max(6, params.title.length) }, { x: S[1].w * 0.09, y: S[1].h * 0.1, size: (S[1].w * 0.8) / Math.max(7, params.title.length) }], times: [[1.2, 2.1]] });
    return { seek: fx.seek };
  },
});
