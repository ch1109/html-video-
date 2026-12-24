/* SVG.js：每个图形都是独立节点，动画、遮罩、图案、渐变与沿线文字用库的接口。 */
import { SVG } from "@svgdotjs/svg.js";
import { clamp, seg, lerp } from "./_kit.js";
const board = (root, bg) => { root.style.background = bg; const d = SVG().addTo(root).size(640, 360); d.node.style.display = "block"; return d; };
export const posters = { 1: 3.6, 2: 2.2, 3: 2, 4: 2.4, 5: 2 };

// 节点依次改造：定位图标变成灯泡
export function d1(root) {
  const d = board(root, "#edf6f9"), ring = d.circle(150).center(320, 150).fill("#83c5be"), hole = d.circle(64).center(320, 150).fill("#edf6f9"), tip = d.rect(96, 96).center(320, 214).fill("#83c5be").transform({ rotate: 45 }).back(), a = d.rect(64, 10).radius(5).center(320, 268).fill("#006d77").opacity(0), b = d.rect(48, 10).radius(5).center(320, 284).fill("#006d77").opacity(0), txt = d.text("地点").font({ family: "Noto Sans SC", size: 32, weight: 900, anchor: "middle" }).fill("#006d77").center(320, 330), rays = [...Array(7)].map((_, i) => { const q = (-90 + (i - 3) * 32) * Math.PI / 180; return d.line(320 + Math.cos(q) * 104, 142 + Math.sin(q) * 104, 320 + Math.cos(q) * 104, 142 + Math.sin(q) * 104).stroke({ color: "#ffb703", width: 9, linecap: "round" }).opacity(0); });
  tip.animate(600, 500).size(74, 74).center(320, 226).transform({ rotate: 0 }).attr({ fill: "#ffd166" }); ring.animate(600, 1000).attr({ fill: "#ffd166" }).size(176, 176).center(320, 142); hole.animate(600, 1500).attr({ fill: "#fff3c4" }).size(40, 40).center(294, 116); a.animate(400, 2000).attr({ opacity: 1 }); b.animate(400, 2250).attr({ opacity: 1 }); txt.animate(300, 2500).attr({ opacity: 0 }).after(() => txt.text("点子").center(320, 330)); txt.animate(300, 100).attr({ opacity: 1 }); rays.forEach((r, i) => { const q = (-90 + (i - 3) * 32) * Math.PI / 180; r.animate(350, 3100 + i * 60).attr({ opacity: 1 }).plot(320 + Math.cos(q) * 108, 142 + Math.sin(q) * 108, 320 + Math.cos(q) * 134, 142 + Math.sin(q) * 134); }); return () => {};
}

// 移动遮罩
export function d2(root) {
  const d = board(root, "#d3d3d3"), city = (C, sky) => { const g = d.group(); g.rect(640, 360).fill(sky); g.circle(70).center(500, 80).fill(C[4]); for (let i = 0; i < 13; i++) { const h = 110 + ((i * 67) % 150), x = i * 51 - 8; g.rect(47, h).move(x, 330 - h).fill(C[i % 4]); for (let j = 0; j < h / 26 - 1; j++) for (let k = 0; k < 2; k++) g.rect(10, 13).move(x + 9 + k * 19, 342 - h + j * 26).fill((i + j * k) % 3 ? C[5] : C[6]); } g.rect(640, 30).move(0, 330).fill(C[7]); return g; }; city(["#9b9b9b", "#8a8a8a", "#acacac", "#7c7c7c", "#eee", "#c8c8c8", "#6a6a6a", "#5c5c5c"], "#d3d3d3"); const col = city(["#ef476f", "#118ab2", "#f78c6b", "#06d6a0", "#ffd166", "#fff3c4", "#073b4c", "#073b4c"], "#a8e6f0"), c = d.circle(210).fill("#fff").center(-90, 200), o = d.circle(210).fill("none").stroke({ color: "#fff", width: 8 }).center(-90, 200); col.maskWith(d.mask().add(c)); const go = (e) => e.animate(1900, 200).ease("<>").center(540, 130).animate(1200).ease("<>").center(230, 220).animate(1300).ease("<").size(1500, 1500).center(230, 220); go(c); go(o); return () => {};
}

