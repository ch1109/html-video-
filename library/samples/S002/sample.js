/* S002 瑞士国际主义：十根柱子站在同一条基线上，少掉的那几份沿栏线直落到线下，变成唯一的红。
 * 只有三种动作：线展开、柱升起、柱直落。没有旋转、弹跳、渐隐。part 为 0 时不画数量，只留网格与标题。 */
AVSLook.sample("S002", {
  duration: 8,
  create({ root, w, h, params: p, wide }) {
    const { el, set, seg, ease, fit } = AVSLook;
    const K = "#111111", R = "#E30613", u = Math.min(w, h) / 1080, mg = 72 * u, W = w - 2 * mg, col = W / 12;
    root.style.background = "#FFFFFF";
    const total = Math.round(p.total), part = Math.min(total, Math.round(p.part)), on = part > 0;
    const base = Math.round(h * (wide ? 0.43 : 0.42)), thick = 12 * u, gap = 12 * u;
    const lines = Array.from({ length: wide ? 13 : 7 }, (_, i) => el(root, { position: "absolute", left: mg + (W / (wide ? 12 : 6)) * i, top: 0, width: 1, height: h, background: "#DADADA", transformOrigin: "0 0" }));
    const rule = el(root, { position: "absolute", left: mg, top: base, width: W, height: thick, background: K, transformOrigin: "0 0", zIndex: 3 });
    // 柱子靠右对齐，要落下的几根总在最右，落下后不碰标题
    const barH = base - mg - (wide ? 0 : 96 * u), bars = on ? Array.from({ length: total }, (_, i) => {
      const x = mg + col * (12 - total + i), lost = i >= total - part;
      const clip = el(root, { position: "absolute", left: x, top: base - barH, width: col - gap, height: lost ? barH * 2 + thick : barH, overflow: "hidden", zIndex: 2 });
      return { lost, clip, k: i - (total - part), node: el(clip, { position: "absolute", left: 0, top: 0, width: "100%", height: barH, background: K }) };
    }) : [];
    const small = 34 * u, tag = el(root, { position: "absolute", left: mg, top: mg - 8 * u, fontSize: small, lineHeight: 1.3, color: K, background: "#fff", paddingRight: 14 * u, zIndex: 4 }, p.stamp);
    const room = W - (on ? col * part + gap : 0), top = base + thick + (wide ? 34 : 60) * u;
    const parts = String(p.headline).split("/").filter(Boolean).slice(0, 2);
    const head = el(root, { position: "absolute", left: mg, top, fontWeight: 900, lineHeight: 1.12, letterSpacing: "-.03em", whiteSpace: "nowrap", color: K });
    const rows = parts.map((x) => { const c = el(head, { overflow: "hidden" }); return el(c, { display: "inline-block" }, x); });
    const sub = el(root, { position: "absolute", left: mg, bottom: mg - 6 * u, width: wide ? col * 7 : W, fontSize: small, lineHeight: 1.5, color: K }, p.sub);
    const size = fit(head, room, h - mg - sub.offsetHeight - 24 * u - top, (wide ? 236 : 250) * u, 60 * u);
    head.style.marginLeft = -size * 0.05 + "px";
    return {
      facts: () => ({ shown: `${total - part}+${part}`, headPx: size }),
      seek(t) {
        lines.forEach((l, i) => { l.style.transform = `scaleY(${seg(t, i * 0.03, 0.5 + i * 0.03, ease.out)})`; });
        rule.style.transform = `scaleX(${seg(t, 0.2, 0.9, ease.io)})`;
        tag.style.clipPath = `inset(0 ${100 * (1 - seg(t, 0.7, 1.0, ease.out))}% 0 0)`;
        bars.forEach((b, i) => {
          const up = seg(t, 0.9 + i * 0.07, 1.4 + i * 0.07, ease.out5), at = 2.75 + b.k * 0.28, down = b.lost ? seg(t, at, at + 0.55, ease.io) : 0;
          if (b.lost) b.clip.style.clipPath = t < at ? `inset(0 0 ${barH + thick}px 0)` : "none"; // 落下之前，线下不露出柱子
          set(b.node, { transform: `translateY(${barH * (1 - up) + (barH + thick) * down}px)`, background: b.lost && t >= at ? R : K });
        });
        rows.forEach((r, i) => { r.style.transform = `translateY(${110 * (1 - seg(t, (on ? 3.7 : 1.4) + i * 0.55, (on ? 4.2 : 1.9) + i * 0.55, ease.out5))}%)`; });
        sub.style.clipPath = `inset(0 0 ${100 * (1 - seg(t, 5.1, 5.5, ease.out))}% 0)`;
      },
    };
  },
});
