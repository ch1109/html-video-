/* S203 证据放映机：文件原页占主画面，边栏保留来源与页码；用 E024 牵出原句。
 * 0–1.7 秒放映窗打开、原页上移到条文；1.9–4.9 秒划线并牵出；读完后收线。 */
AVSLook.sample("S203", {
  duration: 9,
  create({ root, w, h, params: p, wide }) {
    const { el, set, seg, ease, spans, fit, lerp, rect } = AVSLook;
    const C = { room: "#17252A", room2: "#0E181C", paper: "#EFE8D8", ink: "#20231F", mark: "#F2BF3A", soft: "#8FA3A3", light: "#F6EFDF", red: "#E4573D" };
    const swiss = p.layout === "grid";
    root.style.background = swiss ? C.room : `radial-gradient(120% 90% at 34% 40%, ${C.room} 0%, ${C.room2} 100%)`;
    const unit = Math.min(w, h) / 1080;
    // 原页窗口：横屏占左侧约六成，竖屏占上方约六成
    const col = (w - 2 * 72 * unit) / 12, mg = 72 * unit;
    const gate = wide
      ? (swiss ? { x: mg, y: 0, w: col * 7 - 20 * unit, h } : { x: 84 * unit, y: 70 * unit, w: w * 0.585, h: h - 140 * unit })
      : { x: swiss ? mg : 54 * unit, y: swiss ? 0 : 60 * unit, w: w - (swiss ? 2 * mg : 108 * unit), h: h * 0.53 };
    const win = el(root, { position: "absolute", left: gate.x, top: gate.y, width: gate.w, height: gate.h, overflow: "hidden", borderRadius: swiss ? 0 : 14 * unit });
    const pad = gate.w * 0.09, fs = Math.round(gate.w * (wide ? 0.0335 : 0.04));
    const page = el(win, { position: "absolute", left: 0, top: 0, width: gate.w, background: C.paper, color: C.ink, padding: `${gate.h * 0.1}px ${pad}px ${gate.h * 0.5}px`, minHeight: gate.h * 1.75, fontSize: fs, lineHeight: 1.95, textAlign: "justify", wordBreak: "break-all" });
    el(page, { fontSize: fs * 0.62, color: "#7b776c", display: "flex", justifyContent: "space-between", borderBottom: "1px solid #b9b2a1", paddingBottom: 12 * unit, marginBottom: gate.h * 0.09, textAlign: "left" }).append(p.source, `${p.page}`);
    const name = el(page, { fontWeight: 900, lineHeight: 1.3, textAlign: "center", whiteSpace: "nowrap", marginBottom: gate.h * 0.09 }, p.source.replace(/[《》]/g, ""));
    fit(name, gate.w - 2 * pad, 999, fs * 1.75, fs);
    // 条目号属于这一条的第一款：有上文就放在上文前面
    const lead = (host) => p.article && el(host, { fontWeight: 900, marginRight: "1em" }, p.article, "span");
    if (p.before) { const b = el(page, { textIndent: "2em", marginBottom: fs * 0.7 }); lead(b); b.append(p.before); }
    const para = el(page, { textIndent: "2em", marginBottom: fs * 0.7 });
    if (!p.before) lead(para);
    const src = spans(para, p.quote);
    for (const line of String(p.after || "").split("\n").filter(Boolean)) el(page, { textIndent: "2em", marginBottom: fs * 0.7 }, line);
    // 停机位：条文停在窗口中上部；牵出期间页面不动，量到的字位才准
    const qr = rect(src[0]), nr = rect(name);
    let stop = -Math.max(0, qr.y - gate.y - gate.h * (wide ? 0.32 : 0.3));
    // 文件名要么完整留在窗口里，要么完全移出去，不停在半截
    if (nr.y + stop < gate.y + 8 * unit && nr.y + nr.h + stop > gate.y) stop = gate.y - nr.y - nr.h - 8 * unit;
    page.style.transform = `translateY(${stop}px)`;

    const side = wide
      ? { x: swiss ? mg + col * 7 + 24 * unit : gate.x + gate.w + 76 * unit, y: swiss ? mg : 96 * unit, w: 0, h: h }
      : { x: swiss ? mg : 72 * unit, y: gate.y + gate.h + 50 * unit, w: 0, h: h };
    side.w = w - side.x - (swiss ? mg : 80 * unit);
    const head = el(root, { position: "absolute", left: side.x, top: side.y, width: side.w, color: C.light });
    const big = el(head, { fontWeight: 900, lineHeight: 1.08, letterSpacing: "-.04em", whiteSpace: "nowrap", color: swiss ? C.light : C.mark }, p.article || p.page);
    fit(big, side.w, 999, (swiss ? 176 : 124) * unit, 40 * unit);
    if (swiss) el(head, { height: 6 * unit, background: C.light, margin: `${20 * unit}px 0 ${16 * unit}px` });
    const meta = el(head, { fontSize: 28 * unit, lineHeight: 1.55, color: C.soft, marginTop: swiss ? 0 : 20 * unit });
    el(meta, { color: C.light }, p.source);
    el(meta, {}, `${p.page}${p.note ? "　" + p.note : ""}`);
    // 边栏上端是出处，下端是原句与解读：底边与原页窗口对齐，中间留空给飞行的字
    const floor = wide ? (swiss ? h - mg : gate.y + gate.h) : h - 90 * unit;
    const say = el(root, { position: "absolute", left: side.x, width: side.w, color: C.light, lineHeight: 1.55 });
    if (p.takeaway) {
      el(say, { fontSize: 24 * unit, fontWeight: 900, color: C.red, letterSpacing: ".12em", marginBottom: 4 * unit }, "解读");
      fit(el(say, {}, p.takeaway), side.w, 210 * unit, 34 * unit, 24 * unit);
    }
    const sayTop = floor - say.offsetHeight;
    say.style.top = sayTop + "px";
    const free = sayTop - 36 * unit - (side.y + head.offsetHeight + 40 * unit);
    const quote = el(root, { position: "absolute", left: side.x, top: side.y + head.offsetHeight + 40 * unit, width: side.w, height: free, color: C.light, display: "flex", flexDirection: "column", justifyContent: "flex-end" });
    const fx = AVSLook.effects.E024.create({ stage: root, source: src, target: quote, mark: C.mark, maxSize: (wide ? 66 : 74) * unit, minSize: 30 * unit, height: free });
    const shade = el(root, { position: "absolute", left: gate.x, top: gate.y, width: gate.w, height: gate.h, background: C.room, borderRadius: swiss ? 0 : 14 * unit, zIndex: 3, pointerEvents: "none" });
    const grid = swiss ? Array.from({ length: 13 }, (_, i) => el(root, { position: "absolute", left: mg + col * i, top: 0, width: 1, height: h, background: "rgba(246,239,223,.13)" })) : [];
    // 放映光束落在页面边缘的一道窄光
    const beam = el(win, { position: "absolute", inset: 0, background: "linear-gradient(100deg,transparent 30%,rgba(255,250,232,.75) 50%,transparent 70%)", mixBlendMode: "soft-light" });
    return {
      facts: () => ({ quoteExact: fx.copied() === p.quote, sourceShown: head.textContent.includes(p.source), sideFontPx: fx.size }),
      seek(t) {
        const open = seg(t, 0.05, 0.75, ease.io), roll = seg(t, 0.55, 1.75, ease.io);
        set(win, { clipPath: `inset(${50 * (1 - open)}% 0 ${50 * (1 - open)}% 0)` });
        page.style.transform = `translateY(${lerp(0, stop, roll)}px)`;
        beam.style.transform = `translateX(${lerp(-70, 90, seg(t, 0.2, 1.9, ease.sine))}%)`;
        grid.forEach((g, i) => { g.style.transformOrigin = "0 0"; g.style.transform = `scaleY(${seg(t, 0.03 * i, 0.5 + 0.03 * i, ease.out)})`; });
        const id = seg(t, 1.05, 1.7, ease.out5);
        set(big, { transform: `translateY(${(1 - id) * 60 * unit}px)`, clipPath: `inset(0 0 ${100 * (1 - id)}% 0)` });
        meta.style.opacity = seg(t, 1.35, 1.8, ease.out);
        fx.seek(t - 1.9);
        shade.style.opacity = 0.42 * seg(t, 4.2, 5.2, ease.sine);
        const k = seg(t, 5.2, 5.8, ease.out);
        set(say, { opacity: k, transform: `translateY(${(1 - k) * 18 * unit}px)` });
        fx.settle(seg(t, 7.7, 8.4, ease.io));
      },
    };
  },
});
