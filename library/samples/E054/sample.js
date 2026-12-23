/* 中性底版：只看「刻度下潜」。 */
AVSLook.sample("E054", {
  duration: 6.6,
  create({ root, w, h, params: p }) {
    const { el, set, seg, ease } = AVSLook, u = Math.min(w, h) / 1080, px = 9 * u;
    root.style.background = "#F3F3F1"; root.style.color = "#151515";
    const names = [p.a, p.b, p.c], levels = [40, 95, 160], fx = AVSLook.effects.E054.create({ levels, slow: 1.1, travel: 0.95 });
    const rail = el(root, { position: "absolute", left: w * 0.5, top: h / 2, width: 1, height: 1 });
    for (let d = -80; d <= 260; d += 5) {
      const big = d % 20 === 0;
      el(rail, { position: "absolute", left: -(big ? 120 : 60) * u, top: d * px, width: (big ? 120 : 60) * u, height: 3 * u, background: big ? "#151515" : "#A9A9A4" });
      if (big && d >= 0) el(rail, { position: "absolute", left: -230 * u, top: d * px - 22 * u, width: 90 * u, textAlign: "right", fontSize: 30 * u, lineHeight: 44 * u + "px", color: "#666" }, String(d));
    }
    levels.forEach((d) => el(rail, { position: "absolute", left: 0, top: d * px - 2 * u, width: 70 * u, height: 8 * u, background: "#E4442E" }));
    const box = el(root, { position: "absolute", left: w * 0.5 + 100 * u, top: h / 2 - 90 * u, width: w * 0.5 - 150 * u, height: 180 * u, background: "#F3F3F1" });
    const num = el(box, { fontWeight: 900, fontSize: 118 * u, lineHeight: 1, fontVariantNumeric: "tabular-nums" }, "0");
    const name = el(box, { fontSize: 46 * u, lineHeight: 1.4, color: "#E4442E", fontWeight: 900, whiteSpace: "nowrap" });
    el(root, { position: "absolute", left: 60 * u, bottom: 50 * u, fontSize: 28 * u, color: "#666" }, "刻度为示意，不是真实深度");
    return { seek(t) {
      const s = fx.seek(t - 0.3);
      rail.style.transform = `translateY(${-s.depth * px}px)`;
      num.textContent = String(Math.round(s.depth));
      name.textContent = s.level >= 0 ? names[s.level] : "";
      set(name, { clipPath: `inset(0 ${100 * (1 - (s.level >= 0 ? s.near : 0))}% 0 0)` });
    } };
  },
});
