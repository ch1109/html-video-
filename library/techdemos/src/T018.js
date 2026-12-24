/* Konva：图层、变换框、拖拽与命中检测都由 Konva 完成，脚本派发鼠标事件或改节点属性。 */
import Konva from "konva";
import { along, clamp, cursor, seg, lerp, pointer } from "./_kit.js";
import { scenery } from "./_art.js";
Konva.autoDrawEnabled = false; Konva.pixelRatio = 1;
const stage = (root, n = 2) => { const box = document.createElement("div"); box.style.cssText = "position:absolute;inset:0"; root.append(box); const s = new Konva.Stage({ container: box, width: 640, height: 360 }), L = Array.from({ length: n }, () => { const l = new Konva.Layer(); s.add(l); return l; }); return [s, ...L]; };
const T = (o) => new Konva.Text({ fontFamily: "Noto Sans SC", fontStyle: "900", fontSize: 24, ...o });
/** 按时刻表移动鼠标并派发事件，驱动 Konva 自己的拖拽与悬停 */
const mouse = (root, path) => { const hand = cursor(root); let held = 0, el; const both = (k, x, y, e) => { pointer("pointer" + k, x, y, e); return pointer("mouse" + k, x, y, e); }; return (t) => { const [x, y, d] = along(path, t); hand(x, y, d); if (d && !held) el = both("down", x, y); else if (held && !d) both("up", x, y, el); else both("move", x, y, d ? el : undefined); held = d; }; };
export const posters = { 1: 3, 2: 2.2, 3: 2.4, 4: 3.6, 5: 1.6 };

// 图片标注
export function d1(root) {
  const [s, A, B] = stage(root), at = [[0.3, 1], [1.2, 1.9], [2, 2.6]]; A.add(new Konva.Image({ image: scenery("day"), width: 640, height: 360 })); const box = new Konva.Rect({ x: 366, y: 62, stroke: "#ff2e63", strokeWidth: 5, dash: [14, 7] }), arr = new Konva.Arrow({ points: [], stroke: "#ffe600", fill: "#ffe600", strokeWidth: 7, pointerLength: 20, pointerWidth: 20 }), lab = new Konva.Label({ x: 40, y: 34, opacity: 0 }); lab.add(new Konva.Tag({ fill: "#ffe600", cornerRadius: 6 }), T({ text: "这里太亮，压一档", padding: 12, fill: "#1d1d1d" })); B.add(box, arr, lab); const chip = document.createElement("div"); chip.style.cssText = "position:absolute;right:16px;bottom:14px;background:#111c;color:#fff;font-weight:900;font-size:18px;padding:8px 14px;border-radius:8px"; root.append(chip);
  return (t) => { const a = seg(t, ...at[0]), b = seg(t, ...at[1]), c = seg(t, ...at[2]); box.size({ width: 130 * a, height: 104 * a }); arr.points([270, 78, lerp(270, 356, b), lerp(78, 104, b)]); arr.visible(b > 0.02); lab.opacity(c); B.visible(!(t > 3.4 && t < 4.2)); chip.textContent = B.visible() ? "标注层：显示" : "标注层：隐藏"; s.draw(); };
}

// 变换控制框
export function d2(root) {
  const [s, A] = stage(root, 1), g = new Konva.Group({ x: 320, y: 180 }); A.add(new Konva.Rect({ width: 640, height: 360, fill: "#ffd6e0" })); for (let i = 0; i < 40; i++) A.add(new Konva.Circle({ x: (i % 8) * 90 + (i >> 3) % 2 * 45, y: (i >> 3) * 88, radius: 7, fill: "#ffb3c6" })); g.add(new Konva.Star({ numPoints: 12, innerRadius: 58, outerRadius: 74, fill: "#7209b7" }), T({ text: "新品", fontSize: 44, x: -44, y: -24, fill: "#fff" })); const tr = new Konva.Transformer({ nodes: [g], anchorSize: 15, anchorStroke: "#3a0ca3", anchorFill: "#fff", borderStroke: "#3a0ca3", borderStrokeWidth: 3, rotateAnchorOffset: 34 }); A.add(g, tr); const hand = cursor(root);
  return (t) => { const a = seg(t, 0.4, 1.5), b = seg(t, 1.8, 2.9), c = seg(t, 3.2, 4.2); g.scale({ x: 1 + a * 0.75 + c * 0.9, y: 1 + a * 0.75 - c * 0.55 }); g.rotation(b * 32 - c * 32); tr.forceUpdate(); const n = tr.findOne(t < 1.65 ? ".bottom-right" : t < 3.05 ? ".rotater" : ".middle-right").getAbsolutePosition(); hand(n.x, n.y, +((t > 0.4 && t < 1.5) || (t > 1.8 && t < 2.9) || (t > 3.2 && t < 4.2))); s.draw(); };
}

