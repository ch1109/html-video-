/* 贴纸小票：一笔钱拆成一枚枚硬币，镜头沿着一张长小票一路往下走，最后拉远露出整张小票。
 * 大画布一镜到底、贴纸拍落、硬币排成图表、收尾拉远揭开载体，这套做法改自 mg-styles-15 的 19-paperclip
 * （MIT License，Copyright (c) 2026 Vincent Wei）。镜头换算用 van Wijk 平滑缩放公式。版式、内容、贴纸、数据逻辑为本库重写。 */
AVSLook.sample("S240", { duration: 30, async create(ctx) {
  const { clamp, lerp, el, fit, rng } = AVSLook, P = ctx.params, T = ctx.tall;
  await Promise.all([["900", "Archivo"], ["700", "Archivo"], ["400", "Noto Sans SC"], ["900", "Noto Sans SC"]].map(([w, f]) => document.fonts.load(`${w} 40px "${f}"`, "字元 0123")));
  // ---------------------------------------------------------------- 时间表（秒）。配乐脚本读同一行
  const Q = {"hero":0.32,"line1":0.36,"line2":0.62,"mark":1.35,"slots":[1.55,2.75],"tag":3.0,"toB":[4.1,4.95],"parts":[5.5,6.25,7.0,7.75,8.5],"sum":9.35,"peel":10.35,"toC":[10.55,11.35],"rows":11.3,"spend":[12.0,12.75,13.5,14.25,15.0],"left":15.75,"lift":16.75,"toD":[16.85,17.75],"ring":19.75,"pill":21.35,"toE":[21.55,22.4],"land":22.45,"times":22.95,"equals":23.45,"days":[23.9,25.3],"toEnd":[26.35,27.35],"slam":27.5,"head":27.85,"note":28.25};
  const NUM = '"Archivo"', CJK = '"Noto Sans SC",sans-serif';
  const INK = P.ink, PAPER = P.paper, HOT = P.accent, SOFT = "#8d8175", LINE = "#c9bda9";
  const COLORS = ["#3f5d78", "#a8503a", "#8a6240", "#5d7a55", "#7c6b93"];
  // ---------------------------------------------------------------- 账目
  const price = Math.round(P.price);
  const items = [1, 2, 3, 4, 5].map((i) => ({ name: P[`n${i}`], v: Math.round(P[`v${i}`]), icon: P[`i${i}`], c: COLORS[i - 1] })).filter((d) => d.name && d.v > 0);
  const spent = items.reduce((s, d) => s + d.v, 0), left = price - spent, perDay = left * P.cups, month = perDay * 30;
  const fmt = (n) => (n < 0 ? "−" : "") + String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+$)/g, ",");
  const say = (s) => s.replace(/\{价\}/g, fmt(price)).replace(/\{剩\}/g, fmt(left)).replace(/\{月\}/g, fmt(month)).replace(/\{杯\}/g, fmt(P.cups));
  let used = 0;
  items.forEach((d) => { d.from = Math.min(used, price); used += d.v; d.to = Math.min(used, price); });
  const keep = { name: P.leftName, v: Math.max(0, left), c: HOT, from: Math.min(used, price), to: price, left: true };
  const bars = [...items, keep], at = (i, a) => a[Math.min(i, a.length - 1)];
  // ---------------------------------------------------------------- 缓动
  const p = (t, a, d) => clamp((t - a) / d), oC = (u) => 1 - (1 - u) ** 3, oX = (u) => (u >= 1 ? 1 : 1 - 2 ** (-10 * u)), ioC = (u) => (u < .5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2);
  const oB = (u, s = 1.7) => 1 + (s + 1) * (u - 1) ** 3 + s * (u - 1) ** 2, wob = (dt, f = 4.5, k = 10) => (dt < 0 ? 0 : Math.exp(-k * dt) * Math.cos(2 * Math.PI * f * dt));
  const mix = (a, b, u) => { const h = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)), A = h(a), B = h(b); return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], u)))})`; };
  const slap = (t, land, d = .2, amp = .34) => { const q = (t - land + d) / d; if (q < 0) return { o: 0, s: 1 + amp, r: 7, up: 1 }; if (q < 1) { const L = 1 - q * q; return { o: clamp(q * 5), s: 1 + amp * L, r: 7 * L, up: L }; } const w = wob(t - land); return { o: 1, s: 1 - .045 * w, r: -1.1 * w, up: 0 }; };
  const drop = (up, a = .3) => `drop-shadow(0 ${(5 + 30 * up).toFixed(1)}px ${(8 + 30 * up).toFixed(1)}px rgba(48,30,16,${(a - .1 * up).toFixed(3)}))`;
  // ---------------------------------------------------------------- 舞台与小票
  const VW = T ? 1080 : 1920, VH = T ? 1920 : 1080, S = Math.min(ctx.w / VW, ctx.h / VH);
  const W = T ? 1220 : 2160, GAP = T ? 2120 : 1240, Y = [0, 1, 2, 3, 4].map((i) => i * GAP), TOP = T ? -1060 : -700, BOT = Y[4] + (T ? 1480 : 920);
  AVSLook.set(ctx.root, { background: "#241812" });
  const table = el(ctx.root, { position: "absolute", inset: "0", background: "radial-gradient(120% 90% at 30% 20%, #4a3326 0%, #2b1c14 55%, #160d09 100%)" });
  table.dataset.role = "table";
  const view = el(ctx.root, { position: "absolute", left: (ctx.w - VW * S) / 2, top: (ctx.h - VH * S) / 2, width: VW, height: VH, transformOrigin: "0 0", transform: `scale(${S})`, fontFamily: CJK, color: INK });
  const NS = "http://www.w3.org/2000/svg", sv = (tag, a, par) => { const n = document.createElementNS(NS, tag); for (const k in a) n.setAttribute(k, a[k]); par.appendChild(n); return n; };
  const defs = sv("svg", { width: 0, height: 0, style: "position:absolute" }, view), blurF = sv("filter", { id: "s240mb", x: "-5%", y: "-5%", width: "110%", height: "110%" }, defs), blur = sv("feGaussianBlur", { stdDeviation: "0 0" }, blurF);
  const cam = el(view, { position: "absolute", left: 0, top: 0, width: VW, height: VH }), world = el(cam, { position: "absolute", left: 0, top: 0, width: 0, height: 0, transformOrigin: "0 0" });
  const abs = (x, y, css = {}, text = null, par = world) => el(par, { position: "absolute", left: x, top: y, ...css }, text);
  // 纸：锯齿上下边、细纸纹、淡淡的褶
  const teeth = 36, zig = (y, d) => Array.from({ length: Math.floor(W / teeth) + 1 }, (_, i) => `${i * teeth}px ${y + (i % 2 ? d : 0)}px`), H = BOT - TOP;
  abs(-W / 2 + 14, TOP + 26, { width: W - 28, height: H - 52, boxShadow: "0 60px 190px 30px rgba(8,4,2,.75), 0 18px 50px rgba(8,4,2,.6)" });
  const paper = abs(-W / 2, TOP, { width: W, height: H, background: PAPER, clipPath: `polygon(${[...zig(0, 20), ...zig(H, -20).reverse()].join(",")})` });
  { const c = document.createElement("canvas"); c.width = c.height = 220; const g = c.getContext("2d"), im = g.createImageData(220, 220), r = rng(7); for (let i = 0; i < im.data.length; i += 4) { const v = r(); im.data[i] = 90; im.data[i + 1] = 60; im.data[i + 2] = 30; im.data[i + 3] = v * v * 17; } g.putImageData(im, 0, 0); el(paper, { position: "absolute", inset: "0", backgroundImage: `url(${c.toDataURL()})` }); }
  el(paper, { position: "absolute", inset: "0", background: "linear-gradient(90deg,rgba(80,50,20,.13),rgba(80,50,20,0) 7%,rgba(80,50,20,0) 93%,rgba(80,50,20,.13))" });
  Y.slice(1).forEach((y) => abs(-W / 2 + 70, y - GAP / 2, { width: W - 140, borderTop: `4px dashed ${LINE}` }));
  // 贴纸
  const imgs = [], sticker = (name, size, z = 5, par = world) => { const n = el(par, { position: "absolute", left: 0, top: 0, width: size, height: size, zIndex: z, opacity: 0 }, null, "img"); n.src = name.startsWith("data:") ? name : ctx.asset(ICON[name] + ".webp"); n.alt = ""; imgs.push(n); return { n, size }; };
  const ICON = { "咖啡": "coffee", "咖啡豆": "beans", "店铺": "store", "房子": "home", "厨师": "cook", "牛奶": "milk", "手机": "phone", "电动车": "scooter", "插头": "plug", "奶茶": "bubbletea", "购物袋": "bag", "货车": "truck", "纸箱": "box", "写字楼": "building", "小票": "receipt", "灯泡": "bulb", "热汤": "pot", "喇叭": "megaphone", "女士": "woman", "先生": "man", "银行卡": "card", "面包": "bread", "冷饮": "cup", "日历": "calendar", "工具": "tools", "钥匙": "key", "废纸篓": "trash", "飞走的钱": "money", "笑脸": "smile" };
  const pose = (s, x, y, k, r, o, up = 0, a) => { s.n.style.opacity = o; if (o > 0) { s.n.style.transform = `translate(${(x - s.size / 2).toFixed(2)}px,${(y - s.size / 2).toFixed(2)}px) rotate(${r.toFixed(3)}deg) scale(${k.toFixed(4)})`; s.n.style.filter = drop(up, a); } };
  // 硬币：金色是还在手里的钱，花掉的变成那一项的颜色
  const GOLD = ["#ffd866", "#f3a83c", "#c9781f"];
  const coin = (d, z = 6) => { const n = el(world, { position: "absolute", left: 0, top: 0, width: d, height: d, borderRadius: "50%", zIndex: z, opacity: 0, display: "grid", placeItems: "center", font: `900 ${d * .5}px/1 ${NUM}`, color: "#8a4b12" }, "1"); return n; };
  const face = (n, d, c) => { n.style.background = c ? c : `linear-gradient(155deg,${GOLD[0]},${GOLD[1]})`; n.style.boxShadow = `inset 0 0 0 ${d * .045}px ${c ? "rgba(255,255,255,.0)" : GOLD[2]}, inset 0 0 0 ${d * .1}px ${c ? "rgba(255,255,255,.16)" : "#ffe9a8"}, 0 ${d * .03}px ${d * .07}px rgba(48,30,16,.32)`; n.style.color = c ? "rgba(255,255,255,.92)" : "#8a4b12"; };
  const hole = (x, y, d) => abs(x - d / 2, y - d / 2, { width: d, height: d, borderRadius: "50%", border: `${Math.max(2, d * .028)}px dashed ${LINE}`, opacity: 0, zIndex: 2 });
  const title = (sec, no, text) => { const x = T ? -460 : -860, y = Y[sec] - (T ? 850 : 482), n = abs(x, y, { whiteSpace: "nowrap", font: `900 ${T ? 46 : 40}px/1 ${CJK}`, zIndex: 9 }); const a = el(n, { display: "inline-block", font: `900 ${T ? 40 : 34}px/1 ${NUM}`, background: INK, color: PAPER, padding: "8px 14px 7px", borderRadius: 8, marginRight: 18, verticalAlign: "3px" }, no, "span"); n.append(text); return n; };
  const rise = (n, t, a, d = .45, dy = 26) => { const u = oC(p(t, a, d)); n.style.opacity = u; n.style.transform = `translateY(${((1 - u) * dy).toFixed(2)}px)`; };
  const U = [], hx = T ? 0 : 560, hy0 = T ? 30 : -10, HS = T ? 700 : 640; // 主角在标题段的位置和大小，下一段要从这里接走

  // ================================================================ 一、标题
  { const x = T ? -460 : -830, fs = T ? 116 : 138, wmax = T ? 940 : 1110;
    const kick = abs(x, T ? -800 : -358, { font: `700 ${T ? 40 : 34}px/1 ${CJK}`, whiteSpace: "nowrap", color: INK });
    el(kick, { display: "inline-block", width: 22, height: 22, borderRadius: "50%", background: HOT, marginRight: 16, verticalAlign: "-1px" }, null, "span"); kick.append(P.kicker);
    const lines = [say(P.line1), say(P.line2)].map((s, i) => { const m = abs(x - 12, (T ? -720 : -290) + i * fs * 1.3, { width: wmax + 24, height: fs * 1.36, overflow: "hidden" }), inner = el(m, { position: "absolute", left: 12, top: fs * .06, whiteSpace: "nowrap", font: `900 ${fs}px/1.2 ${CJK}`, letterSpacing: "-.01em" }); const mark = el(inner, { position: "absolute", height: fs * .24, bottom: fs * .1, background: HOT, transformOrigin: "0 50%", transform: "scaleX(0)", borderRadius: 3 }), tx = el(inner, { position: "relative", display: "inline-block" }, s, "span"); inner.style.width = wmax + "px"; return { inner, tx, mark, s }; });
    const size = Math.min(...lines.map((l) => { let f = fs; while (l.tx.offsetWidth > wmax && f > 48) { f -= 2; l.inner.style.fontSize = f + "px"; } if (l.tx.offsetWidth > wmax) AVSLook.overflow.push(l.s.slice(0, 20)); return f; }));
    lines.forEach((l) => { l.inner.style.fontSize = size + "px"; const hit = P.mark && l.s.indexOf(P.mark); if (P.mark && hit >= 0) { const r = document.createRange(), n = l.tx.firstChild; r.setStart(n, hit); r.setEnd(n, hit + P.mark.length); const b = r.getBoundingClientRect(), o = l.tx.getBoundingClientRect(); l.mark.style.left = (b.left - o.left) / S - 6 + "px"; l.mark.style.width = b.width / S + 12 + "px"; l.on = true; } });
    const sub = abs(x, T ? 760 : price > 34 ? 344 : 300, { font: `500 ${T ? 42 : 34}px/1.4 ${CJK}`, color: "#6d6056", width: wmax }, say(P.sub));
    const hy = hy0, hero = sticker(P.photo || P.hero, HS, 8);
    const tag = abs(hx + (T ? 180 : 130), hy - (T ? 380 : 336), { zIndex: 9, opacity: 0, background: HOT, color: "#fff", border: "10px solid #fffdf8", borderRadius: 999, padding: "16px 34px 14px", font: `900 ${T ? 96 : 84}px/1 ${NUM}`, whiteSpace: "nowrap", transformOrigin: "50% 50%" }); el(tag, { fontSize: ".62em", marginRight: 4 }, P.cur, "span"); tag.append(fmt(price));
    // 一元一枚，落进格子
    const per = Math.ceil(price / 2) > (T ? 15 : 17) ? Math.ceil(price / 3) : Math.ceil(price / 2), pit = Math.min(T ? 66 : 62, wmax / per), d = pit * .84, cs = Array.from({ length: price }, (_, i) => { const cx = x + d / 2 + (i % per) * pit, cy = (T ? 560 : 138) + Math.floor(i / per) * pit; const c = coin(d); face(c, d); return { c, h: hole(cx, cy, d), cx, cy, t: lerp(Q.slots[0], Q.slots[1], price > 1 ? i / (price - 1) : 0) }; });
    U.push((t) => {
      rise(kick, t, .1, .4, 18);
      lines.forEach((l, i) => { l.inner.style.transform = `translateY(${((1 - oX(p(t, at(i, [Q.line1, Q.line2]), .55))) * 116).toFixed(2)}%)`; if (l.on) l.mark.style.transform = `scaleX(${ioC(p(t, Q.mark, .34))})`; });
      const u = p(t, Q.hero - .3, .3), fall = u < 1 ? 1 - u * u : 0, w = wob(t - Q.hero, 4, 9), fl = oC(p(t, .7, .6)) * (1 - oC(p(t, Q.toB[0], .3)));
      pose(hero, hx, hy - fall * 460 - 7 * fl * Math.sin((t - .7) * 2.3), 1 + .16 * fall - .03 * w, -4 - 13 * fall - 1.3 * w + 1.1 * fl * Math.sin((t - .7) * 1.7), t >= Q.toB[0] && t < Q.toEnd[0] ? 0 : clamp(u * 6), Math.max(fall, .12 * fl));
      const s = slap(t, Q.tag, .18, .7); tag.style.opacity = s.o; tag.style.transform = `rotate(${(7 + s.r).toFixed(2)}deg) scale(${s.s.toFixed(4)})`; tag.style.filter = drop(s.up);
      cs.forEach((o, i) => { o.h.style.opacity = oC(p(t, .9 + i * .012, .25)); const q = p(t, o.t - .2, .2), f = 1 - q * q, b = wob(t - o.t, 5, 14); o.c.style.opacity = clamp(q * 5); o.c.style.transform = `translate(${o.cx - d / 2}px,${(o.cy - d / 2 - f * 150).toFixed(2)}px) scale(${(1 + .3 * f + .06 * b).toFixed(3)},${(1 + .3 * f - .1 * b).toFixed(3)})`; });
      rise(sub, t, 2.2, .5, 18);
    }); }

  // ================================================================ 二、拆开看
  const pills = []; // 五个金额，从这一段撕下来，飞去下一段
  { const y0 = Y[1], head = title(1, "01", P.s1), hs = T ? 460 : 430, hy = y0 + (T ? -20 : -52), hero = sticker(P.photo || P.hero, hs, 7);
    const SP = T ? [[-300, -430, "U"], [300, -430, "U"], [-320, 330, "D"], [320, 330, "D"], [0, 590, "D"]] : [[-450, -250, "L"], [450, -250, "R"], [-480, 196, "L"], [480, 196, "R"], [-46, 372, "R2"]];
    const svg = sv("svg", { width: 10, height: 10, style: `position:absolute;left:0;top:0;overflow:visible;z-index:3` }, world), ss = T ? 270 : 300;
    const parts = items.map((d, i) => { const [dx, dy, side] = SP[i], x = dx, y = y0 + dy, s = sticker(d.icon, side === "R2" ? 210 : ss, 6), L = Math.hypot(x, y - hy), ux = x / L, uy = (y - hy) / L, r0 = hs * .47, r1 = L - s.size * .46;
      const bend = 34 * (i % 2 ? 1 : -1), mx = ux * (r0 + r1) / 2 - uy * bend, my = hy + uy * (r0 + r1) / 2 + ux * bend, line = sv("path", { d: `M${ux * r0} ${hy + uy * r0} Q${mx} ${my} ${ux * r1} ${hy + uy * r1}`, fill: "none", stroke: INK, "stroke-width": 5, "stroke-linecap": "round", "stroke-dasharray": "2 15" }, svg), mask = null;
      const name = abs(0, 0, { font: `900 ${T ? 50 : 54}px/1.1 ${CJK}`, whiteSpace: "nowrap", zIndex: 8 }, d.name), wmax = T ? 272 : 250; let f = T ? 50 : 54; while (name.offsetWidth > wmax && f > 26) { f -= 2; name.style.fontSize = f + "px"; } if (name.offsetWidth > wmax + 1) AVSLook.overflow.push(d.name);
      const pw = 128, ph = 74, off = s.size / 2 + 22; let nx, ny, px, py;
      if (side === "L") { nx = x - off - name.offsetWidth; ny = y - 66; px = x - off - pw / 2; py = y + 42; } else if (side === "D" || side === "U") { const w = name.offsetWidth + 18 + pw; nx = clamp(x - w / 2, -462, 462 - w); ny = side === "D" ? y + s.size / 2 + 14 : y - s.size / 2 - 74; px = nx + name.offsetWidth + 18 + pw / 2; py = ny + 30; } else { nx = x + off; ny = y - 66; px = x + off + pw / 2; py = y + 42; }
      name.style.left = nx + "px"; name.style.top = ny + "px";
      const pill = el(world, { position: "absolute", left: 0, top: 0, width: pw, height: ph, borderRadius: 14, background: d.c, color: "#fff", font: `900 50px/${ph}px ${NUM}`, textAlign: "center", zIndex: 30, opacity: 0 }); el(pill, { fontSize: ".66em", marginRight: 3 }, P.cur, "span"); pill.append(fmt(d.v));
      pills.push({ n: pill, w: pw, h: ph, x: px, y: py }); return { s, x, y, line, len: line.getTotalLength(), name, land: at(i, Q.parts), side, r: [-5, 4, 5, -4, 3][i], shown: [ux, uy] }; });
    const sum = abs(T ? -460 : 620, y0 + (T ? -780 : -492), { font: `700 ${T ? 44 : 36}px/1.2 ${CJK}`, whiteSpace: "nowrap", color: INK }); sum.append("一共 "); el(sum, { font: `900 ${T ? 66 : 56}px/1 ${NUM}`, color: HOT }, fmt(spent), "span"); sum.append(" " + P.money);
    U.push((t) => {
      rise(head, t, Q.toB[1] - .25, .4);
      const g = p(t, Q.toB[0], Q.toB[1] - Q.toB[0]), e = ioC(g), up = Math.sin(Math.PI * Math.min(1, g * 1.08)), w = wob(t - Q.toB[1], 4, 9) * (g >= 1), beat = Q.parts.slice(0, items.length).reduce((a, q) => a + .05 * wob(t - q + .34, 3.4, 9) * (t > q - .34 ? 1 : 0), 0);
      pose(hero, lerp(hx, 0, e), lerp(hy0, hy, e), lerp(HS / hs, 1, e) * (1 + .1 * up - .05 * w + beat), -4 + e - 9 * up - 1.2 * w, t >= Q.toB[0] ? 1 : 0, Math.max(0, up) * .9);
      parts.forEach((q) => { const t0 = q.land - .42, u = p(t, t0, .42), e = oC(u), arc = Math.sin(Math.PI * u), w = wob(t - q.land, 4, 9);
        pose(q.s, lerp(0, q.x, e), lerp(hy, q.y, e) - arc * 70, lerp(.35, 1, oB(u, 1.25)) - .035 * w, lerp(q.x > 0 ? 24 : -24, q.r, e) - 1.6 * w, clamp(u * 7), u < 1 ? .75 * (1 - e) + .3 * arc : 0);
        const lu = oC(p(t, q.land - .1, .35)); q.line.style.opacity = lu; q.line.setAttribute("stroke-dasharray", "2 15"); q.line.style.clipPath = "none"; q.line.setAttribute("stroke-dashoffset", (-40 * (1 - lu)).toFixed(1));
        const nu = oC(p(t, q.land + .06, .3)); q.name.style.opacity = nu; q.name.style.transform = `translate(${q.side === "L" ? (1 - nu) * 30 : q.side === "D" || q.side === "U" ? 0 : (nu - 1) * 30}px,${q.side === "D" ? (1 - nu) * 18 : 0}px)`; });
      rise(sum, t, Q.sum, .4);
    });
    parts.forEach((q, i) => { pills[i].pop = q.land + .18; }); }

  // ================================================================ 三、一枚一枚数
  const y2 = Y[2], area = T ? { x: 0, y: y2 + 30, w: 930, h: 840 } : { x: -330, y: y2 + 34, w: 1060, h: 790 };
  let cols = 1; { let best = 0; for (let c = 1; c <= price; c++) { const k = Math.min(area.w / c, area.h / Math.ceil(price / c)); if (k > best + .5) { best = k; cols = c; } } }
  const rowsN = Math.ceil(price / cols), pit = Math.min(190, area.w / cols, area.h / rowsN), CD = pit * .86;
  const gridAt = (i) => [area.x + ((i % cols) - (cols - 1) / 2) * pit, area.y + (Math.floor(i / cols) - (rowsN - 1) / 2) * pit];
  const flipAt = (i) => { const k = items.findIndex((d) => i >= d.from && i < d.to); if (k < 0) return null; const d = items[k]; return { t: at(k, Q.spend) + (i - d.from) * Math.min(.06, .42 / Math.max(1, d.to - d.from)), c: d.c }; };
  // 图表位置
  const y3 = Y[3], most = Math.max(...bars.map((b) => b.to - b.from), 1), bp = Math.min(T ? 118 : 118, (T ? 672 : 960) / most), BD = bp * .88, rh = T ? 252 : Math.min(140, 830 / bars.length), bx = T ? -460 : -430, byOf = (k) => y3 + (T ? -640 + k * rh + 60 : -((bars.length - 1) * rh) / 2 + k * rh + 40);
  const coins = Array.from({ length: price }, (_, i) => { const [x, y] = gridAt(i), k = bars.findIndex((b) => i >= b.from && i < b.to), j = i - bars[k].from, n = coin(CD, 12 + (i % 3)); return { n, h: hole(x, y, CD), x, y, k, j, flip: flipAt(i), tx: bx + BD / 2 + j * bp, ty: byOf(k), t0: Q.lift + .1 + k * .07 + j * .028, keep: !!bars[k].left }; });
  coins.forEach((o) => { if (o.keep) o.h2 = hole(o.tx, o.ty, BD); });
  { const head = title(2, "02", P.s2), rx = T ? -460 : 330, ry = y2 + (T ? 455 : -30), rw = T ? 920 : 520, rhh = T ? 68 : 66;
    const cap = abs(rx, y2 + (T ? -750 : -396), { font: `700 ${T ? 44 : 38}px/1 ${CJK}`, whiteSpace: "nowrap", color: SOFT }, P.leftWord), big = abs(rx - 8, y2 + (T ? -726 : -352), { font: `900 ${T ? 290 : 300}px/1 ${NUM}`, letterSpacing: "-.045em", whiteSpace: "nowrap", transformOrigin: "0 70%" }, fmt(price)), of = abs(rx + big.offsetWidth + 6, y2 + (T ? -544 : -166), { font: `800 ${T ? 60 : 56}px/1 ${NUM}`, color: SOFT, whiteSpace: "nowrap" }, `/ ${fmt(price)}`);
    const rows = items.map((d, i) => { const y = ry + i * rhh, n = abs(rx, y, { width: rw, height: rhh, zIndex: 4 }), nm = el(n, { position: "absolute", left: 0, top: 10, font: `700 ${T ? 42 : 36}px/1.2 ${CJK}`, whiteSpace: "nowrap", background: PAPER, paddingRight: 12 }, d.name); if (nm.offsetWidth > rw * .62) fit(nm, rw * .62, 60, T ? 42 : 36, 22);
      const dots = el(n, { position: "absolute", left: 0, right: 0, bottom: 20, borderBottom: `4px dotted ${LINE}`, zIndex: -1 }), bar = el(n, { position: "absolute", left: 0, top: rhh * .53, width: "100%", height: 5, background: d.c, transformOrigin: "0 50%", transform: "scaleX(0)", borderRadius: 3, opacity: 0 });
      const v = el(n, { position: "absolute", right: 0, top: 6, font: `900 ${T ? 48 : 42}px/1.1 ${NUM}`, background: PAPER, paddingLeft: 12, whiteSpace: "nowrap", color: d.c }, "−" + fmt(d.v)); return { n, y, v, t: at(i, Q.spend), d, px: rx + rw - v.offsetWidth / 2, py: y + 30 }; });
    const halo = coins.filter((o) => o.keep).map((o) => abs(o.x - CD / 2, o.y - CD / 2, { width: CD, height: CD, borderRadius: "50%", border: `8px solid ${HOT}`, opacity: 0, zIndex: 11 }));
    pills.forEach((q, i) => { q.tx = rows[i].px; q.ty = rows[i].py; q.go = Q.peel + i * .05; q.land = Q.rows + .12 + i * .06; });
    U.push((t) => {
      rise(head, t, Q.toC[1] - .3, .4);
      [cap, big, of].forEach((n, i) => { const u = oC(p(t, Q.toC[1] - .15 + i * .07, .4)); n.style.opacity = u; });
      let now = price; items.forEach((d, i) => { const n = d.v, a = at(i, Q.spend), dur = Math.min(.42, .06 * n); now -= Math.min(n, Math.floor(clamp((t - a) / dur) * n + (t >= a ? 1 : 0))); });
      const lk = oC(p(t, Q.left, .25)); big.textContent = fmt(now); big.style.color = lk > 0 ? mix(INK, HOT, lk) : INK; of.style.left = rx + big.offsetWidth + 6 + "px";
      const hitT = Q.spend.filter((a, i) => i < items.length && t >= a).pop() ?? -9; big.style.transform = `translateY(${((1 - oC(p(t, Q.toC[1] - .08, .4))) * 30).toFixed(1)}px) scale(${(1 + .05 * wob(t - hitT, 5, 11) * (t > hitT) + .12 * wob(t - Q.left, 4, 7) * (t >= Q.left)).toFixed(4)})`;
      rows.forEach((r, i) => { const a = oC(p(t, Q.rows + i * .06, .35)), on = t >= r.t; r.n.style.opacity = a * (on ? 1 : .62); r.v.style.opacity = t >= pills[i].land ? 1 : 0; const k = p(t, r.t, .5); r.n.style.transform = `translateX(${(14 * Math.sin(Math.PI * k) * (k < 1)).toFixed(2)}px)`; });
      coins.forEach((o, i) => { const [cx, cy] = [o.x, o.y], u = p(t, Q.toC[1] - .35 + (i % cols) * .02 + Math.floor(i / cols) * .05, .32); let sx = 1, k = lerp(.4, 1, oB(u, 1.5)), c = null, lift = 0;
        if (o.flip) { const f = p(t, o.flip.t, .26); sx = Math.abs(Math.cos(Math.PI * f)); if (f >= .5) c = o.flip.c; lift = Math.sin(Math.PI * f); k *= 1 + .14 * lift; if (f >= 1) k *= .96; }
        else if (o.keep) { const f = t - Q.left - o.j * .09; if (f > 0) { lift = f < .5 ? Math.sin(Math.PI * f / .5) : 0; k *= 1 + .1 * wob(f - .5, 4, 8) * (f > .5); } }
        let x = cx, y = cy - lift * (o.keep ? 46 : 14), d = CD, r = 0; const g = p(t, o.t0, .72);
        if (g > 0) { const e = ioC(g), arc = Math.sin(Math.PI * e); x = lerp(cx, o.tx, e) + arc * ((i % 5) - 2) * 26; y = lerp(cy, o.ty, e) - arc * 40; d = lerp(CD, BD, e); r = arc * ((i % 3) - 1) * 26; const w = wob(t - o.t0 - .72, 5, 12) * (g >= 1); k *= 1 + .1 * arc - .07 * w; }
        let op = clamp(u * 4); if (o.keep) { const m = p(t, Q.pill - .28, .28); if (m > 0) { x = lerp(x, bx + BD * .5 + ((keep.to - keep.from) - 1) * bp / 2, ioC(m)); if (m >= 1) op = 0; } }
        o.n.style.opacity = op; if (!op) return; const key = c || "g"; if (o.key !== key) { o.key = key; face(o.n, CD, c); }
        o.n.style.transform = `translate(${(x - CD / 2).toFixed(2)}px,${(y - CD / 2).toFixed(2)}px) rotate(${r.toFixed(2)}deg) scale(${(k * sx * d / CD).toFixed(4)},${(k * d / CD).toFixed(4)})`; });
      coins.forEach((o) => { o.h.style.opacity = t >= o.t0 ? .9 : 0; if (o.h2) o.h2.style.opacity = t >= Q.pill - .02 ? 1 : 0; });
      halo.forEach((h, j) => { const f = p(t, Q.left + j * .09 + .42, .6); h.style.opacity = f > 0 && f < 1 ? 1 - f : 0; h.style.transform = `scale(${1 + .55 * oC(f)})`; });
    });
    U.push((t) => pills.forEach((q, i) => { // 金额贴纸：弹出 → 撕起 → 飞到账单行
      const a = p(t, q.pop, .26); if (a <= 0 || t >= q.land) { q.n.style.opacity = t < q.land ? 0 : 0; if (t < q.pop) return; }
      const g = p(t, q.go, q.land - q.go), e = ioC(g), arc = Math.sin(Math.PI * e), up = Math.min(1, oC(p(t, q.go - .12, .14))) * (1 - e * e);
      q.n.style.opacity = t >= q.land ? 0 : clamp(a * 6);
      q.n.style.transform = `translate(${(lerp(q.x, q.tx, e) - q.w / 2 + arc * (i % 2 ? 90 : -90)).toFixed(2)}px,${(lerp(q.y, q.ty, e) - q.h / 2).toFixed(2)}px) rotate(${(arc * (i % 2 ? 9 : -9) - 5 * up).toFixed(2)}deg) scale(${(oB(a, 2) * (1 + .22 * up) * lerp(1, .78, e)).toFixed(4)})`;
      q.n.style.boxShadow = up > .02 ? `0 0 0 7px #fffdf8, 0 ${18 * up}px ${30 * up}px rgba(48,30,16,.3)` : "none"; })); }

  // ================================================================ 四、排一排
  { const head = title(3, "03", P.s3), rows = bars.map((b, k) => { const y = byOf(k), land = Q.lift + .1 + k * .07 + .72, s = b.left ? null : sticker(b.icon, T ? 96 : 104, 5);
      const nm = abs(0, 0, { font: `900 ${T ? 44 : 46}px/1.1 ${CJK}`, whiteSpace: "nowrap", color: b.left ? HOT : INK, zIndex: 6 }, b.name); const wmax = T ? 420 : 250; let f = T ? 44 : 46; while (nm.offsetWidth > wmax && f > 24) { f -= 2; nm.style.fontSize = f + "px"; }
      const sx = T ? bx + 48 : bx - 96, nx = T ? bx + (s ? 116 : 0) : bx - (s ? 166 : 40) - nm.offsetWidth; nm.style.left = nx + "px"; nm.style.top = (T ? y - BD / 2 - 82 : y - f * .56) + "px";
      const v = abs(0, y - 38, { font: `900 ${T ? 70 : 68}px/76px ${NUM}`, whiteSpace: "nowrap", color: b.c, zIndex: 6 }); const num = el(v, {}, "0", "span"); el(v, { font: `700 ${T ? 32 : 30}px/1 ${CJK}`, color: b.left ? HOT : SOFT, marginLeft: 8 }, P.money, "span"); const pct = el(v, { font: `700 ${T ? 34 : 32}px/1 ${NUM}`, color: SOFT, marginLeft: 22 }, `${Math.round((b.to - b.from) / price * 100)}%`, "span");
      return { b, k, y, s, nm, v, num, pct, land, sx, n: b.to - b.from }; });
    if (!T) abs(bx - 22, byOf(0) - rh / 2 + 6, { width: 5, height: rh * bars.length - 12, background: INK, borderRadius: 3 });
    const last = rows[rows.length - 1], rsvg = sv("svg", { width: 10, height: 10, style: "position:absolute;left:0;top:0;overflow:visible;z-index:20" }, world), x0 = T ? bx - 44 : last.nm.offsetLeft - 34, x1 = bx + last.n * bp + 72 + last.v.offsetWidth, ry = T ? last.y - 38 : last.y, cx = (x0 + x1) / 2, a = (x1 - x0) / 2 / .98, b = BD / 2 + (T ? 84 : 26);
    const ring = sv("path", { d: `M${cx - a * .72} ${ry - b * .86} C${cx + a * .1} ${ry - b * 1.25} ${cx + a * 1.08} ${ry - b * .95} ${cx + a} ${ry + b * .1} C${cx + a * .94} ${ry + b * 1.15} ${cx - a * .5} ${ry + b * 1.3} ${cx - a * .92} ${ry + b * .55} C${cx - a * 1.18} ${ry - b * .1} ${cx - a * .86} ${ry - b * .95} ${cx - a * .3} ${ry - b * 1.16}`, fill: "none", stroke: HOT, "stroke-width": 9, "stroke-linecap": "round", pathLength: 1, "stroke-dasharray": "1 1" }, rsvg);
    const say3 = abs(T ? -40 : cx + a + 40, last.y - (T ? 40 : 30), { font: `900 ${T ? 50 : 54}px/1.15 ${CJK}`, color: HOT, zIndex: 20, ...(T ? { left: cx + a + 26, width: 460 - cx - a - 20 } : { width: 860 - (cx + a + 40) }) }, say(P.barNote));
    fit(say3, parseFloat(say3.style.width), T ? 150 : 130, T ? 50 : 54, 24);
    U.push((t) => { rise(head, t, Q.toD[1] - .35, .4);
      rows.forEach((r) => { const u = oC(p(t, r.land - .45, .35)); r.nm.style.opacity = u; r.nm.style.transform = `translateX(${T ? 0 : (1 - u) * 24}px)`; if (r.s) { const s = slap(t, r.land - .12, .2, .3); pose(r.s, r.sx, T ? r.y - BD / 2 - 54 : r.y, s.s, s.r - 3, s.o, s.up); }
        let n = 0; for (let j = 0; j < r.n; j++) if (t >= r.land + j * .028) n++; r.num.textContent = r.b.left && left < 0 ? fmt(left) : fmt(n); const lastT = r.land + Math.max(0, r.n - 1) * .028; r.v.style.opacity = clamp(p(t, r.land - .05, .1)); r.v.style.transform = `translateX(${(bx + n * bp + 20).toFixed(1)}px) scale(${(1 + .1 * wob(t - lastT, 5, 11) * (t >= lastT)).toFixed(4)})`; r.v.style.transformOrigin = "0 50%"; r.pct.style.opacity = oC(p(t, lastT + .1, .3)); });
      ring.setAttribute("stroke-dashoffset", (1 - ioC(p(t, Q.ring, .6))).toFixed(4)); ring.style.opacity = t >= Q.ring ? 1 : 0; rise(say3, t, Q.ring + .4, .35, 14); }); }

  // ================================================================ 五、算一个月
  { const y4 = Y[4], head = title(4, "04", P.s4), ey = y4 + (T ? -690 : -330), pw = T ? 252 : 330, ph = T ? 130 : 128, gap = T ? 80 : 110, ex = T ? -(pw * 3 + gap * 2) / 2 : -860;
    const box = (i, text, unit, bg) => { const n = abs(ex + i * (pw + gap), ey - ph / 2, { width: pw, height: ph, borderRadius: 24, background: bg, color: "#fff", display: "flex", alignItems: "baseline", justifyContent: "center", font: `900 ${T ? 78 : 86}px/${ph}px ${NUM}`, whiteSpace: "nowrap", zIndex: 8, opacity: 0 }); el(n, {}, text, "span"); el(n, { font: `700 ${T ? 34 : 36}px/1 ${CJK}`, marginLeft: 10 }, unit, "span"); let f = T ? 78 : 86; const wide = () => [...n.children].reduce((a, c) => a + c.offsetWidth, 10); while (wide() > pw - 36 && f > 30) { f -= 4; n.style.fontSize = f + "px"; } return n; };
    const b1 = box(0, fmt(left), P.money, HOT), b2 = box(1, fmt(P.cups), P.unit, INK), b3 = box(2, fmt(perDay), P.money + "/天", INK), ops = ["×", "="].map((s, i) => abs(ex + (i + 1) * (pw + gap) - gap, ey - 50, { width: gap, textAlign: "center", font: `900 84px/100px ${NUM}`, zIndex: 8, opacity: 0 }, s));
    // 剩下的几枚硬币并成一块，撕下来跟着镜头落进算式
    const from = [bx + BD * .5 + (Math.max(1, keep.to - keep.from) - 1) * bp / 2, byOf(bars.length - 1)], fly = box(0, fmt(left), P.money, HOT); fly.style.zIndex = 40; const to = [ex + pw / 2, ey];
    const nC = T ? 6 : 10, cw = T ? 156 : 116, ch = T ? 138 : 188, gx = T ? -(nC * cw) / 2 : -860, gy = y4 + (T ? -550 : -204), days = Array.from({ length: 30 }, (_, i) => { const x = gx + (i % nC) * cw, y = gy + Math.floor(i / nC) * ch, n = abs(x + 5, y + 5, { width: cw - 10, height: ch - 10, borderRadius: 14, border: `3px solid ${LINE}`, font: `700 ${T ? 26 : 24}px/1 ${NUM}`, color: SOFT, padding: "9px 0 0 11px", opacity: 0 }, String(i + 1)); const s = el(n, { position: "absolute", left: "50%", bottom: T ? 14 : 34, transform: "translateX(-50%)", font: `900 ${T ? 56 : 48}px/1.1 ${NUM}`, letterSpacing: "-.03em", color: "#fff", whiteSpace: "nowrap" }, fmt(perDay)); let f = T ? 56 : 48; while (s.offsetWidth > cw - 26 && f > 16) { f -= 2; s.style.fontSize = f + "px"; } return { n, s, t: lerp(Q.days[0], Q.days[1], 1 - (1 - i / 29) ** 1.5) }; });
    const mx = T ? -460 : 400, my = y4 + (T ? 200 : -190), cap = abs(mx, my, { font: `700 ${T ? 48 : 40}px/1.2 ${CJK}`, color: SOFT, whiteSpace: "nowrap" }, P.monthWord), mn = abs(mx - 6, my + (T ? 56 : 46), { font: `900 ${T ? 240 : 200}px/1.05 ${NUM}`, letterSpacing: "-.045em", color: HOT, whiteSpace: "nowrap", transformOrigin: "0 60%" }, fmt(month)); { let f = T ? 240 : 200; const lim = T ? 840 : 440; while (mn.offsetWidth > lim && f > 60) { f -= 4; mn.style.fontSize = f + "px"; } mn.style.top = my + (T ? 56 : 46) + ((T ? 240 : 200) - f) * .5 + "px"; }
    const yuan = abs(mx, my + (T ? 320 : 262), { font: `700 ${T ? 44 : 36}px/1.45 ${CJK}`, width: T ? 920 : 460, color: INK }, say(P.monthNote)); fit(yuan, T ? 920 : 460, T ? 190 : 170, T ? 44 : 36, 24);
    // 小票尾：条码
    const bar = abs(-W * .3, BOT - (T ? 420 : 300), { width: W * .6, height: T ? 190 : 150, display: "flex", alignItems: "stretch" }), rb = rng(41); for (let i = 0; i < 74; i++) el(bar, { flex: String(1 + Math.floor(rb() * 4)), background: i % 2 ? "transparent" : INK });
    abs(-W * .3, BOT - (T ? 205 : 128), { width: W * .6, textAlign: "center", font: `700 ${T ? 34 : 34}px/1 ${CJK}`, color: SOFT, letterSpacing: ".3em" }, P.brand);
    U.push((t) => { rise(head, t, Q.toE[1] - .35, .4);
      const m = p(t, Q.pill - .06, .2), g = p(t, Q.toE[0], Q.land - Q.toE[0]), e = ioC(g), arc = Math.sin(Math.PI * e), landed = t >= Q.land; fly.style.opacity = m > 0 && !landed ? 1 : 0;
      fly.style.transform = `translate(${(lerp(from[0], to[0], e) - ex - pw / 2 + arc * 130).toFixed(2)}px,${(lerp(from[1], to[1], e) - ey).toFixed(2)}px) rotate(${(-5 * m * (1 - e) + arc * 8).toFixed(2)}deg) scale(${(oB(m, 1.6) * lerp(.86, 1, e) * (1 + .1 * arc)).toFixed(4)})`; fly.style.boxShadow = `0 0 0 ${8 * m * (1 - e)}px #fffdf8, 0 ${10 + 20 * arc}px ${20 + 30 * arc}px rgba(48,30,16,.32)`;
      b1.style.opacity = landed ? 1 : 0; b1.style.transform = `scale(${(1 + .1 * wob(t - Q.land, 4, 9)).toFixed(4)})`;
      [[ops[0], Q.times - .12], [b2, Q.times], [ops[1], Q.equals - .12], [b3, Q.equals]].forEach(([n, a]) => { const u = p(t, a, .28); n.style.opacity = clamp(u * 5); n.style.transform = `scale(${oB(u, 1.8).toFixed(4)})`; });
      let sum = 0; days.forEach((d, i) => { d.n.style.opacity = oC(p(t, Q.toE[1] - .42 + i * .012, .3)); const on = t >= d.t, u = p(t, d.t, .2); if (on) sum++; d.n.style.background = on ? mix("#f3a83c", "#c9551f", clamp((i / 29) * .9)) : "transparent"; d.n.style.borderColor = on ? "transparent" : LINE; d.n.style.color = on ? "rgba(255,255,255,.75)" : SOFT; d.s.style.opacity = on ? 1 : 0; d.n.style.transform = `scale(${on ? (1 + .16 * (1 - oC(u))).toFixed(3) : 1})`; });
      rise(cap, t, Q.days[0] - .2, .35); mn.textContent = fmt(perDay * sum); mn.style.opacity = sum ? 1 : 0; mn.style.transform = `scale(${(1 + .07 * wob(t - Q.days[1], 4, 8) * (t >= Q.days[1])).toFixed(4)})`; rise(yuan, t, Q.days[1] + .15, .4); }); }

  // ================================================================ 六、拉远：整支片子印在一张小票上
  const E = T ? { x: 84, y: 230, w: 912 } : { x: 730, y: 216, w: 1110 }, end = el(view, { position: "absolute", left: 0, top: 0, width: VW, height: VH, zIndex: 60, color: PAPER });
  { const kick = el(end, { position: "absolute", left: E.x, top: E.y - (T ? 60 : 40), font: `700 ${T ? 38 : 32}px/1 ${CJK}`, whiteSpace: "nowrap", opacity: 0 }); el(kick, { display: "inline-block", width: 20, height: 20, borderRadius: "50%", background: HOT, marginRight: 14 }, null, "span"); kick.append(P.kicker);
    const big = el(end, { position: "absolute", left: E.x - 10, top: E.y + (T ? 10 : 20), font: `900 ${T ? 400 : 380}px/1 ${NUM}`, letterSpacing: "-.05em", color: HOT, whiteSpace: "nowrap", opacity: 0, transformOrigin: "40% 60%", WebkitTextStroke: "34px #fffdf8", paintOrder: "stroke fill", padding: "0 20px" }, fmt(left)); { let f = T ? 400 : 380; while (big.offsetWidth > E.w * .7 && f > 140) { f -= 10; big.style.fontSize = f + "px"; } }
    const unit = el(end, { position: "absolute", left: E.x + big.offsetWidth + 6, top: E.y + (T ? 260 : 256), font: `900 ${T ? 100 : 100}px/1 ${CJK}`, opacity: 0, whiteSpace: "nowrap" }, P.money);
    const h = el(end, { position: "absolute", left: E.x, top: E.y + (T ? 450 : 440), width: E.w, font: `900 ${T ? 88 : 106}px/1.24 ${CJK}`, opacity: 0 }); say(P.end).split(/(?<=[，、；：！？。])/).forEach((x) => el(h, { display: "inline-block", maxWidth: "100%", textWrap: "balance" }, x, "span")); fit(h, E.w, T ? 330 : 270, T ? 88 : 106, 40);
    const c = el(end, { position: "absolute", left: E.x, top: E.y + (T ? 450 : 440) + h.offsetHeight + 26, width: E.w, font: `500 ${T ? 34 : 30}px/1.5 ${CJK}`, color: "#c8b7a2", opacity: 0 }, P.note);
    const nTail = left > 0 && left <= 12 ? left : 0, perT = nTail > 3 ? Math.ceil(nTail / 2) : nTail, tx = Math.max(E.x + (T ? 500 : 590), unit.offsetLeft + unit.offsetWidth + 40), cd = Math.min(T ? 150 : 140, (E.x + E.w - tx) / (perT + (nTail > 3 ? .55 : .1)));
    const tail = Array.from({ length: nTail }, (_, i) => { const up = i >= perT, n = coin(cd, 61); end.appendChild(n); face(n, cd, null); return { n, x: tx + (i % perT) * cd * 1.02 + (up ? cd * .5 : 0), y: E.y + (T ? 360 : 354) - cd - (up ? cd * .86 : 0), t: Q.slam + .38 + i * Math.min(.13, .7 / nTail), r: [-12, 9, -5, 14, -8, 6][i % 6] }; }); // 枚数等于剩余金额，多于 12 枚就不摆，免得对不上
    U.push((t) => { tail.forEach((o) => { const q = p(t, o.t - .24, .24), f = 1 - q * q, w = wob(t - o.t, 5, 9); o.n.style.opacity = clamp(q * 6); o.n.style.transform = `translate(${o.x}px,${(o.y - f * 420 - 16 * Math.abs(Math.sin(Math.min(1, p(t, o.t, .3)) * Math.PI))).toFixed(2)}px) rotate(${(o.r + f * 160 + 4 * w).toFixed(2)}deg) scale(${(1 + .25 * f).toFixed(3)})`; });
      const s = slap(t, Q.slam, .22, 1.5), fl = oC(p(t, Q.slam + .5, .8)); big.style.opacity = s.o; big.style.transform = `translateY(${(-5 * fl * Math.sin((t - Q.slam) * 2.2)).toFixed(2)}px) rotate(${(-3 + s.r * 1.4).toFixed(2)}deg) scale(${s.s.toFixed(4)})`; big.style.filter = `drop-shadow(0 ${10 + 30 * s.up}px ${14 + 30 * s.up}px rgba(8,4,2,.55))`;
      rise(kick, t, Q.slam - .15, .35, 14); const u = oX(p(t, Q.slam + .1, .4)); unit.style.opacity = clamp(p(t, Q.slam + .1, .1)); unit.style.transform = `translateX(${((1 - u) * -40).toFixed(1)}px)`; rise(h, t, Q.head, .45, 34); rise(c, t, Q.note, .45, 16); }); }

  // ---------------------------------------------------------------- 底部章节条
  const hud = el(view, { position: "absolute", left: T ? 84 : 1120, top: T ? 1800 : 1010, width: T ? 912 : 704, height: 40, zIndex: 50 }), CH = [[P.s1, Q.toB[1] - .3], [P.s2, Q.toC[1] - .3], [P.s3, Q.toD[1] - .3], [P.s4, Q.toE[1] - .3], ["", Q.toEnd[0]]], cwid = ((T ? 912 : 704) - 36) / 4;
  const chips = CH.slice(0, 4).map(([s], i) => { const n = el(hud, { position: "absolute", left: i * (cwid + 12), top: 0, width: cwid }), tx = el(n, { font: `700 ${T ? 26 : 21}px/1 ${CJK}`, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "clip" }, s), tr = el(n, { marginTop: 11, height: 5, borderRadius: 3, background: "rgba(60,40,20,.18)", overflow: "hidden" }), f = el(tr, { height: 5, background: HOT, transformOrigin: "0 50%" }); return { n, f }; });
  U.push((t) => { const o = oC(p(t, Q.toB[1], .4)) * (1 - oC(p(t, Q.toEnd[0] - .1, .25))); hud.style.opacity = o; chips.forEach((c, i) => { const a = CH[i][1], b = CH[i + 1][1]; c.n.style.opacity = t >= a && t < b ? 1 : .45; c.f.style.transform = `scaleX(${clamp((t - a) / (b - a)).toFixed(4)})`; }); });

  // ---------------------------------------------------------------- 镜头
  const wijk = (a, b, rho) => { const dx = b[0] - a[0], dy = b[1] - a[1], d2 = dx * dx + dy * dy, r2 = rho * rho, d1 = Math.sqrt(d2), k = (w, sgn) => { const q = (b[2] ** 2 - a[2] ** 2 + sgn * r2 * r2 * d2) / (2 * w * r2 * d1); return Math.log(Math.sqrt(q * q + 1) - q); }, s0 = k(a[2], 1), s1 = k(b[2], -1), L = (s1 - s0) / rho; return (u) => { const s = rho * u * L + s0, m = a[2] / (r2 * d1) * (Math.cosh(s0) * Math.tanh(s) - Math.sinh(s0)); return [a[0] + m * dx, a[1] + m * dy, a[2] * Math.cosh(s0) / Math.cosh(s)]; }; };
  const bez = (x1, y1, x2, y2) => (u) => { if (u <= 0) return 0; if (u >= 1) return 1; let lo = 0, hi = 1, m = u; for (let i = 0; i < 22; i++) { m = (lo + hi) / 2; const x = 3 * x1 * m * (1 - m) ** 2 + 3 * x2 * m * m * (1 - m) + m ** 3; if (x < u) lo = m; else hi = m; } return 3 * y1 * m * (1 - m) ** 2 + 3 * y2 * m * m * (1 - m) + m ** 3; }, go = bez(.6, 0, .18, 1), pull = bez(.5, 0, .12, 1);
  const zEnd = T ? .31 : .152, endC = T ? { x: 0, y: TOP + 1360, r: 5 } : { x: 0, y: (TOP + BOT) / 2, r: -5 };
  const K = [[0, 0, -4, 1.05], [Q.toB[0], 0, 6, 1], [Q.toB[1], 0, Y[1], .97], [Q.toC[0], 0, Y[1] + 4, 1.01], [Q.toC[1], 0, Y[2], .97], [Q.toD[0], 0, Y[2] + 4, 1], [Q.toD[1], 0, Y[3], .97], [Q.toE[0], 0, Y[3] + 6, 1.01], [Q.toE[1], 0, Y[4], .97], [Q.toEnd[0], 0, Y[4] + 4, 1]];
  const segs = K.slice(1).map((b, i) => { const a = K[i], big = Math.abs(b[2] - a[2]) > 200; return { a, b, f: big ? wijk([a[1], a[2], VH / a[3]], [b[1], b[2], VH / b[3]], .92) : null }; });
  function look(t) {
    if (t >= Q.toEnd[0]) { const a = K[K.length - 1], u = pull(p(t, Q.toEnd[0], Q.toEnd[1] - Q.toEnd[0])), d = oC(p(t, Q.toEnd[1], 3)) * .03, z = Math.exp(lerp(Math.log(a[3]), Math.log(zEnd * (1 + d)), u)); // 先拉远，再把小票挪到一侧
      const sx = lerp(VW / 2, T ? 640 : 380, u), sy = lerp(VH / 2, T ? 1570 : VH / 2, u), e = clamp((1 / z - 1 / a[3]) / (1 / (zEnd * (1 + d)) - 1 / a[3])); return { x: lerp(a[1], endC.x, e), y: lerp(a[2], endC.y, e), z, r: endC.r * u, sx, sy }; }
    const s = segs.find((q) => t <= q.b[0]) || segs[segs.length - 1], { a, b } = s, u = p(t, a[0], b[0] - a[0]);
    if (s.f) { const v = s.f(go(u)); return { x: v[0], y: v[1], z: VH / v[2], r: 0, sx: VW / 2, sy: VH / 2 }; }
    const e = AVSLook.ease.sine(u); return { x: lerp(a[1], b[1], e), y: lerp(a[2], b[2], e), z: lerp(a[3], b[3], e), r: 0, sx: VW / 2, sy: VH / 2 };
  }
  await Promise.all(imgs.map((n) => n.decode()));
  return {
    seek(t) {
      const c = look(t), h = 1 / 60, a = look(Math.max(0, t - h)), b = look(t + h), j = 9 * wob(t - Q.hero, 4, 15) + Q.parts.slice(0, items.length).reduce((q, x) => q + 3 * wob(t - x, 4, 17), 0) + 10 * wob(t - Q.slam, 4, 13);
      world.style.transform = `translate(${c.sx.toFixed(3)}px,${(c.sy + j).toFixed(3)}px) rotate(${c.r.toFixed(4)}deg) scale(${c.z.toFixed(5)}) translate(${(-c.x).toFixed(3)}px,${(-c.y).toFixed(3)}px)`;
      // 运镜动态模糊：按一帧里画面实际走过的距离，横竖分开
      const vy = Math.abs((b.y - a.y) * c.z), vz = Math.abs(Math.log(b.z / a.z)) * VH * .3, my = Math.min(26, (vy + vz) * .15), mx = Math.min(12, vz * .1);
      if (my > .9) { blur.setAttribute("stdDeviation", `${mx.toFixed(2)} ${my.toFixed(2)}`); cam.style.filter = "url(#s240mb)"; } else cam.style.filter = "none";
      U.forEach((f) => f(t));
    },
    facts: () => ({ price, spent, left, perDay, month, cues: Q }),
  };
} });
