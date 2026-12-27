/* 中性底版：同一个白色外壳携带前后两段素材，从小卡片连续变形为大页面，标题等比移动。 */
AVSLook.sample("E014", {
  duration: 4,
  async create({ root, w, h, params, wide }) {
    const { el } = AVSLook, X = AVSDraw, u = Math.min(w, h) / 1080, m = Math.min(w, h) * 0.08;
    root.style.background = "#E4E4E1";

    // 确定性加载前后两段素材，留空时回退为简约灰阶几何占位
    const loadImg = async (src, tone) => {
      if (src) return X.load(src);
      return X.paint(960, 600, (g, pw, ph) => {
        const bg = g.createLinearGradient(0, 0, pw, ph);
        bg.addColorStop(0, tone[0]);
        bg.addColorStop(1, tone[1]);
        g.fillStyle = bg;
        g.fillRect(0, 0, pw, ph);
        g.fillStyle = "rgba(255,255,255,0.28)";
        g.fillRect(pw * 0.16, ph * 0.22, pw * 0.34, ph * 0.56);
      });
    };
    const [imFrom, imTo] = await Promise.all([
      loadImg(params.from, ["#3A3E40", "#1F2224"]),
      loadImg(params.to, ["#D2CDC4", "#A7A196"]),
    ]);
    const paintBox = (parent, im, x, y, W, H, radius) => {
      const cv = el(parent, { position: "absolute", left: x, top: y, width: W, height: H, borderRadius: radius, display: "block" }, null, "canvas");
      cv.width = Math.max(1, Math.round(W));
      cv.height = Math.max(1, Math.round(H));
      X.cover(cv.getContext("2d"), im, 0, 0, cv.width, cv.height);
      return cv;
    };

    const shell = el(root, { position: "absolute", background: "#fff", overflow: "hidden" });
    const s0w = Math.min(w, h) * 0.38, s0h = Math.min(w, h) * 0.48;
    const S = [
      { x: m, y: (h - s0h) * 0.52, w: s0w, h: s0h, r: 18 * u, shadow: 20 * u },
      { x: wide ? w * 0.36 : m, y: m, w: wide ? w * 0.64 - m : w - 2 * m, h: h - 2 * m, r: 30 * u, shadow: 70 * u },
    ];

    const bars = (p, n, s, top, step) => {
      for (let i = 0; i < n; i++) {
        el(p, { position: "absolute", left: s.w * 0.08, top: top + i * step, height: step * 0.42, width: s.w * [0.84, 0.72, 0.78, 0.52][i % 4], background: "#D9D9D5", borderRadius: 4 * u });
      }
    };

    const p0 = el(shell, { position: "absolute", left: 0, top: 0, width: S[0].w, height: S[0].h });
    paintBox(p0, imFrom, S[0].w * 0.08, S[0].h * 0.3, S[0].w * 0.84, S[0].h * 0.44, 12 * u);
    bars(p0, 2, S[0], S[0].h * 0.79, S[0].h * 0.08);

    const p1 = el(shell, { position: "absolute", left: 0, top: 0, width: S[1].w, height: S[1].h });
    paintBox(p1, imTo, S[1].w * 0.08, S[1].h * 0.27, S[1].w * 0.84, S[1].h * 0.48, 16 * u);
    bars(p1, 3, S[1], S[1].h * 0.8, S[1].h * 0.055);

    const title = el(shell, { position: "absolute", fontWeight: 900, whiteSpace: "nowrap", lineHeight: 1.2, color: "#151515" }, params.title);
    const fx = AVSLook.effects.E014.create({
      shell,
      states: S,
      pages: [p0, p1],
      title,
      titles: [
        { x: S[0].w * 0.08, y: S[0].h * 0.12, size: (S[0].w * 0.84) / Math.max(6, params.title.length) },
        { x: S[1].w * 0.08, y: S[1].h * 0.085, size: (S[1].w * 0.84) / Math.max(8, params.title.length) },
      ],
      times: [[1.2, 2.1]],
    });
    return {
      seek: fx.seek,
      facts: () => ({ sameTitle: title.textContent === params.title, hasFrom: Boolean(imFrom), hasTo: Boolean(imTo) }),
    };
  },
});