// 分层拖拽
export function d3(root) {
  const [s, A, B] = stage(root); A.add(new Konva.Image({ image: scenery("desert"), width: 640, height: 360 })); const tent = new Konva.Group({ x: 180, y: 300, draggable: true }), man = new Konva.Group({ x: 470, y: 300, draggable: true }); tent.add(new Konva.Line({ points: [-105, 0, 0, -140, 105, 0], closed: true, fill: "#2a9d8f" }), new Konva.Line({ points: [-30, 0, 0, -80, 30, 0], closed: true, fill: "#124e47" })); man.add(new Konva.Circle({ y: -118, radius: 22, fill: "#ffd7ba" }), new Konva.Rect({ x: -26, y: -96, width: 52, height: 66, cornerRadius: 16, fill: "#e63946" }), new Konva.Rect({ x: -20, y: -34, width: 15, height: 34, fill: "#1d3557" }), new Konva.Rect({ x: 5, y: -34, width: 15, height: 34, fill: "#1d3557" }), new Konva.Rect({ x: -30, y: -144, width: 60, height: 14, cornerRadius: 7, fill: "#1d3557" })); B.add(man, tent); const tag = document.createElement("div"); tag.style.cssText = "position:absolute;left:16px;top:14px;color:#fff;background:#0009;font-weight:900;font-size:18px;padding:8px 14px;border-radius:8px"; root.append(tag); const m = mouse(root, [[0, 560, 90], [0.6, 470, 235, 1], [0.8, 470, 235, 1], [1.8, 232, 240, 1], [2, 232, 240], [3.1, 120, 290, 1], [3.3, 120, 290, 1], [4.3, 400, 296, 1], [4.4, 400, 296]]);
  return (t) => { m(t); if (t > 2.4) man.moveToTop(); tag.textContent = t > 2.4 ? "人物移到帐篷前" : "人物在帐篷后"; s.draw(); };
}

// 座位选择图
export function d4(root) {
  const [s, A] = stage(root, 1), pick = new Set(), sum = T({ x: 40, y: 312, fontSize: 28, fill: "#fff" }); A.add(new Konva.Rect({ width: 640, height: 360, fill: "#1a1423" }), new Konva.Line({ points: [120, 40, 320, 24, 520, 40], tension: 0.5, stroke: "#f6e7cb", strokeWidth: 7, shadowColor: "#f6e7cb", shadowBlur: 24 }), sum);
  for (let r = 0; r < 5; r++) for (let c = 0; c < 12; c++) { const taken = (r * 7 + c * 5) % 9 === 0, k = new Konva.Rect({ x: 74 + c * 42 + (c > 5 ? 16 : 0), y: 76 + r * 44, width: 32, height: 32, cornerRadius: [10, 10, 4, 4], fill: taken ? "#3a3146" : "#7a6c8f" }); if (!taken) { k.on("mouseenter", () => { if (!pick.has(k)) k.fill("#cbb8e8"); }); k.on("mouseleave", () => { if (!pick.has(k)) k.fill("#7a6c8f"); }); k.on("click", () => { pick.add(k); k.fill("#ff9f1c"); }); } A.add(k); }
  const P = [[0, 90, 300]], click = (t, c, r) => { const x = 90 + c * 42 + (c > 5 ? 16 : 0), y = 92 + r * 44; P.push([t, x, y], [t + 0.12, x, y, 1], [t + 0.22, x, y]); }; click(0.9, 3, 2); click(1.5, 4, 2); click(2.1, 5, 2); click(2.7, 6, 2); click(3.4, 7, 2); P.push([4.6, 560, 330]); const m = mouse(root, P); return (t) => { m(t); sum.text(`已选 ${pick.size} 座　合计 ¥${pick.size * 45}`); s.draw(); };
}

// 连线节点板
export function d5(root) {
  const [s, A, B] = stage(root), N = [["脚本", 320, 180, "#ff6b35"], ["画面", 110, 80, "#004e89"], ["声音", 110, 280, "#1a936f"], ["字幕", 540, 80, "#8e4a9e"], ["成片", 540, 280, "#c8963e"]].map(([n, x, y, fill]) => { const g = new Konva.Group({ x, y, draggable: true }); g.add(new Konva.Rect({ x: -56, y: -30, width: 112, height: 60, cornerRadius: 14, fill, shadowColor: "#0003", shadowBlur: 10, shadowOffsetY: 4 }), T({ text: n, x: -56, width: 112, align: "center", y: -13, fill: "#fff" })); B.add(g); return g; }), E = [[0, 1], [0, 2], [0, 3], [0, 4], [3, 4]].map(([a, b]) => { const l = new Konva.Line({ stroke: "#8a8f98", strokeWidth: 5, bezier: true }); A.add(l); const up = () => { const p = N[a].position(), q = N[b].position(), m = (p.x + q.x) / 2; l.points([p.x, p.y, m, p.y, m, q.y, q.x, q.y]); }; N[a].on("dragmove", up); N[b].on("dragmove", up); up(); return l; }); s.container().style.background = "radial-gradient(#cfd4da 1.6px,transparent 2px) 0 0/22px 22px,#f4f5f7";
  const m = mouse(root, [[0, 420, 330], [0.5, 340, 190, 1], [0.7, 340, 190, 1], [1.6, 300, 76, 1], [2.6, 380, 296, 1], [3.3, 330, 180, 1], [3.4, 330, 180], [3.9, 550, 80, 1], [4.8, 450, 60, 1]]); return (t) => { m(t); s.draw(); };
}
