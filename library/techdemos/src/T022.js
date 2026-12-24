/* Zdog：圆润的伪立体造型，全部由 Zdog 形状搭成并投影。 */
import Zdog from "zdog";
import { canvas, seg, TAU } from "./_kit.js";
const scene = (root, bg, zoom = 1) => { root.style.background = bg; const c = canvas(root); return new Zdog.Illustration({ element: c, zoom, dragRotate: false, resize: false }); }, S = Zdog.Shape, show = (i) => i.updateRenderGraph();
export const posters = { 1: 1.2, 2: 1.4, 3: 1, 4: 2.2, 5: 2.6 };

// 圆润小屋
export function d1(root) {
  const z = scene(root, "#ffe8d6", 2.1), W = "#cb997e", D = "#7f5539"; new Zdog.Box({ addTo: z, width: 70, height: 44, depth: 50, stroke: 6, color: "#ddb892", leftFace: W, rightFace: W, topFace: "#ede0d4", bottomFace: D, translate: { y: 18 } });
  const roof = new Zdog.Group({ addTo: z, translate: { y: -4 } }); for (const s of [-1, 1]) new S({ addTo: roof, path: [{ x: 0, y: -30, z: -30 }, { x: 0, y: -30, z: 30 }, { x: s * 44, y: 4, z: 30 }, { x: s * 44, y: 4, z: -30 }], stroke: 8, fill: true, color: s < 0 ? "#bc4749" : "#a4343a" }); for (const s of [-1, 1]) new S({ addTo: z, path: [{ x: 0, y: -30, z: s * 25 }, { x: 35, y: -4, z: s * 25 }, { x: -35, y: -4, z: s * 25 }], stroke: 5, fill: true, color: "#ddb892" });
  new Zdog.Rect({ addTo: z, width: 13, height: 25, stroke: 5, fill: true, color: D, translate: { x: -14, y: 27, z: 30 } }); for (const [x, y, zz, r] of [[17, 14, 30, 0], [-40, 14, 0, TAU / 4], [40, 14, 0, TAU / 4], [0, 14, -30, 0]]) new Zdog.Rect({ addTo: z, width: 15, height: 13, stroke: 5, fill: true, color: "#90e0ef", translate: { x, y, z: zz }, rotate: { y: r } }); new S({ addTo: z, path: [{ y: 0 }, { y: -22 }], stroke: 13, color: "#6b705c", translate: { x: 22, y: -22, z: -10 } }); new Zdog.Ellipse({ addTo: z, diameter: 150, stroke: 6, fill: true, color: "#a5a58d", rotate: { x: TAU / 4 }, translate: { y: 48 } });
  return (t) => { z.rotate.set({ x: -0.38, y: 0.5 - t * TAU / 5 }); show(z); };
}

// 糖果行星
export function d2(root) {
  const z = scene(root, "#3c096c", 2.5), tilt = new Zdog.Anchor({ addTo: z, rotate: { z: 0.35 } }); new S({ addTo: tilt, stroke: 62, color: "#ff8fab" }); const spots = new Zdog.Anchor({ addTo: tilt }); for (const [a, b, d] of [[0.3, 0.3, 13], [1.6, -0.4, 17], [2.9, 0.5, 11], [4.1, -0.1, 19], [5.3, 0.5, 10]]) new Zdog.Hemisphere({ addTo: spots, diameter: d, stroke: false, color: "#fb6f92", backface: "#fb6f92", translate: { x: Math.sin(a) * 30 * Math.cos(b), y: Math.sin(b) * 30, z: Math.cos(a) * 30 * Math.cos(b) }, rotate: { y: -a, x: b } });
  for (const [d, c, w] of [[88, "#ffd60a", 6], [104, "#ffea70", 4]]) new Zdog.Ellipse({ addTo: tilt, diameter: d, stroke: w, color: c, rotate: { x: TAU / 4 } }); const m = new Zdog.Anchor({ addTo: tilt }); new S({ addTo: m, stroke: 14, color: "#72efdd", translate: { x: 66 } }); return (t) => { z.rotate.x = -0.42 + Math.sin(t * 1.25) * 0.08; spots.rotate.y = -t * 1.3; m.rotate.y = t * 2.5 + 1; show(z); };
}

