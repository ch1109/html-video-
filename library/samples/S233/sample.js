/* S233 纵向深井：钱从地面的柜台沿一根管子往下走，每过一层被分走一股，管里的水位跟着变窄。
 * 读数固定在中央，刻度与地层向上滑，关键层由 E054 减速。金额为 0 时只显示层号，不编数字。 */
AVSLook.sample("S233", {
  duration: 11,
  create({ root, w, h, params: p, wide }) {
    const { el, set, seg, ease, lerp, fit, clamp } = AVSLook, u = Math.min(w, h) / 1080;
    const C = { sky: "#F3D9A4", light: "#FFF4DC", ink: "#1B1512", gold: "#FFC23D", red: "#FF6B3D", soil: ["#B8663A", "#8A3F2C", "#52293A", "#22203F", "#0F1530"] };
    const names = [p.n1, p.n2, p.n3], vals = [p.v1, p.v2, p.v3].map(Number), start = Number(p.start), money = start > 0;
    const D = h * 0.92, levels = [1, 2, 3, 4].map((i) => i * D), fx = AVSLook.effects.E054.create({ levels, slow: [1.35, 1.35, 1.35, 2.6], travel: 0.8 });
    const after = [start]; vals.forEach((v) => after.push(after[after.length - 1] - v));
    root.style.background = C.soil[4];
    const world = el(root, { position: "absolute", left: 0, top: h * 0.5, width: w, height: 1 });
    el(world, { position: "absolute", left: 0, top: -h * 1.2, width: w, height: h * 1.2, background: C.sky });
    // 地层：四段土色，交界用固定折线，不用平直色块
    const r = AVSLook.rng(233);
    C.soil.forEach((c, i) => {
      const y = i * D - (i ? D * 0.42 : 0), n = 14, pts = Array.from({ length: n + 1 }, (_, k) => `${(k / n) * 100}% ${i ? r() * 46 * u : 0}px`);
      el(world, { position: "absolute", left: 0, top: y, width: w, height: D * 1.5, background: c, clipPath: `polygon(${pts.join(",")},100% 100%,0 100%)` });
      if (i < 4) for (let k = 0; k < 16; k++) { const a = r(), b = r(), s = (8 + r() * 26) * u; el(world, { position: "absolute", left: a * w, top: y + D * (0.12 + b * 0.8), width: s * 2.4, height: s * 0.5, background: "rgba(255,240,215,.09)", transform: `rotate(${r() * 14 - 7}deg)` }); }
    });
    // 地面：柜台与遮阳棚
    const px = wide ? w * 0.3 : w * 0.27, pw = 150 * u, shop = el(world, { position: "absolute", left: px - 260 * u, top: -330 * u, width: 520 * u, height: 330 * u });
    el(shop, { position: "absolute", left: 30 * u, top: 70 * u, width: 460 * u, height: 260 * u, background: C.light });
    el(shop, { position: "absolute", left: 60 * u, top: 150 * u, width: 180 * u, height: 110 * u, background: "#7FA6A0" });
    el(shop, { position: "absolute", left: 300 * u, top: 140 * u, width: 140 * u, height: 190 * u, background: C.soil[1] });
    for (let i = 0; i < 8; i++) el(shop, { position: "absolute", left: i * 65 * u, top: 40 * u, width: 65 * u, height: 84 * u, background: i % 2 ? C.light : C.red, borderRadius: `0 0 ${32 * u}px ${32 * u}px` });
    el(world, { position: "absolute", left: 0, top: -14 * u, width: w, height: 14 * u, background: C.ink });
    // 管子：外壁不变，里面的金色宽度就是剩下的比例
    const len = levels[3] - D * 0.02, wall = 16 * u;
    el(world, { position: "absolute", left: px - pw / 2 - wall, top: 0, width: pw + 2 * wall, height: len, background: C.ink });
    el(world, { position: "absolute", left: px - pw / 2, top: 0, width: pw, height: len, background: "#3A2C2A" });
    const ratio = (i) => (money ? clamp(after[i] / start) : 1);
    const flow = [0, 1, 2, 3].map((i) => { const c = el(world, { position: "absolute", left: px - pw / 2, top: i * D, width: pw * ratio(i), height: i === 3 ? len - 3 * D : D, overflow: "hidden", background: C.gold }); const s = el(c, { position: "absolute", left: 0, top: -120 * u, width: "100%", height: D + 240 * u, background: `repeating-linear-gradient(180deg,rgba(255,255,255,.34) 0 ${26 * u}px,transparent ${26 * u}px ${120 * u}px)` }); return { c, s }; });
    // 岔管：分走的部分从右侧流进小仓
    const rx = px + pw / 2, side = names.map((n, i) => {
      const y = levels[i], thick = Math.max(14 * u, money ? (vals[i] / start) * pw * 2.4 : 34 * u), L = (wide ? 200 : 120) * u;
      el(world, { position: "absolute", left: rx - 2, top: y - thick / 2 - wall / 2, width: L + wall, height: thick + wall, background: C.ink });
      const jet = el(world, { position: "absolute", left: rx - 2, top: y - thick / 2, width: L + wall, height: thick, background: C.red, transformOrigin: "0 0" });
      const cup = el(world, { position: "absolute", left: rx + L, top: y - 130 * u, width: wide ? w - rx - L - 90 * u : w - rx - L - 40 * u, height: 260 * u, background: C.ink });
      const fill = el(cup, { position: "absolute", left: wall / 2, bottom: wall / 2, right: wall / 2, height: money ? 16 * u : 0, background: C.red });
      const txt = el(cup, { position: "absolute", left: 40 * u, top: 34 * u, right: 24 * u, color: C.light });
      const nm = el(txt, { fontWeight: 900, lineHeight: 1.2, whiteSpace: "nowrap" }, n); fit(nm, wide ? w - rx - L - 150 * u : w - rx - L - 100 * u, 90 * u, 66 * u, 30 * u);
      const am = el(txt, { fontWeight: 900, fontSize: (wide ? 84 : 76) * u, lineHeight: 1.25, color: C.red, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }, money ? `−${vals[i]} ${p.unit}` : `第 ${i + 1} 层`);
      return { jet, cup, fill, nm, am };
    });
    // 井底的金库
    const vault = el(world, { position: "absolute", left: 60 * u, top: levels[3] - D * 0.02, width: w - 120 * u, height: 300 * u, background: C.ink });
    const pool = el(vault, { position: "absolute", left: wall, right: wall, bottom: wall, height: 300 * u - 2 * wall, background: C.gold, transformOrigin: "0 100%" });
    const end = el(vault, { position: "absolute", left: 56 * u, top: 0, height: 300 * u, right: 40 * u, display: "flex", alignItems: "center", color: C.ink });
    const endT = el(end, { fontWeight: 900, lineHeight: 1.2, whiteSpace: "nowrap" }, p.close); fit(endT, w - 260 * u, 240 * u, 118 * u, 44 * u);
    // 固定读数与刻度
    const rail = el(root, { position: "absolute", right: 0, top: h * 0.5, width: 60 * u, height: 1 });
    for (let i = -10; i <= 58; i++) el(rail, { position: "absolute", right: 0, top: i * D / 12, width: (i % 12 === 0 ? 60 : 26) * u, height: 4 * u, background: "rgba(255,244,220,.7)" });
    const bar = el(root, { position: "absolute", left: 0, top: 0, width: w, padding: `${(wide ? 40 : 60) * u}px ${60 * u}px ${28 * u}px`, background: C.ink, color: C.light, display: "flex", justifyContent: "space-between", alignItems: "flex-end" });
    const tt = el(bar, {}), t1 = el(tt, { fontWeight: 900, lineHeight: 1.25, whiteSpace: "nowrap" }, p.title); fit(t1, w * 0.52, 90 * u, 54 * u, 28 * u);
    el(tt, { fontSize: 26 * u, lineHeight: 1.5, color: "#C9B79A" }, `${p.tag} · 流程示意`);
    const num = el(bar, { fontWeight: 900, fontSize: 128 * u, lineHeight: 0.95, color: C.gold, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" });
    return {
      facts: () => ({ rest: after[3], balanced: !money || after[3] >= 0 }),
      seek(t) {
        const s = fx.seek(t - 1.1), y = s.depth;
        world.style.transform = `translateY(${-y}px)`; rail.style.transform = `translateY(${-y}px)`;
        // 水头比镜头略早到达；每层的分流在减速后发生
        const headY = lerp(0, levels[3], seg(t, 0.5, 1.1 + fx.at[3], ease.lin)), front = Math.max(y + h * 0.42 * seg(t, 0.5, 1.4, ease.out), 0);
        flow.forEach((f, i) => { const from = i * D, H = i === 3 ? len - 3 * D : D; f.c.style.clipPath = `inset(0 0 ${100 * (1 - clamp((front - from) / H))}% 0)`; f.s.style.transform = `translateY(${(t * 260 * u) % (120 * u)}px)`; });
        let shown = start, lvl = 0;
        side.forEach((d, i) => {
          const at = 1.1 + fx.at[i], k = seg(t, at + 0.05, at + 0.4, ease.out), q = seg(t, at + 0.35, at + 1.0, ease.out);
          d.jet.style.transform = `scaleX(${k})`; d.fill.style.transform = `scaleX(${q})`; d.fill.style.transformOrigin = "0 0";
          d.nm.style.clipPath = `inset(0 ${100 * (1 - seg(t, at - 0.45, at - 0.05, ease.out))}% 0 0)`;
          set(d.am, { transform: `translateY(${(1 - q) * 30 * u}px)`, clipPath: `inset(0 0 ${100 * (1 - q)}% 0)` });
          shown -= vals[i] * q; if (t >= at) lvl = i + 1;
        });
        num.textContent = money ? `${Math.round(shown)} ${p.unit}` : `${lvl} / 3`;
        const v = 1.1 + fx.at[3];
        pool.style.transform = `scaleY(${seg(t, v - 0.1, v + 0.7, ease.out)})`;
        endT.style.clipPath = `inset(0 ${100 * (1 - seg(t, v + 0.35, v + 0.9, ease.out))}% 0 0)`;
      },
    };
  },
});
