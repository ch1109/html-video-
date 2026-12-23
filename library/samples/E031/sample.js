/* 中性底版：棋盘与圆，用来看清位移有多大、光带过后是否归零。 */
AVSLook.sample("E031", {
  duration: 4,
  create({ root, w, h, params }) {
    const { el } = AVSLook;
    const src = document.createElement("canvas"); src.width = w; src.height = h;
    const g = src.getContext("2d"), n = 12, c = Math.max(w, h) / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { g.fillStyle = (x + y) % 2 ? "#DADAD6" : "#F3F3F1"; g.fillRect(x * c, y * c, c, c); }
    g.fillStyle = "#222"; g.beginPath(); g.arc(w / 2, h / 2, Math.min(w, h) * 0.3, 0, 7); g.fill();
    const canvas = el(root, { position: "absolute", inset: 0, width: w, height: h }, null, "canvas"); canvas.width = w; canvas.height = h;
    const fx = AVSLook.effects.E031.create({ canvas, source: src, ribs: params.ribs, max: params.shift / 100, from: 0.5, to: 3.4 });
    return { seek: fx.seek, destroy: fx.dispose, facts: () => ({ maxShift: fx.max }) };
  },
});