// 渐变描边流动
export function d3(root) {
  const d = board(root, "#0d1321"), C = ["#ff006e", "#fb5607", "#ffbe0b", "#3a86ff", "#8338ec", "#ff006e"], g = d.gradient("linear", (a) => C.forEach((c, i) => a.stop(i / 5, c))).attr({ gradientUnits: "userSpaceOnUse", spreadMethod: "repeat", x1: 0, y1: 0, x2: 420, y2: 0 }), p = d.path("M320 180C370 90 500 90 500 180S370 270 320 180 140 90 140 180 270 270 320 180Z").fill("none").stroke({ width: 42, linecap: "round", linejoin: "round" }).attr("stroke", g), lit = d.path(p.array()).fill("none").stroke({ width: 42, color: "#ffbe0b", linejoin: "round" }).opacity(0); lit.animate(700, 3900).attr({ opacity: 1 }); return (t) => { g.attr("gradientTransform", `rotate(${t * 26} 320 180) translate(${t * 320} 0)`); };
}

// 图案填充替换
export function d4(root) {
  const d = board(root, "#fefae0"), shirt = "M230 60 268 46Q320 92 372 46L410 60 494 122 454 178 420 156V326H220V156L186 178 146 122Z", P = [["条纹", d.pattern(36, 36, (a) => { a.rect(36, 36).fill("#fff"); a.rect(36, 16).fill("#457b9d"); })], ["圆点", d.pattern(42, 42, (a) => { a.rect(42, 42).fill("#ffafcc"); a.circle(20).center(12, 12).fill("#fff"); a.circle(20).center(33, 33).fill("#fff"); })], ["格纹", d.pattern(48, 48, (a) => { a.rect(48, 48).fill("#e9c46a"); a.rect(48, 18).fill("#bc6c25").opacity(0.55); a.rect(18, 48).fill("#bc6c25").opacity(0.55); a.rect(48, 4).move(0, 32).fill("#fff"); a.rect(4, 48).move(32, 0).fill("#fff"); })]], base = d.path(shirt), top = d.path(shirt), clip = d.rect(640, 0), out = d.path(shirt).fill("none").stroke({ color: "#283618", width: 7, linejoin: "round" }), tx = d.text("").font({ family: "Noto Sans SC", size: 34, weight: 900 }).fill("#283618").move(40, 280); top.clipWith(d.clip().add(clip)); void out;
  return (t) => { const i = Math.min(2, Math.floor(t / 1.67)), u = seg(t - i * 1.67, 0, 0.55); P.forEach(([, q], k) => q.attr("patternTransform", `translate(${t * 26 * (k % 2 ? -1 : 1)} ${t * 26})`)); base.fill(P[Math.max(0, i - 1)][1]); top.fill(P[i][1]); clip.height(i ? 360 * u : 360); if (tx.text() !== P[i][0]) tx.text(P[i][0]).move(40, 280); };
}

// 沿线文字
export function d5(root) {
  const d = board(root, "#0077b6"), wave = (t, y = 190, A = 62) => "M" + Array.from({ length: 42 }, (_, i) => `${i * 24 - 160} ${(y + Math.sin(i * 0.36 + t * 2.1) * A * (0.7 + 0.3 * Math.sin(t * 1.3))).toFixed(1)}`).join("L"), sea = d.path(wave(0)).fill("#00b4d8"), tx = d.text("一句话骑着浪往前走　不急也不停　").font({ family: "Noto Sans SC", size: 50, weight: 900 }).fill("#fff"), tp = tx.path(wave(0)); return (t) => { sea.plot(wave(t, 212) + "L840 400L-160 400Z"); tp.plot(wave(t, 190)); tx.textPath().attr("startOffset", 760 - t * 205); };
}
