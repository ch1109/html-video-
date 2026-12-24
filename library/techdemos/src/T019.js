/* Fabric.js：选择、成组、自由画笔、裁切、改字与滤镜都用画布对象完成。 */
import * as F from "fabric";
import { along, clamp, cursor, seg, lerp, pointer } from "./_kit.js";
import { scenery } from "./_art.js";
const board = (root, bg, o = {}) => { const el = document.createElement("canvas"); root.append(el); const c = new F.Canvas(el, { width: 640, height: 360, backgroundColor: bg, enableRetinaScaling: false, renderOnAddRemove: false, selectionColor: "rgba(60,110,255,.16)", selectionBorderColor: "#3c6eff", selectionLineWidth: 2, preserveObjectStacking: true, ...o }); c.wrapperEl.style.cssText += "position:absolute;left:0;top:0"; return c; };
F.InteractiveFabricObject.ownDefaults = { ...F.InteractiveFabricObject.ownDefaults, borderColor: "#3c6eff", cornerColor: "#fff", cornerStrokeColor: "#3c6eff", cornerSize: 13, transparentCorners: false, borderScaleFactor: 2.5, originX: "center", originY: "center" };
const mouse = (root, path) => { const hand = cursor(root); let held = 0, el; return (t) => { const [x, y, d] = along(path, t); hand(x, y, d); if (d && !held) el = pointer("mousedown", x, y); else if (held && !d) pointer("mouseup", x, y, document); else pointer("mousemove", x, y, d ? document : undefined); held = d; }; };
const font = { fontFamily: "Noto Sans SC", fontWeight: 900 };
export const posters = { 1: 2.6, 2: 3.6, 3: 2.4, 4: 2.8, 5: 2.4 };

// 多选成组
export function d1(root) {
  const c = board(root, "#fff3b0"), O = [new F.Circle({ radius: 46, fill: "#e09f3e", left: 210, top: 130 }), new F.Rect({ width: 88, height: 88, rx: 14, fill: "#9e2a2b", left: 330, top: 210, angle: 12 }), new F.Triangle({ width: 96, height: 90, fill: "#335c67", left: 440, top: 125 })]; c.add(...O); let g = null, split = false; const m = mouse(root, [[0, 60, 40], [0.4, 120, 50, 1], [1.3, 530, 290, 1], [1.45, 530, 290], [2, 560, 320]]);
  return (t) => { if (t < 1.8) m(t); if (!g && t >= 1.8) { c.discardActiveObject(); c.remove(...O); g = new F.Group(O); c.add(g); c.setActiveObject(g); } if (g && !split) { g.rotate(seg(t, 1.9, 3.2) * 180); g.scale(1 - seg(t, 1.9, 2.5) * 0.2 + seg(t, 2.5, 3.2) * 0.2); g.setCoords(); } if (g && !split && t >= 3.4) { split = true; const L = g.removeAll(); c.remove(g); c.add(...L); c.setActiveObject(L[1]); L[1].x0 = L[1].left; } if (split) { const k = seg(t, 3.7, 4.6); O[1].set({ top: 180 + k * 70, left: O[1].x0 + k * 130, scaleX: 1 + k * 0.4, scaleY: 1 + k * 0.4 }); O[1].setCoords(); } c.renderAll(); };
}

// 自由画笔变对象
export function d2(root) {
  const c = board(root, "#0b3954", { isDrawingMode: true }); c.freeDrawingBrush = new F.PencilBrush(c); Object.assign(c.freeDrawingBrush, { width: 13, color: "#ff6663" }); let p = null, held = false; c.on("path:created", (e) => { p = e.path; }); const hand = cursor(root), at = (k) => { const a = k * Math.PI * 2 - Math.PI / 2, s = 6.6; return [220 + s * 16 * Math.sin(a + Math.PI / 2) ** 3, 168 - s * (13 * Math.cos(a + Math.PI / 2) - 5 * Math.cos(2 * (a + Math.PI / 2)) - 2 * Math.cos(3 * (a + Math.PI / 2)) - Math.cos(4 * (a + Math.PI / 2)))]; };
  return (t) => { const k = clamp((t - 0.2) / 1.8); if (t < 2.05) for (let i = 4; i >= 0; i--) { const [x, y] = at(clamp(k - i * 0.0046)); if (t >= 0.2 && !held) { pointer("mousedown", x, y); held = true; } else if (held) pointer("mousemove", x, y, document); hand(x, y, +held); } else if (held) { pointer("mouseup", ...at(1), document); held = false; } if (p) { if (c.isDrawingMode) { c.isDrawingMode = false; c.setActiveObject(p); p.o = { left: p.left, top: p.top }; } const a = seg(t, 2.4, 3.3), b = seg(t, 3.5, 4.4); p.set({ left: p.o.left + a * 200, scaleX: 1 - a * 0.45 + b * 0.55, scaleY: 1 - a * 0.45 + b * 0.55, angle: a * -16 + b * 16, stroke: t > 3.5 ? "#ffd166" : "#ff6663", fill: t > 3.5 ? `rgba(255,209,102,${b * 0.35})` : null }); p.setCoords(); const q = p.oCoords.br; hand(q.x, q.y, +(a > 0 && t < 4.4)); } c.renderAll(); };
}

