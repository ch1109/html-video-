/* 中性底版：只看「纵转横行」。 */
AVSLook.sample("E051", {
  duration: 7,
  create({ root, w, h, params: p }) {
    const { el, seg, ease, fit } = AVSLook, u = Math.min(w, h) / 1080, gap = Math.max(w * 0.62, 760 * u);
    root.style.background = "#F3F3F1"; root.style.color = "#151515";
    const texts = [p.a, p.b, p.c], fx = AVSLook.effects.E051.create({ stations: texts.map((x, i) => ({ x: i * gap, chars: x.length })), enterY: h * 0.9, perChar: 0.11 });
    const world = el(root, { position: "absolute", left: w / 2, top: h / 2, width: 1, height: 1 });
    el(world, { position: "absolute", left: -gap * 0.45, top: -h, width: 6 * u, height: h, background: "#151515" });
    el(world, { position: "absolute", left: -gap * 0.45, top: 0, width: gap * 3, height: 6 * u, background: "#151515" });
    const cards = texts.map((x, i) => {
      const c = el(world, { position: "absolute", left: i * gap - 260 * u, top: 0, width: 620 * u });
      el(c, { width: 26 * u, height: 26 * u, background: "#E4442E", marginTop: -10 * u });
      const n = el(c, { fontWeight: 900, lineHeight: 1.3, marginTop: 34 * u, textWrap: "balance" }, x); fit(n, 620 * u, 260 * u, 76 * u, 34 * u); return n;
    });
    const k = 7 / (fx.duration + 0.9);
    return { seek(t) {
      const T = t / k, s = fx.seek(T - 0.2);
      world.style.transform = `translate(${-s.x}px,${s.y}px)`;
      cards.forEach((c, i) => { c.style.clipPath = `inset(0 0 ${100 * (1 - seg(T - 0.2, fx.stops[i].in - 0.25, fx.stops[i].in + 0.2, ease.out))}% 0)`; });
    } };
  },
});
