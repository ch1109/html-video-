/* S193 对象接力：同一份文档从文件夹里的缩略图，变成编辑页，再变成能拿出去讲的成果页。镜头不切，文档始终在场。 */
AVSLook.sample("S193", {
  duration: 10,
  create({ root, w, h, params, wide }) {
    const { el, set, seg, ease, lerp, fit, glyphs } = AVSLook;
    const C = { desk: "#DDE3DF", panel: "#EDF1EE", ink: "#14211C", soft: "#74827B", line: "#D5DCD8", green: "#0B6B4C", lime: "#D6F26B" };
    root.style.background = C.desk;
    const u = Math.min(w, h) / 1080, pts = [params.p1, params.p2, params.p3].filter(Boolean);
    const m = 64 * u, abs = (p, x, y, W, H, css) => el(p, { position: "absolute", left: x, top: y, width: W, height: H, ...css });

    // 一、文件夹
    const lib = abs(root, 0, 0, w, h, {});
    el(lib, { position: "absolute", left: m, top: m * 0.9, fontWeight: 900, fontSize: 40 * u, color: C.ink }, params.folder);
    const cols = wide ? 5 : 3, gap = 34 * u, cw = (w - 2 * m - gap * (cols - 1)) / cols, ch = cw * 1.28, top = m * 0.9 + 100 * u;
    const count = cols * Math.ceil((h - top) / (ch + gap)), pick = wide ? 1 : 4;
    const cell = (i) => ({ x: m + (i % cols) * (cw + gap), y: top + Math.floor(i / cols) * (ch + gap), w: cw, h: ch });
    const others = [];
    for (let i = 0; i < count; i++) {
      if (i === pick) continue;
      const c = cell(i), n = abs(lib, c.x, c.y, c.w, c.h, { background: C.panel, borderRadius: 14 * u });
      const kind = i % 4;
      if (kind === 0) for (let k = 0; k < 7; k++) abs(n, cw * 0.12, ch * (0.14 + k * 0.1), cw * [0.7, 0.6, 0.74, 0.42][k % 4], 7 * u, { background: C.line });
      if (kind === 1) for (let k = 0; k < 5; k++) abs(n, cw * (0.14 + k * 0.15), ch * (0.76 - [0.2, 0.36, 0.28, 0.46, 0.54][k]), cw * 0.09, ch * [0.2, 0.36, 0.28, 0.46, 0.54][k], { background: C.line });
      if (kind === 2) abs(n, cw * 0.12, ch * 0.12, cw * 0.76, ch * 0.42, { background: C.line });
      if (kind === 3) for (let k = 0; k < 12; k++) abs(n, cw * (0.12 + (k % 3) * 0.27), ch * (0.14 + Math.floor(k / 3) * 0.17), cw * 0.23, ch * 0.13, { background: C.line });
      others.push(n);
    }
    // 二、编辑页的界面；三、成果页的台面
    const edit = abs(root, 0, 0, w, h, { background: C.panel }), show = abs(root, 0, 0, w, h, { background: C.green });
    const P0 = cell(pick);
    const P1 = wide ? { x: w * 0.5 - h * 0.36, y: 70 * u, w: h * 0.72, h: h - 70 * u + 60 * u } : { x: m, y: 150 * u, w: w - 2 * m, h: h * 0.66 };
    const P2 = wide ? { x: w * 0.09, y: h * 0.5 - (w * 0.82 * 9) / 16 / 2 * 0.98, w: w * 0.82, h: ((w * 0.82 * 9) / 16) * 0.98 } : { x: m * 0.8, y: h * 0.14, w: w - 1.6 * m, h: h * 0.72 };
    const states = [{ ...P0, r: 14 * u, shadow: 16 * u }, { ...P1, r: 8 * u, shadow: 46 * u }, { ...P2, r: 26 * u, shadow: 110 * u }];
    const rail = wide ? 86 * u : 0;
    if (wide) { abs(edit, 0, 0, rail, h, { background: "#fff" }); for (let i = 0; i < 6; i++) abs(edit, rail * 0.32, 40 * u + i * 66 * u, rail * 0.36, rail * 0.36, { borderRadius: i % 2 ? "50%" : 6 * u, border: `${3 * u}px solid ${i === 1 ? C.green : C.line}` }); }
    const shell = el(root, { position: "absolute", background: "#fff", overflow: "hidden", zIndex: 3 });
    const page = (s) => abs(shell, 0, 0, s.w, s.h, { color: C.ink });

    const thumb = page(P0);
    pts.forEach((p, i) => { for (let k = 0; k < 2; k++) abs(thumb, cw * 0.12, ch * (0.36 + i * 0.18 + k * 0.065), cw * (k ? 0.5 : 0.76), 7 * u, { background: "#C6CFCA" }); });

    const ed = page(P1), ex = P1.w * 0.1, body = el(ed, { position: "absolute", left: ex, top: P1.h * (wide ? 0.21 : 0.2), width: P1.w * 0.8 });
    const paras = pts.map((p, i) => {
      const r = el(body, { position: "relative", marginBottom: 46 * u });
      const lead = el(r, { fontSize: (wide ? 40 : 46) * u, lineHeight: 1.5, position: "relative" });
      const mark = el(lead, { background: `linear-gradient(${C.lime},${C.lime}) no-repeat 0 60%`, backgroundSize: "0% 72%" }, p, "span");
      for (let k = 0; k < 3; k++) el(r, { height: 9 * u, marginTop: 13 * u, width: [94, 62, 88, 71, 90, 46][(i * 2 + k) % 6] + "%", background: "#E7ECE9" });
      return { r, mark };
    });

    const fin = page(P2), fx = P2.w * 0.065;
    const cards = pts.map((p, i) => {
      const n = pts.length, inner = P2.w - 2 * fx, g = 26 * u;
      const c = wide ? abs(fin, fx + i * ((inner - g * (n - 1)) / n + g), P2.h * 0.44, (inner - g * (n - 1)) / n, P2.h * 0.47, {})
        : abs(fin, fx, P2.h * (0.3 + i * 0.22), inner, P2.h * 0.2, {});
      set(c, { borderTop: `${6 * u}px solid ${C.ink}` });
      el(c, { fontWeight: 900, fontSize: (wide ? 92 : 78) * u, lineHeight: 1.25, color: C.green }, String(i + 1));
      fit(el(c, { lineHeight: 1.4, fontWeight: 900, width: "94%", textWrap: "balance" }, p), 9999, wide ? P2.h * 0.26 : P2.h * 0.12, 52 * u, 24 * u);
      return c;
    });
    const by = el(fin, { position: "absolute", left: fx, top: P2.h * (wide ? 0.3 : 0.2), fontSize: 30 * u, color: C.soft }, params.result);

    const title = el(shell, { position: "absolute", fontWeight: 900, whiteSpace: "nowrap", lineHeight: 1.2, color: C.ink, zIndex: 2 }, params.title);
    const len = Math.max(5, glyphs(params.title).reduce((n, c) => n + (c.charCodeAt(0) < 256 ? 0.58 : 1), 0));
    const titles = [{ x: cw * 0.12, y: ch * 0.13, size: Math.min((cw * 0.76) / len, 40 * u) }, { x: ex, y: P1.h * (wide ? 0.08 : 0.07), size: Math.min((P1.w * 0.8) / len, 66 * u) },
      { x: fx, y: P2.h * (wide ? 0.09 : 0.06), size: Math.min((P2.w - 2 * fx) / len, 128 * u) }];
    const T1 = 1.5, T2 = 5.7;
    const fx14 = AVSLook.effects.E014.create({ shell, states, pages: [thumb, ed, fin], title, titles, times: [[T1, T1 + 0.9], [T2, T2 + 1]] });

    // 指令条与指针
    const bar = el(root, { position: "absolute", zIndex: 5, background: C.ink, color: "#fff", borderRadius: 20 * u, padding: `${24 * u}px ${34 * u}px`, fontSize: 34 * u, whiteSpace: "nowrap", lineHeight: 1.3 });
    const ask = glyphs(params.ask).map((c) => el(bar, {}, c, "span"));
    set(bar, { left: (w - bar.offsetWidth) / 2 + "px", top: h - (wide ? 128 : 250) * u + "px" });
    const cur = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    cur.setAttribute("viewBox", "0 0 24 24");
    cur.innerHTML = '<path d="M4 2l15 11.2-6.6.9 3.9 7.4-3 1.5-3.8-7.5L4 20z" fill="#14211C" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/>';
    root.appendChild(cur);
    set(cur, { position: "absolute", left: 0, top: 0, width: 58 * u + "px", height: 58 * u + "px", zIndex: 6 });
    const click = { x: P0.x + cw * 0.62, y: P0.y + ch * 0.66 };

    return {
      seek(t) {
        fx14.seek(t);
        const a = seg(t, T1, T1 + 0.7), b = seg(t, T2, T2 + 0.8);
        others.forEach((n, i) => set(n, { transform: `translateY(${a * (30 + (i % 3) * 26) * u}px)`, opacity: 1 - a }));
        set(edit, { opacity: a, visibility: a > 0 ? "visible" : "hidden" });
        set(show, { clipPath: `inset(${100 - 100 * b}% 0 0 0)` });
        const press = seg(t, 1.2, 1.32) * (1 - seg(t, 1.36, 1.5));
        const k = seg(t, 0.25, 1.15, ease.io), out = seg(t, 1.6, 2.3);
        set(cur, { transform: `translate(${lerp(w * 0.72, click.x, k) + out * w * 0.2}px,${lerp(h * 0.94, click.y, k) + out * h * 0.6}px) scale(${1 - press * 0.16})`, opacity: 1 - out });
        shell.style.outline = t > 0.95 && t < T1 + 0.3 ? `${5 * u}px solid ${C.green}` : "none";
        const typed = seg(t, 2.7, 3.6, ease.lin) * ask.length;
        ask.forEach((n, i) => { n.style.opacity = i < typed ? 1 : 0; });
        const sent = seg(t, 5.35, 5.75, ease.in);
        set(bar, { transform: `translateY(${(1 - seg(t, 2.35, 2.75, ease.out)) * 320 * u + sent * 420 * u}px)` });
        paras.forEach((p, i) => { p.mark.style.backgroundSize = `${100 * seg(t, 3.75 + i * 0.42, 4.2 + i * 0.42, ease.io)}% 72%`; });
        cards.forEach((c, i) => set(c, { transform: `translateY(${(1 - seg(t, T2 + 0.62 + i * 0.13, T2 + 1.2 + i * 0.13, ease.out5)) * 90 * u}px)`, clipPath: `inset(0 ${100 - 100 * seg(t, T2 + 0.62 + i * 0.13, T2 + 1.1 + i * 0.13, ease.out)}% 0 0)` }));
        by.style.opacity = seg(t, T2 + 0.9, T2 + 1.3);
      },
      facts: () => ({ sameTitle: title.textContent === params.title }),
    };
  },
});
