/* S187 双城同刻：两座城共用一条地平线和一把时间刻度。左边关门的手，接着去开右边的门。 */
AVSLook.sample("S187", {
  duration: 7,
  async create({ root, w, h, params, wide, asset }) {
    const { el, set, seg, ease, lerp } = AVSLook, N = 36, CUT = 2.4;
    root.style.background = "#0D0E12";
    const load = (k) => Promise.all(Array.from({ length: N }, (_, i) => new Promise((ok, no) => {
      const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error("画面素材没有载入")); im.src = asset(`${k}${String(i).padStart(3, "0")}.webp`);
    })));
    const [fa, fb] = await Promise.all([load("a"), load("b")]);
    const m = Math.min(w, h) * 0.05, bar = wide ? h * 0.17 : h * 0.13, H = h - bar;
    const long = wide ? w : H, wideShare = 0.7, S = wide ? H : w;
    // 画面以地平线对齐：两段素材同尺寸、同高度，只左右（竖屏为上下）开合
    const pane = (frames) => {
      const box = el(root, { position: "absolute", overflow: "hidden", left: 0, top: 0 }), side = Math.max(S, long * wideShare);
      const c = el(box, { position: "absolute", width: side, height: side }, null, "canvas");
      c.width = c.height = 1080;
      const g = c.getContext("2d");
      return { box, c, side, draw: (i) => g.drawImage(frames[i], 0, 0, 1080, 1080), frames: N };
    };
    const A = pane(fa), B = pane(fb);
    const fx = AVSLook.effects.E008.create({ a: A, b: B, cut: CUT, lead: 1.2, tail: 1.2 });
    const foot = el(root, { position: "absolute", left: 0, top: H, width: w, height: bar, background: "#0D0E12", overflow: "hidden" });
    const ticks = [];
    for (let i = 0; i <= 96; i++) ticks.push(el(foot, { position: "absolute", left: (w * i) / 96, top: 0, width: i % 12 ? 2 : 4, height: bar * (i % 12 ? (i % 4 ? 0.09 : 0.15) : 0.24), background: "#F4EFE4" }));
    const needle = el(foot, { position: "absolute", left: -3, top: 0, width: 6, height: bar * 0.34, background: "#F0B51E" });
    const fs = bar * (wide ? 0.4 : 0.3);
    const label = (time, place, right) => {
      const n = el(foot, { position: "absolute", [right ? "right" : "left"]: m, bottom: bar * 0.12, color: "#F4EFE4", display: "flex", alignItems: "baseline", gap: fs * 0.3, whiteSpace: "nowrap", lineHeight: 1.2, flexDirection: right ? "row-reverse" : "row" });
      el(n, { fontWeight: 900, fontSize: fs, fontVariantNumeric: "tabular-nums", letterSpacing: "-.02em" }, time);
      el(n, { fontSize: fs * 0.52 }, place);
      return n;
    };
    const la = label(params.timeA, params.placeA, false), lb = label(params.timeB, params.placeB, true);
    const line = el(wide ? foot : root, { position: "absolute", color: wide ? "#F0B51E" : "#fff", fontWeight: 900, zIndex: 3, whiteSpace: "nowrap", lineHeight: 1.2 }, params.line);
    AVSLook.fit(line, wide ? w - 2 * m - 2 * Math.max(la.offsetWidth, lb.offsetWidth) - 60 : w * 0.88, h, wide ? fs * 0.82 : w * 0.085, 30);
    set(line, { left: (w - line.offsetWidth) / 2 + "px", ...(wide ? { bottom: bar * 0.16 + "px" } : { top: H * 0.5 - line.offsetHeight - 40 + "px" }) });
    el(root, { position: "absolute", right: m, top: m * 0.8, color: "#fff", fontSize: Math.min(w, h) * 0.02, zIndex: 3, opacity: 0.85 }, params.note);
    return {
      seek(t) {
        const on = fx.seek(t);
        // 切点瞬间换主次：不做渐变，靠动作把视线带过去；最后两城各占一半
        const share = lerp(on === "a" ? wideShare : 1 - wideShare, 0.5, seg(t, 4.1, 4.9, ease.io)), d = long * share;
        const place = (p, x, len) => {
          set(p.box, wide ? { left: x + "px", width: len + "px", height: H + "px" } : { top: x + "px", height: len + "px", width: w + "px" });
          const off = (len - p.side) / 2;
          set(p.c, wide ? { left: off + "px", top: (H - p.side) * 0.5 + "px" } : { top: off + "px", left: (w - p.side) / 2 + "px" });
        };
        place(A, 0, d - 3); place(B, d + 3, long - d - 3);
        const calm = seg(t, 4.1, 4.9);
        A.box.style.filter = `brightness(${on === "a" ? 1 : lerp(0.5, 1, calm)})`;
        B.box.style.filter = `brightness(${on === "b" ? 1 : 0.5})`;
        set(needle, { transform: `translateX(${w * lerp(0.02, 0.98, seg(t, 0.2, 6.6, ease.lin))}px)` });
        la.style.opacity = on === "a" ? 1 : lerp(0.45, 1, calm); lb.style.opacity = on === "b" ? 1 : 0.45;
        line.style.clipPath = `inset(-10% ${50 - 50 * seg(t, 4.5, 5.3, ease.out)}%)`;
      },
      facts: () => ({ cut: CUT, sharedHorizon: true }),
    };
  },
});
