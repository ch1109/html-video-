/* Two.js：形状、分组与渲染后端都由 Two 管理。 */
import Two from "two.js";
import { seg, lerp, TAU, clamp } from "./_kit.js";
const make = (root, bg, o = {}) => { root.style.background = bg; const t = new Two({ width: 640, height: 360, type: Two.Types.svg, autostart: false, ...o }).appendTo(root); t.renderer.domElement.style.display = "block"; return t; }, fill = (s, c) => { s.fill = c; s.noStroke(); return s; };
export const posters = { 1: 2, 2: 2.2, 3: 2, 4: 2.5, 5: 2.5 };

// 几何标志组装
export function d1(root) {
  const t2 = make(root, "#f4f1de"), P = [[fill(t2.makeCircle(0, 0, 62), "#e07a5f"), -66, 50], [fill(t2.makeRectangle(0, 0, 120, 120), "#3d405b"), 66, 50], [fill(t2.makePolygon(0, 0, 78, 3), "#81b29a"), 0, -70]], g = t2.makeGroup(...P.map((p) => p[0])); g.position.set(320, 180);
  return (t) => { P.forEach(([s, x, y], i) => { const k = seg(t, 0.15 + i * 0.4, 1.05 + i * 0.4), a = i * 2.1 + 2; s.position.set(lerp(Math.cos(a) * 460, x, k), lerp(Math.sin(a) * 320, y, k)); s.rotation = (1 - k) * -5; }); g.rotation = seg(t, 2.2, 3.6) * TAU; g.scale = 1 + Math.sin(seg(t, 2.2, 3.6) * Math.PI) * -0.35 + seg(t, 3.8, 4.3) * 0.15; t2.update(); };
}

// 三后端同图
export function d2(root) {
  const S = ["svg", "canvas", "webgl"].map((type, k) => { const box = document.createElement("div"); box.style.cssText = `position:absolute;left:${14 + k * 206}px;top:36px;width:200px;height:240px`; root.append(box); const t2 = new Two({ width: 200, height: 240, type: Two.Types[type], autostart: false }).appendTo(box); fill(t2.makeRectangle(100, 120, 200, 240), ["#ffbe0b", "#fb5607", "#8338ec"][k]); const L = [0, 1, 2, 3].map((i) => { const p = t2.makePolygon(100, 120, 88 - i * 21, 6 - i); fill(p, i % 2 ? ["#ffbe0b", "#fb5607", "#8338ec"][k] : "#fff"); return p; }); return { t2, L }; }); root.style.background = "#1b1b22"; root.insertAdjacentHTML("beforeend", ["SVG", "Canvas", "WebGL"].map((n, k) => `<div style="position:absolute;left:${14 + k * 206}px;width:200px;top:292px;text-align:center;color:#fff;font-weight:900;font-size:26px">${n}</div>`).join(""));
  return (t) => S.forEach(({ t2, L }) => { L.forEach((p, i) => { p.rotation = Math.sin(t * 1.25 + i * 0.5) * 2.6 * (i % 2 ? -1 : 1); p.scale = 1 + Math.sin(t * 2.5 + i) * 0.1; }); t2.update(); });
}

// 嵌套轨道
export function d3(root) {
  const t2 = make(root, "#10002b"), ring = (r) => { const c = t2.makeCircle(0, 0, r); c.noFill(); c.stroke = "#5a189a"; c.linewidth = 3; return c; }, moon = t2.makeGroup(ring(50), fill(t2.makeCircle(50, 0, 12), "#e0e0e0")), earth = t2.makeGroup(fill(t2.makeCircle(0, 0, 27), "#4cc9f0"), moon); earth.position.set(168, 0); const orbit = t2.makeGroup(earth), rays = Array.from({ length: 12 }, (_, i) => { const l = t2.makeLine(66 * Math.cos(i * TAU / 12), 66 * Math.sin(i * TAU / 12), 80 * Math.cos(i * TAU / 12), 80 * Math.sin(i * TAU / 12)); l.stroke = "#ffb703"; l.linewidth = 7; l.cap = "round"; return l; }), sun = t2.makeGroup(fill(t2.makeCircle(0, 0, 54), "#ffb703"), ...rays), all = t2.makeGroup(ring(168), sun, orbit); all.position.set(320, 180); all.scale = 0.78;
  return (t) => { orbit.rotation = t * 1.256; earth.rotation = t * 0.4; moon.rotation = t * 4.6; sun.rotation = -t * 0.6; t2.update(); };
}

