/* Paper.js：路径布尔、简化、手柄与交点都由 Paper 的几何运算得出。 */
import paper from "paper/dist/paper-core";
import { canvas, clamp, cursor, seg, lerp, rng } from "./_kit.js";
const setup = (root, bg) => { const s = new paper.PaperScope(); s.setup(canvas(root)); s.view.autoUpdate = false; s.activate(); root.style.background = bg; return s; };
const say = (s, content, x, y, o = {}) => new s.PointText({ point: [x, y], content, justification: "center", fontFamily: "Noto Sans SC", fontWeight: 900, fontSize: 30, fillColor: "#222", ...o });
export const posters = { 1: 2.2, 2: 3.4, 3: 3.4, 4: 1.4, 5: 2.4 };

// 布尔四连
export function d1(root) {
  const s = setup(root, "#f7ede2"), op = [["unite", "合并", "#f28482"], ["intersect", "相交", "#84a59d"], ["subtract", "相减", "#f6bd60"], ["exclude", "排除", "#5e548e"]], T = say(s, "", 320, 336, { fontSize: 34 }); let R = null; const A = new s.Path.Circle({ center: [250, 155], radius: 105, strokeColor: "#4a4040", strokeWidth: 3, dashArray: [8, 8] }), B = A.clone(); return (t) => { const i = Math.min(3, Math.floor(t / 1.25)), u = t - i * 1.25, k = seg(u, 0, 0.45); A.position = [lerp(170, 258, k), 155]; B.position = [lerp(470, 382, k), 155]; R?.remove(); R = A[op[i][0]](B); R.set({ strokeColor: "#4a4040", strokeWidth: 5, dashArray: null, fillColor: op[i][2] }); R.fillColor.alpha = seg(u, 0.35, 0.6); T.content = op[i][1]; s.view.update(); };
}

// 曲线手柄
export function d2(root) {
  const s = setup(root, "#0f4c5c"), n = 5, C = new s.Point(320, 184), p = new s.Path({ closed: true, strokeColor: "#fb8b24", strokeWidth: 6, fillColor: new s.Color(0.98, 0.55, 0.14, 0.25) }), ui = new s.Group(); for (let i = 0; i < n * 2; i++) p.add(C.add(new s.Point({ angle: i * 36 - 90, length: i % 2 ? 58 : 150 }))); const hand = cursor(root);
  return (t) => { ui.removeChildren(); p.segments.forEach((g, i) => { const k = seg(t, 0.3 + (i >> 1) * 0.7, 1.05 + (i >> 1) * 0.7), v = new s.Point({ angle: i * 36, length: (i % 2 ? 6 : 78) * k }); g.handleIn = v.multiply(-1); g.handleOut = v; if (!(i % 2) && k > 0) { for (const h of [g.handleIn, g.handleOut]) { ui.addChild(new s.Path.Line({ from: g.point, to: g.point.add(h), strokeColor: "#fff", strokeWidth: 2 })); ui.addChild(new s.Path.Circle({ center: g.point.add(h), radius: 6, fillColor: "#fff" })); } if (k < 1 || i === 8) { const q = g.point.add(v); hand(q.x, q.y, +(k < 1)); } } ui.addChild(new s.Path.Rectangle({ center: g.point, size: 11, fillColor: "#e36414" })); }); ui.opacity = 1 - seg(t, 4.2, 4.6); s.view.update(); };
}

// 路径简化
export function d3(root) {
  const s = setup(root, "#fffcf2"), r = rng(5), pts = Array.from({ length: 320 }, (_, i) => { const u = i / 319; return [50 + u * 540 + (r() - 0.5) * 5, 170 + Math.sin(u * 9) * 88 * (1 - u * 0.4) + Math.sin(u * 21) * 22 + (r() - 0.5) * 7]; }), raw = new s.Path({ strokeColor: "#403d39", strokeWidth: 3 }), dots = new s.Group(), T = say(s, "", 320, 334, { fontSize: 28 }); let f = null, F = null;
  return (t) => { const n = Math.floor(clamp(t / 1.8) * 320); while (raw.segments.length < n) { const p = pts[raw.segments.length]; raw.add(p); dots.addChild(new s.Path.Circle({ center: p, radius: 2.8, fillColor: "#eb5e28" })); } if (t > 2.1 && !f) { f = raw.clone(); f.simplify(260); f.set({ strokeColor: "#eb5e28", strokeWidth: 6 }); F = new s.Group(f.segments.map((g) => new s.Group([new s.Path.Line({ from: g.point.add(g.handleIn), to: g.point.add(g.handleOut), strokeColor: "#252422", strokeWidth: 1.5 }), new s.Path.Rectangle({ center: g.point, size: 13, fillColor: "#fff", strokeColor: "#252422", strokeWidth: 3 })]))); } const k = seg(t, 2.1, 2.9); dots.opacity = 1 - k; raw.opacity = 1 - k * 0.75; if (f) f.opacity = F.opacity = k; T.content = f && k > 0.4 ? `${f.segments.length} 个锚点` : `${n} 个点`; s.view.update(); };
}

