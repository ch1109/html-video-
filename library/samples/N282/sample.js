/* N282 先比件数，再补总数：左边只画件数，右边只画比例，各有自己的零点和单位，绝不共用一把尺。
 * 0.3–1.9 秒件数长出；2.8–4.0 秒补上总数，一格一单，涂色的是退货，疏密一眼可见；
 * 5.1–6.2 秒涂色的格子收进比例条；6.5–7.2 秒按比例换位；7.5 秒起给结论并停住。总数超过 240 或不是整数时不画格子，只写数。
 * 缺总数的一行不参加排序，也不给比例；结论改为写明缺什么。 */
AVSLook.sample("N282", {
  duration: 10,
  create({ root, w, h, params: p, wide, tall }) {
    const { seg, ease, clamp, lerp } = AVSLook, X = AVSDraw, c = X.canvas(root, w, h), u = Math.min(w, h) / 1080;
    const COL = ["#1757a6", "#d9671f", "#2b7a5b", "#8a3f7c"], num = (s) => (/^\d+(\.\d+)?$/.test(s || "") ? Number(s) : null);
    const rows = p.rows.split("\n").map((l) => l.split(/[，,\t]/).map((x) => x.trim())).filter((r) => r[0] && num(r[1]) !== null).slice(0, 4)
      .map((r, i) => { const part = num(r[1]), total = num(r[2]), bad = total !== null && (total <= 0 || part > total); return { i, name: r[0].slice(0, 8), part, total: bad ? null : total, bad, rate: total !== null && !bad ? part / total : null, col: COL[i] }; });
    if (rows.length < 2) throw new Error("数据至少要两行，每行写：名称，件数，总数");
    const byPart = [...rows].sort((a, b) => b.part - a.part || a.i - b.i), known = rows.filter((r) => r.rate !== null).sort((a, b) => b.rate - a.rate || a.i - b.i), lack = rows.filter((r) => r.rate === null);
    const byRate = [...known, ...byPart.filter((r) => r.rate === null)];
    const pct = (x) => { const s = (x * 100).toFixed(1); return (s.endsWith(".0") ? s.slice(0, -2) : s) + "%"; };
    const maxPart = Math.max(...rows.map((r) => r.part)) || 1, maxRate = Math.max(0.001, ...known.map((r) => r.rate)); // 两把尺都从 0 起，最长一条占满
    const ink = X.luma(p.bg) < 0.35 ? "#f3f6f8" : "#13202b", soft = X.mix(p.bg, ink, 0.66), pale = X.mix(p.bg, ink, 0.16);
    let end;
    if (lack.length) end = `${lack.map((r) => r.name).join("、")}${lack.some((r) => r.bad) ? "的数对不上" : `缺${p.whole}总数`}，还不能下结论`;
    else if (known[0].rate === known[1].rate) end = "按比例看，前两名一样高";
    else { const k = known[1].rate ? known[0].rate / known[1].rate : 0; end = `按比例看，${known[0].name}更高` + (k >= 1.95 && Math.abs(k - Math.round(k)) < 0.05 ? `，是${known[1].name}的 ${Math.round(k)} 倍` : ""); }

    const m = (wide ? 104 : 72) * u, gap = (wide ? 120 : 70) * u, n = rows.length, titleY = (wide ? 150 : tall ? 220 : 130) * u;
    const footY = h - (tall ? 190 : wide ? 70 : 52) * u, endY = footY - (wide ? 92 : 80) * u, top = titleY + (wide ? 118 : tall ? 150 : 76) * u, bottom = endY - (wide ? 90 : 96) * u;
    const pw = wide ? (w - 2 * m - gap) / 2 : w - 2 * m, ph = wide ? bottom - top : (bottom - top - gap) / 2;
    const A = { x: m, y: top }, B = wide ? { x: m + pw + gap, y: top } : { x: m, y: top + ph + gap };
    const headH = (wide ? 74 : 64) * u, lane = (ph - headH) / n, bar = Math.min(lane * 0.46, 110 * u), ns = Math.min(lane * 0.24, 42 * u);
    const titleSize = X.fit(c, p.title, w - 2 * m, (wide ? 84 : 82) * u, 34 * u), endSize = X.fit(c, end, w - 2 * m, (wide ? 60 : 56) * u, 26 * u), span = pw - 180 * u;

    // 一格一单：所有行用同样大的格子，才能比疏密
    const most = Math.max(0, ...known.map((r) => r.total)), room = lane - ns * 1.5 - 14 * u, fits = (s) => Math.ceil(most / Math.floor((pw - 8 * u) / s)) * s <= room;
    const grid = known.length > 0 && most <= 240 && rows.every((r) => Number.isInteger(r.part) && Number.isInteger(r.total ?? 0));
    let cell = Math.min(room, 60 * u);
    while (grid && cell > 4 * u && !fits(cell)) cell -= u;
    const cols = Math.max(1, Math.floor((pw - 8 * u) / cell));

    const fade = (k, fn) => { c.save(); c.globalAlpha = clamp(k); fn(); c.restore(); };
    const head = (P, label, unit, k) => fade(k, () => { const q = X.text(c, label, P.x, P.y + 34 * u, (wide ? 38 : 36) * u, ink); X.text(c, unit, P.x + q + 18 * u, P.y + 34 * u, 26 * u, soft, { weight: 400 }); });
    const axis = (P, k) => { c.fillStyle = ink; c.fillRect(P.x, P.y + headH - 8 * u, 3 * u, (ph - headH + 8 * u) * k); };
    const name = (P, r, y, k, more, moreK) => { let q = 0; fade(k, () => { q = X.text(c, r.name, P.x + 18 * u, y + ns, ns, ink); }); if (more) fade(k * moreK, () => X.text(c, more, P.x + 18 * u + q + 20 * u, y + ns, ns * 0.86, soft, { weight: 400 })); };
    const strip = (P, r, y, len, k, value) => fade(k, () => { const by = y + ns * 1.5; c.fillStyle = r.col; c.fillRect(P.x + 3 * u, by, len, bar); X.text(c, value, P.x + 3 * u + len + 18 * u, by + bar / 2, bar * 0.66, ink, { base: "middle" }); });
    const blank = (r, y, k) => fade(k, () => {
      const by = y + ns * 1.5;
      c.strokeStyle = soft; c.lineWidth = 3 * u; c.setLineDash([12 * u, 10 * u]); c.strokeRect(B.x + 5 * u, by + 2 * u, span, bar - 4 * u); c.setLineDash([]);
      X.text(c, r.bad ? "数对不上，算不出比例" : "缺总数，算不出比例", B.x + 26 * u, by + bar / 2, Math.min(bar * 0.46, 34 * u), ink, { base: "middle", weight: 400 });
    });
    /** wipe：已经摆出多少格；g：涂色的格子收进比例条的进度。条的长短只由比例决定。 */
    const cells = (r, y, len, wipe, g) => {
      const by = y + ns * 1.5, d = cell * 0.82, step = Math.max(1, Math.floor(r.total / Math.max(1, r.part)));
      for (let q = 0; q < r.total; q++) {
        const shown = clamp(wipe * r.total - q), hot = q % step === 0 && q / step < r.part;
        if (!shown || (!hot && g === 1)) continue;
        const x0 = B.x + 8 * u + (q % cols) * cell, y0 = by + Math.floor(q / cols) * cell;
        c.globalAlpha = shown * (hot ? 1 : 1 - g); c.fillStyle = hot ? r.col : pale;
        if (hot) c.fillRect(lerp(x0, B.x + 3 * u + (q / step / r.part) * len, g), lerp(y0, by, g), lerp(d, len / r.part + 0.5, g), lerp(d, bar, g)); else c.fillRect(x0, y0, d, d);
      }
      c.globalAlpha = 1;
    };
    return {
      facts: () => ({ rows: rows.map((r) => ({ name: r.name, part: r.part, total: r.total, rate: r.rate === null ? null : pct(r.rate) })), byPart: byPart.map((r) => r.name), byRate: known.map((r) => r.name), end }),
      seek(t) {
        c.fillStyle = p.bg; c.fillRect(0, 0, w, h);
        fade(seg(t, 0.1, 0.6, ease.out), () => X.text(c, p.title, m, titleY, titleSize, ink));
        const a = seg(t, 0.3, 0.9, ease.out);
        head(A, `${p.part}多少`, `按${p.unit}数，从 0 起`, a); axis(A, a);
        byPart.forEach((r, k) => {
          const y = A.y + headH + k * lane, show = seg(t, 0.5 + k * 0.25, 0.9 + k * 0.25), g = seg(t, 0.6 + k * 0.25, 1.6 + k * 0.25, ease.io);
          name(A, r, y, show, r.total !== null ? `${p.whole} ${r.total} ${p.unit}` : r.bad ? "总数对不上" : `${p.whole}多少？没给`, seg(t, 2.8 + k * 0.3, 3.2 + k * 0.3, ease.out));
          strip(A, r, y, (r.part / maxPart) * span * g, show, g === 1 ? String(r.part) : String(Math.round(r.part * g)));
        });
        const on = grid ? seg(t, 2.8, 3.2, ease.out) : seg(t, 4.6, 5.2, ease.out), turn = grid ? seg(t, 5, 5.5) : on;
        if (on > 0) {
          if (grid) head(B, "把总数摊开看", `一格一${p.unit}，涂色的是${p.part}`, on * (1 - turn * 2));
          head(B, `每 100 ${p.unit}里${p.part}多少`, "百分比，从 0 起", grid ? turn * 2 - 1 : on); axis(B, turn);
          byPart.forEach((r, k) => {
            const y = B.y + headH + lerp(k, byRate.indexOf(r), seg(t, 6.5, 7.2)) * lane, show = grid ? seg(t, 2.9 + k * 0.3, 3.3 + k * 0.3) : on, g = seg(t, 5.3 + k * 0.2, 6.1 + k * 0.2), len = r.rate === null ? 0 : (r.rate / maxRate) * span;
            name(B, r, y, show, r.rate === null ? "" : `${r.part} ÷ ${r.total}`, turn);
            if (r.rate === null) blank(r, y, show);
            else if (!grid) strip(B, r, y, len * g, show, pct(r.rate * g));
            else if (g === 1) strip(B, r, y, len, 1, pct(r.rate));
            else cells(r, y, len, seg(t, 3 + k * 0.3, 3.9 + k * 0.3, ease.sine), g);
          });
        }
        const first = seg(t, 1.9, 2.3, ease.out) * (1 - seg(t, 7.2, 7.5)), last = seg(t, 7.5, 8, ease.out);
        fade(first, () => X.text(c, byPart[0].part === byPart[1].part ? "只看数量，分不出高低" : `只看数量，${byPart[0].name}更多`, m, endY, Math.min(endSize, 48 * u), soft, { weight: 400 }));
        fade(last, () => X.text(c, end, m, endY + (1 - last) * 14 * u, endSize, ink));
        X.text(c, p.source, m, footY, 24 * u, soft, { weight: 400 });
      },
    };
  },
});
