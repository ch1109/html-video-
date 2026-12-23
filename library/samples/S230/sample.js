/* S230 横向时间长桌：一张铺开的长桌，每一站是一件实物，墨线把它们连起来。镜头由 E051 从桌边进入再横移。
 * 桌面整体后仰，物件平放其上；停留时间按那一站的字数算。 */
AVSLook.sample("S230", {
  duration: 13,
  create({ root, w, h, params: p, wide }) {
    const { el, set, seg, ease, lerp, fit } = AVSLook, u = Math.min(w, h) / 1080;
    const C = { cloth: "#24433D", cloth2: "#1C3732", runner: "#EDE3CD", ink: "#22302D", red: "#C8452F", brass: "#C99A45", paper: "#FBF6EA", kraft: "#B98A5A", muted: "#6D6A5C" };
    root.style.background = C.cloth2;
    const st = [1, 2, 3, 4].map((i) => ({ when: p["d" + i], text: p["t" + i] })), gap = wide ? 1240 * u : 1000 * u;
    const scene = el(root, { position: "absolute", inset: 0, perspective: 2100 * u + "px", perspectiveOrigin: "50% 38%" });
    const table = el(scene, { position: "absolute", left: w / 2, top: h * (wide ? 0.47 : 0.46), width: 0, height: 0, transformStyle: "preserve-3d" });
    const L = gap * 3 + w * 3.2, x0 = -w * 1.6, half = (wide ? 720 : 860) * u;
    // 桌面、桌沿、长条桌旗
    el(table, { position: "absolute", left: x0, top: -half * 1.25, width: L, height: half * 2.9, background: `repeating-linear-gradient(90deg,${C.cloth} 0 ${5 * u}px,#26483F ${5 * u}px ${10 * u}px)`, borderTop: `${16 * u}px solid ${C.brass}` });
    const ry = (wide ? -330 : -500) * u, rh = (wide ? 660 : 1000) * u;
    el(table, { position: "absolute", left: x0, top: ry, width: L, height: rh, background: C.runner, boxShadow: `0 ${10 * u}px ${26 * u}px rgba(0,0,0,.28)` });
    for (const y of [ry + 16 * u, ry + rh - 20 * u]) el(table, { position: "absolute", left: x0, top: y, width: L, height: 3 * u, background: C.red });
    const lineY = ry + rh - 96 * u, ln = el(table, { position: "absolute", left: x0, top: lineY, width: L, height: 6 * u, background: C.ink, transformOrigin: "0 0" });
    for (let i = 0; i < 64; i++) el(table, { position: "absolute", left: -gap * 0.6 + i * gap / 14, top: lineY - (i % 7 ? 14 : 30) * u, width: 3 * u, height: (i % 7 ? 14 : 30) * u, background: C.ink });
    const pw = 400 * u, ph = 400 * u, sh = `${10 * u}px ${18 * u}px ${30 * u}px rgba(20,30,26,.36)`;
    const abs = (host, x, y, a, b, css) => el(host, { position: "absolute", left: x * u, top: y * u, width: a * u, height: b * u, ...css });
    // 四件不同的实物：信封、账页、夹板、钥匙与锁片
    const props = [
      (o) => { const e = abs(o, 0, 60, 400, 270, { background: C.kraft, boxShadow: sh }); abs(o, 40, 0, 320, 210, { background: C.paper }); for (let i = 0; i < 5; i++) abs(o, 72, 36 + i * 32, i === 4 ? 150 : 256, 8, { background: "#B9B29F" }); abs(o, 0, 150, 400, 180, { background: "#A97A4B", clipPath: "polygon(0 0,50% 62%,100% 0,100% 100%,0 100%)" }); abs(o, 168, 226, 64, 64, { background: C.red, borderRadius: "50%" }); abs(o, 186, 244, 28, 28, { border: `${4 * u}px solid #E88A73`, borderRadius: "50%" }); return e; },
      (o) => { const e = abs(o, 10, 0, 380, 380, { background: C.paper, boxShadow: sh }); abs(o, 10, 0, 380, 58, { background: C.ink }); for (let r = 0; r < 6; r++) { abs(o, 34, 88 + r * 46, 130 - (r % 3) * 24, 10, { background: "#8E8A7B" }); abs(o, 270, 84 + r * 46, 60 + (r % 2) * 30, 18, { background: r === 3 ? C.red : C.ink }); abs(o, 34, 118 + r * 46, 332, 2, { background: "#D8D0BC" }); } abs(o, 246, 58, 2, 322, { background: C.red }); return e; },
      (o) => { const e = abs(o, 20, 20, 350, 370, { background: "#7B5633", boxShadow: sh, borderRadius: 12 * u }); [[-3, 46], [2, 54]].forEach(([a, y]) => abs(o, 46, y, 298, 316, { background: C.paper, transform: `rotate(${a}deg)`, boxShadow: `0 ${3 * u}px ${8 * u}px rgba(0,0,0,.2)` })); abs(o, 130, 4, 130, 52, { background: C.brass, borderRadius: 10 * u }); for (let i = 0; i < 4; i++) { abs(o, 78, 108 + i * 62, 34, 34, { border: `${5 * u}px solid ${i === 2 ? C.red : C.ink}` }); abs(o, 134, 118 + i * 62, 170 - i * 18, 12, { background: "#A7A18F" }); } abs(o, 72, 228, 46, 46, { background: `linear-gradient(45deg,transparent 44%,${C.red} 44% 56%,transparent 56%),linear-gradient(-45deg,transparent 44%,${C.red} 44% 56%,transparent 56%)` }); return e; },
      (o) => { const e = abs(o, 20, 40, 360, 300, { background: C.ink, boxShadow: sh, borderRadius: 18 * u }); abs(o, 48, 68, 304, 244, { border: `${4 * u}px solid ${C.brass}`, borderRadius: 10 * u }); abs(o, 88, 122, 116, 116, { border: `${26 * u}px solid ${C.brass}`, borderRadius: "50%", boxSizing: "border-box" }); abs(o, 196, 168, 140, 24, { background: C.brass }); abs(o, 268, 190, 20, 34, { background: C.brass }); abs(o, 306, 190, 20, 46, { background: C.brass }); return e; },
    ];
    const seen = st.map((s, i) => {
      const cx = i * gap, box = el(table, { position: "absolute", left: cx + (wide ? -500 : -400) * u, top: ry + (wide ? 74 : 80) * u, width: pw, height: ph }); props[i](box);
      const tx = el(table, { position: "absolute", left: cx + (wide ? -50 : -400) * u, top: ry + (wide ? 74 : 520) * u, width: (wide ? 560 : 800) * u, color: C.ink });
      const wh = el(tx, { fontWeight: 900, fontSize: (wide ? 124 : 136) * u, lineHeight: 1.05, color: C.red, whiteSpace: "nowrap" }, s.when); fit(wh, (wide ? 560 : 800) * u, 170 * u, (wide ? 124 : 136) * u, 40 * u);
      const te = el(tx, { fontWeight: 900, lineHeight: 1.35, marginTop: 16 * u, textWrap: "balance" }, s.text); fit(te, (wide ? 560 : 800) * u, (wide ? 230 : 190) * u, 62 * u, 30 * u);
      el(table, { position: "absolute", left: cx + (wide ? -500 : -400) * u, top: lineY - 13 * u, width: 32 * u, height: 32 * u, background: C.red, borderRadius: "50%" });
      return { box, wh, te };
    });
    // 窗光：固定的两道斜光，镜头移动时物件从光里经过
    for (const x of [0.2, 0.52]) el(root, { position: "absolute", left: w * x, top: -h * 0.2, width: w * 0.16, height: h * 1.4, background: "linear-gradient(90deg,transparent,rgba(255,238,196,.06) 30%,rgba(255,238,196,.06) 70%,transparent)", transform: "rotate(16deg)", pointerEvents: "none" });
    const m = 56 * u, cap = el(root, { position: "absolute", left: 0, right: 0, bottom: 0, padding: `${22 * u}px ${m}px ${wide ? 26 * u : 60 * u}px`, background: C.cloth2, color: C.runner, display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 30 * u });
    const ti = el(cap, { fontWeight: 900, lineHeight: 1.4, whiteSpace: "nowrap" }, p.title); fit(ti, w - 2 * m - 260 * u, 80 * u, 44 * u, 26 * u);
    el(cap, { fontSize: 26 * u, color: "#A9B7A8", whiteSpace: "nowrap" }, p.tag);
    const fx = AVSLook.effects.E051.create({ stations: st.map((s, i) => ({ x: i * gap, chars: s.when.length + s.text.length })), enterY: h * 1.05, enter: 1.4, move: 0.95, perChar: 0.13, minStay: 1.2, maxStay: 2.6 });
    const scale = (fx.duration + 0.4) / 13;
    return {
      facts: () => ({ stays: fx.stops.map((s) => +((s.out - s.in) / scale).toFixed(2)) }),
      seek(t) {
        const T = t * scale, s = fx.seek(T);
        table.style.transform = `rotateX(24deg) scale(${wide ? 1.24 : 1.12}) translate3d(${-s.x}px,${s.y}px,0)`;
        ln.style.transform = `scaleX(${(s.x + w * 0.62 - x0) / L})`;
        seen.forEach((o, i) => {
          const a = fx.stops[i].in, k = seg(T, a - 0.6, a, ease.out), q = seg(T, a - 0.2, a + 0.25, ease.out);
          set(o.box, { transform: `translateY(${(1 - k) * -70 * u}px) rotate(${lerp(i % 2 ? 7 : -7, i % 2 ? 1.6 : -1.6, k)}deg)` });
          const gone = i < st.length - 1 ? 100 * seg(T, fx.stops[i].out + 0.1, fx.stops[i].out + 0.5, ease.in) : 0; // 离站时从左收起，画边不留半句话
          o.wh.style.clipPath = `inset(0 ${100 * (1 - k)}% 0 ${gone}%)`; o.te.style.clipPath = `inset(0 0 ${100 * (1 - q)}% ${gone}%)`;
        });
      },
    };
  },
});