// 图片裁成文字
export function d3(root) {
  const c = board(root, "#f5efe6"), im = new F.FabricImage(scenery("dusk", 900, 420), { left: 320, top: 180 }), clip = new F.FabricText("远方", { ...font, fontSize: 250, left: 320, top: 172, absolutePositioned: true }), edge = new F.FabricText("远方", { ...font, fontSize: 250, left: 320, top: 172, fill: null, stroke: "#33234a", strokeWidth: 3 }), ghost = new F.FabricImage(scenery("dusk", 900, 420), { left: 320, top: 180, opacity: 0.16 }); im.clipPath = clip; c.add(ghost, im, edge); const hand = cursor(root); return (t) => { const x = 320 + Math.sin(t * 1.25) * 125, y = 180 + Math.sin(t * 2.1) * 26; for (const o of [im, ghost]) { o.set({ left: x, top: y }); o.setCoords(); } im.dirty = true; hand(x, y, 1); c.renderAll(); };
}

// 画布内改字
export function d4(root) {
  const c = board(root, "#d62828"), tx = new F.Textbox("周末市集", { ...font, fontSize: 84, fill: "#fcbf49", left: 320, top: 150, width: 440, textAlign: "center", splitByGrapheme: true, cursorColor: "#fff", editingBorderColor: "#fff", selectionColor: "rgba(255,255,255,.35)" }); c.add(new F.Rect({ left: 320, top: 318, width: 640, height: 84, fill: "#003049" }), new F.FabricText("周六上午九点　河边草地", { ...font, fontSize: 26, fill: "#eae2b7", left: 320, top: 318 }), tx); const words = "旧书与咖啡市集", m = mouse(root, [[0, 540, 300], [0.5, 330, 160]]); let k = 0; const hand = cursor(root, -50, -50);
  return (t) => { if (t < 0.7) m(t); if (!tx.isEditing && t > 0.7 && t < 4) { c.setActiveObject(tx); tx.enterEditing(); tx.selectAll(); } const n = Math.floor(clamp((t - 1.2) / 1.6) * words.length); if (n > k && tx.isEditing) { k = n; tx.insertChars(words[k - 1], undefined, k === 1 ? 0 : tx.selectionStart, k === 1 ? tx.text.length : tx.selectionStart); tx.selectionStart = tx.selectionEnd = k; } if (t >= 3.1) { if (tx.isEditing) tx.exitEditing(); const u = seg(t, 3.2, 4.3); tx.set({ width: lerp(440, 600, u), fontSize: lerp(84, 78, u) }); } tx.set({ top: 150, left: 320 }); tx.setCoords(); tx.dirty = true; c.renderAll(); };
}

// 滤镜对照选区
export function d5(root) {
  const c = board(root, "#22223b"), im = new F.FabricImage(scenery("day", 520, 300), { left: 220, top: 180, scaleX: 0.74, scaleY: 0.96 }), I = F.filters; c.add(im); c.setActiveObject(im); const ui = ["亮度", "灰度", "像素化"].map((n, i) => { const e = document.createElement("div"); e.style.cssText = `position:absolute;left:452px;top:${70 + i * 82}px;width:160px;color:#f2e9e4;font-weight:900;font-size:20px`; e.innerHTML = `${n}<div style="margin-top:8px;height:10px;border-radius:5px;background:#4a4e69"><i style="display:block;height:10px;border-radius:5px;background:#ffb703;width:0"></i></div>`; root.append(e); return e.querySelector("i"); });
  return (t) => { const b = seg(t, 0.3, 1.2) - seg(t, 1.3, 1.7), g = seg(t, 1.7, 2.3) - seg(t, 2.6, 3), p = seg(t, 3, 4), z = seg(t, 4, 4.8); im.filters = [new I.Brightness({ brightness: b * 0.4 }), new I.Saturation({ saturation: -g }), ...(p > 0.02 ? [new I.Pixelate({ blocksize: Math.round(1 + p * 19) })] : [])]; im.applyFilters(); im.set({ angle: z * -8, scaleX: 0.74 - z * 0.1, scaleY: 0.96 - z * 0.13 }); im.setCoords(); [b, g, p].forEach((v, i) => { ui[i].style.width = v * 100 + "%"; }); c.renderAll(); };
}
