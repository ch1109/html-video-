/* S193 对象接力：同一份文档携带前后两段素材，从文件夹里的缩略图，变成编辑页，再变成能拿出去讲的成果页。镜头不切，文档始终在场。 */
AVSLook.sample("S193", {
  duration: 10,
  async create({ root, w, h, params, wide }) {
    const { el, set, seg, ease, lerp, fit, glyphs } = AVSLook, X = AVSDraw;
    const C = { desk: "#DDE3DF", panel: "#EDF1EE", ink: "#14211C", soft: "#74827B", line: "#D5DCD8", green: "#0B6B4C", lime: "#D6F26B" };
    root.style.background = C.desk;
    const u = Math.min(w, h) / 1080, pts = [params.p1, params.p2, params.p3].filter(Boolean);
    const m = 64 * u, abs = (p, x, y, W, H, css) => el(p, { position: "absolute", left: x, top: y, width: W, height: H, ...css });

    // 确定性加载前后两段素材，留空时回退为简约双色几何底，避免异步解码抖动
    const loadImg = async (src, accent) => {
      if (src) return X.load(src);
      return X.paint(960, 600, (g, pw, ph) => {
        const bg = g.createLinearGradient(0, 0, pw, ph);
        bg.addColorStop(0, accent[0]);
        bg.addColorStop(1, accent[1]);
        g.fillStyle = bg;
        g.fillRect(0, 0, pw, ph);
        g.fillStyle = "rgba(255,255,255,0.22)";
        g.beginPath();
        g.arc(pw * 0.72, ph * 0.36, Math.min(pw, ph) * 0.28, 0, Math.PI * 2);
        g.fill();
      });
    };
    const [imFrom, imTo] = await Promise.all([
      loadImg(params.from, ["#1C4E3C", "#0B2920"]),
      loadImg(params.to, ["#D8E2D7", "#99B3A5"]),
    ]);
    const paintBox = (parent, im, x, y, W, H, radius = 12 * u) => {
      const cv = el(parent, { position: "absolute", left: x, top: y, width: W, height: H, borderRadius: radius, display: "block" }, null, "canvas");
      cv.width = Math.max(1, Math.round(W));
      cv.height = Math.max(1, Math.round(H));
      const g = cv.getContext("2d");
      X.cover(g, im, 0, 0, cv.width, cv.height);
      return cv;
    };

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
    const P1 = wide ? { x: w * 0.5 - h * 0.38, y: 60 * u, w: h * 0.76, h: h - 60 * u + 40 * u } : { x: m, y: 140 * u, w: w - 2 * m, h: h * 0.69 };
    const P2 = wide ? { x: w * 0.09, y: h * 0.5 - (w * 0.82 * 9) / 16 / 2 * 0.98, w: w * 0.82, h: ((w * 0.82 * 9) / 16) * 0.98 } : { x: m * 0.8, y: h * 0.13, w: w - 1.6 * m, h: h * 0.74 };
    const states = [{ ...P0, r: 14 * u, shadow: 16 * u }, { ...P1, r: 8 * u, shadow: 46 * u }, { ...P2, r: 26 * u, shadow: 110 * u }];
    const rail = wide ? 86 * u : 0;
    if (wide) {
      abs(edit, 0, 0, rail, h, { background: "#fff" });
      for (let i = 0; i < 6; i++) abs(edit, rail * 0.32, 40 * u + i * 66 * u, rail * 0.36, rail * 0.36, { borderRadius: i % 2 ? "50%" : 6 * u, border: `${3 * u}px solid ${i === 1 ? C.green : C.line}` });
    }
    const shell = el(root, { position: "absolute", background: "#fff", overflow: "hidden", zIndex: 3 });
    const page = (s) => abs(shell, 0, 0, s.w, s.h, { color: C.ink });

    // 缩略图页：携带前一段素材封面
    const thumb = page(P0);
    paintBox(thumb, imFrom, cw * 0.12, ch * 0.3, cw * 0.76, ch * 0.34, 8 * u);
    pts.forEach((_p, i) => {
      abs(thumb, cw * 0.12, ch * (0.71 + i * 0.08), cw * [0.76, 0.58, 0.68][i % 3], 6 * u, { background: "#C6CFCA" });
    });

    // 编辑页：前一段素材随外壳展开为文档头图，正文逐条划线标注
    const ed = page(P1), ex = P1.w * 0.09, ew = P1.w * 0.82;
    const edHeroY = P1.h * (wide ? 0.175 : 0.155), edHeroH = P1.h * (wide ? 0.24 : 0.22);
    const edHero = paintBox(ed, imFrom, ex, edHeroY, ew, edHeroH, 10 * u);
    // 顶部角标清晰标识“前段原件”
    const edTag = el(ed, { position: "absolute", left: ex + 14 * u, top: edHeroY + 12 * u, padding: `${5 * u}px ${12 * u}px`, borderRadius: 999, background: "rgba(20,33,28,0.72)", color: "#fff", fontSize: 20 * u, fontWeight: 700, lineHeight: 1.2 }, "前段素材");
    const body = el(ed, { position: "absolute", left: ex, top: edHeroY + edHeroH + 28 * u, width: ew });
    const paras = pts.map((p, i) => {
      const r = el(body, { position: "relative", marginBottom: (wide ? 28 : 34) * u });
      const lead = el(r, { fontSize: (wide ? 32 : 40) * u, lineHeight: 1.45, position: "relative" });
      const mark = el(lead, { background: `linear-gradient(${C.lime},${C.lime}) no-repeat 0 60%`, backgroundSize: "0% 72%" }, p, "span");
      for (let k = 0; k < 2; k++) el(r, { height: 7 * u, marginTop: 10 * u, width: [92, 60, 84, 68, 88, 48][(i * 2 + k) % 6] + "%", background: "#E7ECE9" });
      return { r, mark };
    });

    // 成果页：接力呈现后一段素材主视觉，与 3 条整理结果并排/上下呼应
    const fin = page(P2), fx = P2.w * 0.065;
    const toBox = wide
      ? { x: P2.w - fx - P2.w * 0.34, y: P2.h * 0.09, w: P2.w * 0.34, h: P2.h * 0.3 }
      : { x: fx, y: P2.h * 0.23, w: P2.w - 2 * fx, h: P2.h * 0.25 };
    const finHero = paintBox(fin, imTo, toBox.x, toBox.y, toBox.w, toBox.h, 14 * u);
    const finTag = el(fin, { position: "absolute", left: toBox.x + 14 * u, top: toBox.y + 12 * u, padding: `${5 * u}px ${12 * u}px`, borderRadius: 999, background: "rgba(11,107,76,0.88)", color: "#fff", fontSize: 20 * u, fontWeight: 700, lineHeight: 1.2 }, "后段素材");

    const cards = pts.map((p, i) => {
      const n = pts.length, inner = P2.w - 2 * fx, g = 26 * u;
      const c = wide ? abs(fin, fx + i * ((inner - g * (n - 1)) / n + g), P2.h * 0.45, (inner - g * (n - 1)) / n, P2.h * 0.46, {})
        : abs(fin, fx, P2.h * (0.52 + i * 0.155), inner, P2.h * 0.14, {});
      set(c, { borderTop: `${6 * u}px solid ${C.ink}` });
      el(c, { fontWeight: 900, fontSize: (wide ? 84 : 58) * u, lineHeight: 1.22, color: C.green }, String(i + 1));
      fit(el(c, { lineHeight: 1.38, fontWeight: 900, width: "94%", textWrap: "balance" }, p), 9999, wide ? P2.h * 0.26 : P2.h * 0.08, (wide ? 48 : 40) * u, 22 * u);
      return c;
    });
    const by = el(fin, { position: "absolute", left: fx, top: P2.h * (wide ? 0.285 : 0.165), fontSize: (wide ? 30 : 28) * u, color: C.soft }, params.result);

    // 主标题跨三态连续等比位移放大，不重新出现
    const title = el(shell, { position: "absolute", fontWeight: 900, whiteSpace: "nowrap", lineHeight: 1.2, color: C.ink, zIndex: 2 }, params.title);
    const len = Math.max(5, glyphs(params.title).reduce((n, c) => n + (c.charCodeAt(0) < 256 ? 0.58 : 1), 0));
    const finTitleMaxW = wide ? P2.w * 0.5 : P2.w - 2 * fx;
    const titles = [
      { x: cw * 0.12, y: ch * 0.11, size: Math.min((cw * 0.76) / len, 38 * u) },
      { x: ex, y: P1.h * (wide ? 0.07 : 0.06), size: Math.min(ew / len, 62 * u) },
      { x: fx, y: P2.h * (wide ? 0.095 : 0.055), size: Math.min(finTitleMaxW / len, (wide ? 112 : 96) * u) },
    ];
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
        const heroIn = seg(t, T1 + 0.35, T1 + 0.95, ease.out);
        set(edHero, { clipPath: `inset(0 ${100 - 100 * heroIn}% 0 0)` });
        edTag.style.opacity = heroIn;
        const finIn = seg(t, T2 + 0.55, T2 + 1.15, ease.out5);
        set(finHero, { clipPath: `inset(0 ${100 - 100 * finIn}% 0 0)`, transform: `scale(${lerp(1.06, 1, finIn)})` });
        finTag.style.opacity = seg(t, T2 + 0.85, T2 + 1.25);
        cards.forEach((c, i) => set(c, { transform: `translateY(${(1 - seg(t, T2 + 0.62 + i * 0.13, T2 + 1.2 + i * 0.13, ease.out5)) * 90 * u}px)`, clipPath: `inset(0 ${100 - 100 * seg(t, T2 + 0.62 + i * 0.13, T2 + 1.1 + i * 0.13, ease.out)}% 0 0)` }));
        by.style.opacity = seg(t, T2 + 0.9, T2 + 1.3);
      },
      facts: () => ({ sameTitle: title.textContent === params.title, hasFrom: Boolean(imFrom), hasTo: Boolean(imTo) }),
    };
  },
});
