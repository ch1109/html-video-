/* 中性底版：六个方块落下、碰撞、归位。 */
AVSLook.sample("E043", {
  duration: 5,
  create({ root, w, h, params }) {
    const { el, glyphs } = AVSLook, g = glyphs(params.text), n = g.length, s = Math.min((w * 0.84) / n, h * 0.32), floor = h * 0.78;
    root.style.background = "#F3F3F1";
    el(root, { position: "absolute", left: 0, top: floor, width: w, height: 3, background: "#222" });
    const blocks = g.map((c, i) => ({ node: el(root, { position: "absolute", left: 0, top: 0, width: s * 0.94, height: s * 0.94, lineHeight: s * 0.94 + "px", fontSize: s * 0.7, fontWeight: 900, textAlign: "center", background: "#222", color: "#F3F3F1" }, c), x: w / 2 + (i - (n - 1) / 2) * s, y: floor - s * 0.47, w: s * 0.94, h: s * 0.94, batch: i % 2 }));
    const fx = AVSLook.effects.E043.create({ blocks, floor, width: w });
    return { duration: Math.max(4, fx.end + 1.4), seek: (t) => fx.seek(t - 0.2), facts: () => ({ overlaps: fx.overlaps() }) };
  },
});