// 顶点呼吸
export function d4(root) {
  const t2 = make(root, "#06d6a0"), n = 24, V = Array.from({ length: n }, () => new Two.Anchor(0, 0)), p = t2.makePath(V, false); p.fill = "#073b4c"; p.noStroke(); p.curved = false; p.position.set(320, 180); const dots = V.map(() => fill(t2.makeCircle(0, 0, 6), "#ffd166")), D = t2.makeGroup(...dots); D.position.set(320, 180);
  return (t) => { const k = (seg(t, 0.4, 1.6) - seg(t, 2.6, 3.4) * 0.65 + seg(t, 3.5, 4.4) * 0.65); V.forEach((v, i) => { const a = i / n * TAU - TAU / 4 + t * 0.12, r = 118 + (i % 2 ? -62 : 42) * k * (1 + 0.16 * Math.sin(t * 5 + i * 1.3)); v.set(Math.cos(a) * r, Math.sin(a) * r); dots[i].position.copy(v); }); t2.update(); };
}

// 平面机械臂
export function d5(root) {
  const t2 = make(root, "#e9ecef"); fill(t2.makeRectangle(320, 338, 640, 44), "#adb5bd"); fill(t2.makeRectangle(110, 300, 110, 36), "#495057"); fill(t2.makeRectangle(530, 300, 110, 36), "#495057"); fill(t2.makeRectangle(320, 298, 96, 40), "#212529"); const L = [128, 112, 40], C = ["#f77f00", "#fcbf49", "#d62828"], arm = (i) => { const r = fill(t2.makeRoundedRectangle(L[i] / 2, 0, L[i] + 26, 34 - i * 5, 14), C[i]); return [r, fill(t2.makeCircle(0, 0, 9), "#212529")]; }, f = [-1, 1].map((s) => { const g = fill(t2.makeRectangle(L[2] + 20, s * 22, 30, 9), "#212529"); return g; }), hand = t2.makeGroup(...arm(2), ...f); hand.position.set(L[1], 0); const fore = t2.makeGroup(...arm(1), hand); fore.position.set(L[0], 0); const up = t2.makeGroup(...arm(0), fore); up.position.set(320, 276); const ball = fill(t2.makeCircle(0, 0, 20), "#003049");
  const ik = (x, y) => { const dx = x - 320, dy = y - 276, d = Math.min(Math.hypot(dx, dy), L[0] + L[1] - 1), b = Math.acos((d * d - L[0] ** 2 - L[1] ** 2) / (2 * L[0] * L[1])) * (dx < 0 ? -1 : 1), a = Math.atan2(dy, dx) - Math.atan2(L[1] * Math.sin(b), L[0] + L[1] * Math.cos(b)); return [a, b]; };
  return (t) => { const k = seg(t, 1.5, 3.3), x = lerp(110, 530, k), y = 200 - Math.sin(k * Math.PI) * 98 - (1 - seg(t, 0.3, 0.9)) * 50 - seg(t, 3.9, 4.5) * 50 + 4, sx = x < 320 ? -1 : 1, b0 = ik(110, y)[1], b1 = ik(530, y)[1]; let [a, b] = ik(x, y); const mid = clamp((x - 270) / 100); if (x > 270 && x < 370) { const d = Math.hypot(x - 320, y - 276); void d; } up.rotation = a; fore.rotation = b; hand.rotation = Math.PI / 2 - a - b; const g = seg(t, 1, 1.4) * (1 - seg(t, 3.45, 3.8)); f.forEach((q, i) => { q.position.y = (i ? 1 : -1) * lerp(30, 22, g); }); const held = t > 1.2 && t < 3.6; ball.position.set(held ? x : t < 1.2 ? 110 : 530, held ? y + L[2] + 22 : 262); t2.update(); void [sx, b0, b1, mid]; };
}
