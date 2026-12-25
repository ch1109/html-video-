/* 翻牌屏。翻页机理改自 HyperFrames 的 split-flap-board（Apache-2.0，HeyGen，c2ba85df19）：叶片按 180×p² 匀加速落下，一格一格往前翻，不减速。
 * 改动：支持中文和多行多页，翻过的字从版面用字里取，数字格只翻数字；重点词换色。
 * create({ root, x, y, w, h, pages: [[行, …], …], at: [秒, …], flap, stagger, hot: [词], colors }) → seek(t) */
AVSLook.effect("E121", {
  create({ root, x = 0, y = 0, w, h, pages, at, tallness = 1.24, flap = 0.075, stagger = 0.045, hot = [], colors = {} }) {
    const { el, set, glyphs, rng, clamp } = AVSLook, C = { cell: "#1b1f20", ink: "#f3ecdc", hot: "#ffbf47", ...colors };
    const rows = Math.max(...pages.map((p) => p.length)), grid = pages.map((p) => Array.from({ length: rows }, (_, r) => glyphs(p[r] || ""))), cols = Math.max(...grid.flat().map((r) => r.length), 1);
    const gap = Math.max(3, w * 0.0045), rowGap = gap * 3.2, cw = Math.min((w - gap * (cols - 1)) / cols, ((h - rowGap * (rows - 1)) / rows) / tallness), ch = cw * tallness, W = cols * cw + (cols - 1) * gap, H = rows * ch + (rows - 1) * rowGap;
    const box = el(root, { position: "absolute", left: x + (w - W) / 2, top: y + (h - H) / 2, width: W, height: H }), pool = [...new Set(grid.flat(2))].filter((c) => c.trim() && !/\d/.test(c)), digits = [..."0123456789"];
    const tone = grid.map((g) => g.map((r) => { const s = r.join(""), k = r.map(() => false); for (const word of hot) for (let i = s.indexOf(word); word && i >= 0; i = s.indexOf(word, i + 1)) for (let n = 0; n < glyphs(word).length; n++) k[i + n] = true; return k; }));
    const face = (cell, top, z) => { const f = el(cell, { position: "absolute", left: 0, width: "100%", height: "50%", top: top ? 0 : "50%", overflow: "hidden", borderRadius: top ? `${cw * .07}px ${cw * .07}px 0 0` : `0 0 ${cw * .07}px ${cw * .07}px`, background: top ? `linear-gradient(180deg, color-mix(in srgb, ${C.cell} 86%, #fff), ${C.cell})` : `linear-gradient(180deg, color-mix(in srgb, ${C.cell} 82%, #000), color-mix(in srgb, ${C.cell} 94%, #fff))`, transformOrigin: top ? "50% 100%" : "50% 0%", backfaceVisibility: "hidden", zIndex: z });
      const g = el(f, { position: "absolute", left: 0, width: "100%", top: top ? 0 : -ch / 2, height: ch, lineHeight: ch + "px", textAlign: "center", fontSize: cw * .78, fontWeight: 900, whiteSpace: "pre" }, ""); return { f, g }; };
    const cells = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const n = el(box, { position: "absolute", left: c * (cw + gap), top: r * (ch + rowGap), width: cw, height: ch, perspective: cw * 7 + "px", borderRadius: cw * .07, background: "#070809", boxShadow: `0 ${cw * .1}px ${cw * .22}px rgba(0,0,0,.5), inset 0 0 0 1px rgba(255,255,255,.05)` });
      const parts = [face(n, true, 1), face(n, false, 1), face(n, true, 3), face(n, false, 3)];
      el(n, { position: "absolute", left: 0, right: 0, top: ch / 2 - Math.max(1, cw * .013), height: Math.max(2, cw * .026), background: "#050606", zIndex: 5 });
      // 每一页各有一串要翻过的字：空白或上一页的字开头，中间随机几张，最后停在目标字
      const rand = rng(97 + r * 131 + c * 17), runs = []; let last = " ", lastHot = false;
      grid.forEach((g, p) => { const to = g[r][c] ?? " ", th = !!tone[p][r][c]; if (to === last && th === lastHot) { runs.push([[to, th]]); return; } const from = /\d/.test(to) ? digits : pool, k = p ? 3 + Math.floor(rand() * 4) : 5 + Math.floor(rand() * 5); runs.push([[last, lastHot], ...Array.from({ length: k }, () => [from[Math.floor(rand() * from.length)] ?? " ", false]), [to, th]]); last = to; lastHot = th; });
      cells.push({ parts, runs, delay: c * stagger + r * stagger * 1.6 });
    }
    const put = (p, [s, on]) => { if (p.g.textContent !== s) p.g.textContent = s; p.g.style.color = on ? C.hot : C.ink; }, off = (p) => { p.f.style.visibility = "hidden"; p.f.style.transform = ""; };
    const drop = (p, s, deg, k) => { put(p, s); set(p.f, { visibility: "visible", transform: `rotateX(${deg.toFixed(2)}deg)`, filter: `brightness(${(1 - .5 * Math.sin(k * Math.PI / 180)).toFixed(3)})` }); };
    const done = at.map((a, p) => a + Math.max(...cells.map((c) => c.delay + (c.runs[p].length - 1) * flap)));
    return { cells: { cw, ch, cols, rows, W, H }, done, seek(t) {
      let p = 0; while (p + 1 < at.length && t >= at[p + 1]) p++;
      for (const { parts: [top, bot, a, b], runs, delay } of cells) {
        const run = runs[p], raw = clamp((t - at[p] - delay) / flap, 0, run.length - 1), i = Math.floor(raw), f = raw - i, now = run[i], next = run[i + 1];
        if (!next || f <= 0) { put(top, now); put(bot, now); off(a); off(b); continue; }
        put(top, next); put(bot, now); const deg = 180 * f * f;
        if (deg < 90) { drop(a, now, -deg, deg); off(b); } else { drop(b, next, 180 - deg, deg); off(a); }
      }
    } };
  },
});