// 玩具汽车
export function d3(root) {
  const z = scene(root, "#8ecae6", 2.5), car = new Zdog.Anchor({ addTo: z, translate: { y: 8 } }), R = "#e63946"; new Zdog.Box({ addTo: car, width: 78, height: 14, depth: 34, stroke: 14, color: R, topFace: "#ef5b66", leftFace: "#c92f3c", rightFace: "#c92f3c", bottomFace: "#9d1f2b" }); new Zdog.Box({ addTo: car, width: 34, height: 16, depth: 28, stroke: 12, color: "#f1faee", topFace: R, leftFace: "#a8dadc", rightFace: "#a8dadc", translate: { x: -5, y: -22 } }); for (const s of [-1, 1]) new Zdog.Rect({ addTo: car, width: 24, height: 9, stroke: 3, fill: true, color: "#1d3557", translate: { x: -5, y: -22, z: s * 21 } }); for (const s of [-1, 1]) new S({ addTo: car, stroke: 9, color: "#ffe066", translate: { x: 45, y: 0, z: s * 13 } });
  const W = []; for (const x of [-25, 25]) for (const s of [-1, 1]) { const w = new Zdog.Anchor({ addTo: car, translate: { x, y: 14, z: s * 25 } }); new Zdog.Ellipse({ addTo: w, diameter: 14, stroke: 9, fill: true, color: "#1d3557" }); for (const k of [0, 1]) new S({ addTo: w, path: [{ x: -6 }, { x: 6 }], stroke: 3, color: "#f1faee", rotate: { z: k * TAU / 4 }, translate: { z: s * 5.5 } }); W.push(w); } return (t) => { z.rotate.set({ x: -0.42 }); car.rotate.y = 0.5 - t * TAU / 5; W.forEach((w) => { w.rotate.z = t * 7; }); show(z); };
}

// 爆炸拆件
export function d4(root) {
  const z = scene(root, "#ffc8dd", 2.15), G = [], part = (zz, far, fn) => { const a = new Zdog.Anchor({ addTo: z }); fn(a); G.push([a, zz, far]); }; part(-9, -56, (a) => { new Zdog.RoundedRect({ addTo: a, width: 92, height: 56, cornerRadius: 10, stroke: 14, fill: true, color: "#4a4e69" }); new Zdog.Rect({ addTo: a, width: 52, height: 34, stroke: 4, fill: true, color: "#9a8c98", translate: { z: -9 } }); }); part(6, -8, (a) => { new Zdog.RoundedRect({ addTo: a, width: 92, height: 56, cornerRadius: 10, stroke: 14, fill: true, color: "#22223b" }); new Zdog.Rect({ addTo: a, width: 15, height: 8, stroke: 4, fill: true, color: "#ffe066", translate: { x: 32, y: -18, z: 9 } }); }); part(20, 44, (a) => { for (const [d, c, w] of [[42, "#9a8c98", 12]]) new Zdog.Ellipse({ addTo: a, diameter: d, stroke: w, fill: true, color: c }); }); part(28, 88, (a) => { new Zdog.Ellipse({ addTo: a, diameter: 26, stroke: 8, fill: true, color: "#48cae4" }); new Zdog.Ellipse({ addTo: a, diameter: 7, stroke: 3, fill: true, color: "#caf0f8", translate: { x: -6, y: -6, z: 5 } }); }); const btn = new Zdog.Anchor({ addTo: z }); new S({ addTo: btn, path: [{ x: -4 }, { x: 4 }], stroke: 12, color: "#f72585", translate: { x: 30 } });
  return (t) => { const k = seg(t, 0.6, 1.7) - seg(t, 3.3, 4.4); G.forEach(([a, z0, z1]) => { a.translate.z = z0 + (z1 - z0) * k; }); btn.translate.y = -40 - 28 * k; z.rotate.set({ x: -0.28, y: 0.55 + k * 0.42 + Math.sin(t * 1.25) * 0.06 }); show(z); };
}

// 线团字母
export function d5(root) {
  const z = scene(root, "#ff9f1c", 2.3), L = [["#fff", -78, [{ x: -20, y: 28 }, { x: -20, y: -28 }, { x: 20, y: 28 }, { x: 20, y: -28 }]], ["#011627", -26, [{ x: 0, y: -28 }, { x: 0, y: 28 }]], ["#fff", 26, [{ x: 20, y: -20 }, { bezier: [{ x: 10, y: -34 }, { x: -22, y: -32 }, { x: -22, y: 0 }] }, { bezier: [{ x: -22, y: 32 }, { x: 10, y: 34 }, { x: 20, y: 20 }] }]], ["#011627", 78, [{ x: 20, y: -28 }, { x: -18, y: -28 }, { x: -18, y: 28 }, { x: 20, y: 28 }, { move: { x: -18, y: 0 } }, { x: 12, y: 0 }]]].map(([color, x, path]) => { const a = new Zdog.Anchor({ addTo: z, translate: { x } }); new S({ addTo: a, path, closed: false, stroke: 15, color }); new S({ addTo: a, path, closed: false, stroke: 15, color: color === "#fff" ? "#ffd8a0" : "#2a4a63", translate: { z: -14 } }); return a; });
  return (t) => { L.forEach((a, i) => { a.rotate.y = TAU * 0.25 * (1 - seg(t, 0.3 + i * 0.22, 1.7 + i * 0.22)) + seg(t, 3 + i * 0.16, 4.5 + i * 0.16) * TAU * 0.5 + 0.25 * seg(t, 0.3, 1.7) * Math.cos(t * 1.3); }); z.rotate.x = -0.16; show(z); };
}