// 液态粘连
export function d4(root) {
  const s = setup(root, "#240046"), a = new s.Path.Circle({ center: [230, 180], radius: 88, fillColor: "#ff9e00" }), b = new s.Path.Circle({ center: [500, 180], radius: 54, fillColor: "#ff9e00" }); let g = null;
  const meta = (p, q, v = 0.52, hs = 2.4, max = 262) => { const r1 = p.bounds.width / 2, r2 = q.bounds.width / 2, c1 = p.position, c2 = q.position, d = c1.getDistance(c2); let u1 = 0, u2 = 0; if (d > max || d <= Math.abs(r1 - r2)) return null; if (d < r1 + r2) { u1 = Math.acos((r1 * r1 + d * d - r2 * r2) / (2 * r1 * d)); u2 = Math.acos((r2 * r2 + d * d - r1 * r1) / (2 * r2 * d)); } const A = c2.subtract(c1).getAngleInRadians(), m = Math.acos((r1 - r2) / d), w = [A + u1 + (m - u1) * v, A - u1 - (m - u1) * v, A + Math.PI - u2 - (Math.PI - u2 - m) * v, A - Math.PI + u2 + (Math.PI - u2 - m) * v], V = (a, l) => new s.Point({ angle: (a * 180) / Math.PI, length: l }), P = [c1.add(V(w[0], r1)), c1.add(V(w[1], r1)), c2.add(V(w[2], r2)), c2.add(V(w[3], r2))], sum = r1 + r2, d2 = Math.min(v * hs, P[0].subtract(P[2]).length / sum) * Math.min(1, (d * 2) / sum), H = Math.PI / 2, x = new s.Path({ segments: [P[0], P[2], P[3], P[1]], closed: true, fillColor: "#ff9e00" }); x.segments[0].handleOut = V(w[0] - H, r1 * d2); x.segments[1].handleIn = V(w[2] + H, r2 * d2); x.segments[2].handleOut = V(w[3] - H, r2 * d2); x.segments[3].handleIn = V(w[1] + H, r1 * d2); return x; };
  return (t) => { const k = Math.sin(t * 1.256 * 1.5 - Math.PI / 2) * 0.5 + 0.5; b.position = [lerp(540, 330, k), 180 + Math.sin(t * 2.4) * 26]; g?.remove(); g = meta(a, b); s.view.update(); };
}

// 交点探测
export function d5(root) {
  const s = setup(root, "#e0fbfc"), A = new s.Path({ strokeColor: "#3d5a80", strokeWidth: 7 }), B = new s.Path({ strokeColor: "#98c1d9", strokeWidth: 7 }), T = say(s, "", 320, 342, { fontSize: 26, fillColor: "#293241" }); let g = new s.Group(); for (let i = 0; i <= 8; i++) { A.add([i * 80, 180]); B.add([i * 80, 180]); }
  return (t) => { A.segments.forEach((q, i) => { q.point.y = 165 + Math.sin(i * 1.05 + t * 1.5) * 92; }); B.segments.forEach((q, i) => { q.point.y = 165 + Math.sin(i * 0.62 - t * 1.9 + 1) * 110; }); A.smooth({ type: "catmull-rom" }); B.smooth({ type: "catmull-rom" }); g.remove(); const X = A.getIntersections(B); g = new s.Group(X.flatMap((x) => [new s.Path.Circle({ center: x.point, radius: 21, strokeColor: "#ee6c4d", strokeWidth: 3 }), new s.Path.Circle({ center: x.point, radius: 10, fillColor: "#ee6c4d" })])); T.content = `${X.length} 个交点`; s.view.update(); };
}
