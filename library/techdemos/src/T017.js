/* Rough.js：所有线条与填充都由 rough.generator 产出，分段显示靠截取它给出的笔画序列。 */
import rough from "roughjs";
import { W, H, FONT, TAU, canvas, clamp, seg, ease, lerp } from "./_kit.js";

const gen = rough.generator();
/** 只画前 k 段：先描边，后填充 */
const part = (d, k, split = 0.5) => ({ ...d, sets: d.sets.map((s) => { const q = s.type === "path" ? clamp(k / split) : clamp((k - split) / (1 - split)); return { ...s, ops: s.ops.slice(0, Math.round(s.ops.length * q)) }; }).filter((s) => s.ops.length) });
const paper = (c, col, dot) => { c.fillStyle = col; c.fillRect(0, 0, W, H); c.fillStyle = dot; for (let x = 20; x < W; x += 20) for (let y = 20; y < H; y += 20) c.fillRect(x, y, 1.4, 1.4); };
const word = (c, s, x, y, size, col, a = 1) => { c.globalAlpha = a; c.fillStyle = col; c.font = `900 ${size}px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(s, x, y); c.globalAlpha = 1; };
const open = (root) => { const cv = canvas(root); return [cv.getContext("2d"), rough.canvas(cv)]; };
export const posters = { 1: 3.6, 4: 4 };

// 手绘框架图
export function d1(root) {
  const [c, rc] = open(root), ink = { stroke: "#1f2430", strokeWidth: 3, roughness: 2.4, bowing: 2 };
  const boxes = [["想法", 40, 120, "#ffd84d", 0.1], ["草稿", 252, 120, "#8fd3ff", 1.4], ["成片", 464, 120, "#ff9d8a", 2.7]].map(([s, x, y, f, at], i) => ({ s, x, y, at, d: gen.rectangle(x, y, 136, 104, { ...ink, seed: 11 + i, fill: f, fillStyle: "hachure", hachureGap: 7, fillWeight: 3.4, hachureAngle: -41 + i * 9 }) }));
  const arrow = (x, at, seed) => [gen.curve([[x, 172], [x + 26, 160], [x + 58, 172]], { ...ink, seed }), gen.linearPath([[x + 44, 156], [x + 60, 172], [x + 42, 186]], { ...ink, seed: seed + 1 })].map((d) => ({ d, at }));
  const arrows = [...arrow(184, 1.05, 31), ...arrow(396, 2.35, 41)], back = gen.curve([[532, 236], [500, 306], [330, 322], [150, 306], [110, 240]], { ...ink, stroke: "#e2452f", seed: 5 }), tip = gen.linearPath([[96, 262], [109, 238], [130, 256]], { ...ink, stroke: "#e2452f", seed: 6 });
  return (t) => {
    paper(c, "#fbf7ec", "#d8d0bb");
    boxes.forEach((b) => { rc.draw(part(b.d, seg(t, b.at, b.at + 0.95, ease.lin), 0.4)); word(c, b.s, b.x + 68, b.y + 52, 34, "#1f2430", seg(t, b.at + 0.5, b.at + 0.75)); });
    arrows.forEach((a) => rc.draw(part(a.d, seg(t, a.at, a.at + 0.35, ease.lin), 1)));
    rc.draw(part(back, seg(t, 3.5, 4.1, ease.lin), 1)); rc.draw(part(tip, seg(t, 4.1, 4.25, ease.lin), 1));
    word(c, "不满意就重来", 320, 290, 22, "#e2452f", seg(t, 4.0, 4.3)); word(c, "一条视频怎么来的", 320, 58, 30, "#1f2430", seg(t, 0, 0.3));
  };
}

// 六种填充
export function d2(root) {
  const [c, rc] = open(root), list = [["hachure", "斜线", "#e2452f"], ["cross-hatch", "交叉线", "#1c6dd0"], ["dots", "圆点", "#137a4b"], ["zigzag", "锯齿", "#d98200"], ["zigzag-line", "碎折线", "#7b3fb8"], ["dashed", "虚线", "#0f7f8c"]];
  const all = list.map(([fillStyle, , col], i) => gen.circle(120 + (i % 3) * 200, 98 + (i > 2) * 164, 118, { seed: 70 + i, stroke: "#22252c", strokeWidth: 2.6, roughness: 1.5, fill: col, fillStyle, fillWeight: fillStyle === "dots" ? 2.2 : 2.6, hachureGap: fillStyle === "dots" ? 9 : 8, zigzagOffset: 7, dashOffset: 9, dashGap: 7 }));
  return (t) => { paper(c, "#ffffff", "#e4e6ea"); all.forEach((d, i) => { const at = 0.1 + i * 0.55; rc.draw(part(d, seg(t, at, at + 1.3, ease.lin), 0.25)); word(c, list[i][1], 120 + (i % 3) * 200, 98 + (i > 2) * 164 + 78, 20, "#22252c", seg(t, at, at + 0.3)); }); };
}

// 抖线房屋
export function d3(root) {
  const [c, rc] = open(root), G = (seed) => { const o = { seed, roughness: 1.7, stroke: "#20304a", strokeWidth: 3 }; return [
    gen.line(20, 292, 620, 292, o), gen.rectangle(216, 160, 208, 132, { ...o, fill: "#ffe9bd", fillStyle: "solid" }), gen.polygon([[190, 164], [320, 72], [450, 164]], { ...o, fill: "#e2563c", hachureGap: 6, fillWeight: 3 }),
    gen.rectangle(296, 214, 48, 78, { ...o, fill: "#2d7f77", fillStyle: "solid" }), gen.rectangle(238, 190, 40, 38, { ...o, fill: "#9ed8f2", fillStyle: "solid" }), gen.rectangle(362, 190, 40, 38, { ...o, fill: "#9ed8f2", fillStyle: "solid" }), gen.rectangle(376, 74, 26, 50, { ...o, fill: "#c9b59a", fillStyle: "solid" }),
    gen.circle(540, 70, 58, { ...o, stroke: "#e39a00", fill: "#ffc93c", hachureGap: 5 }), gen.line(110, 292, 110, 214, { ...o, strokeWidth: 7, stroke: "#7a4c2c" }), gen.circle(110, 178, 104, { ...o, fill: "#6fb65a", fillStyle: "zigzag", hachureGap: 7, fillWeight: 2.5 }), gen.circle(338, 254, 6, o)]; };
  const takes = Array.from({ length: 30 }, (_, i) => G(200 + i * 17)), puff = (i, x, y, r) => gen.circle(x, y, r, { seed: 900 + i, roughness: 2, stroke: "#6d7c94", strokeWidth: 2.4 });
  return (t) => { const n = Math.floor(t * 6); c.fillStyle = "#dff0f5"; c.fillRect(0, 0, W, H); c.fillStyle = "#cfe3b4"; c.fillRect(0, 292, W, 68); takes[n].forEach((d) => rc.draw(d));
    for (let i = 0; i < 4; i++) { const u = (t / 2.5 + i / 4) % 1; c.globalAlpha = Math.sin(u * Math.PI); rc.draw(puff(n * 5 + i, 390 + u * 70 + Math.sin(u * 7) * 8, 62 - u * 52, 12 + u * 26)); c.globalAlpha = 1; } word(c, "形状没变，只换了笔触种子", 320, 330, 20, "#20304a"); };
}

// 草图柱状图
export function d4(root) {
  const [c, rc] = open(root), v = [["一月", 84], ["二月", 122], ["三月", 98], ["四月", 208], ["五月", 146]], pencil = { stroke: "#33363c", strokeWidth: 2, roughness: 1.8 };
  const axis = [gen.line(70, 30, 70, 300, { ...pencil, seed: 3 }), gen.line(60, 300, 600, 300, { ...pencil, seed: 4 })], ring = gen.ellipse(402, 74, 128, 62, { seed: 9, stroke: "#dc2f2f", strokeWidth: 4, roughness: 2.6 });
  const bar = (i, h) => gen.rectangle(98 + i * 100, 300 - h, 66, h, { ...pencil, seed: 20 + i, fill: i === 3 ? "#33363c" : "#7b8088", hachureGap: i === 3 ? 4.5 : 7, fillWeight: 1.8, hachureAngle: 55 });
  return (t) => { paper(c, "#f6f5f1", "#dedcd4"); axis.forEach((d) => rc.draw(part(d, seg(t, 0, 0.5, ease.lin), 1)));
    v.forEach(([s, h], i) => { const k = seg(t, 0.4 + i * 0.42, 1.5 + i * 0.42, ease.out); if (k > 0.02) rc.draw(bar(i, h * k)); word(c, s, 131 + i * 100, 324, 19, "#33363c", seg(t, 0.3 + i * 0.42, 0.6 + i * 0.42)); if (i !== 3) word(c, String(Math.round(h * k)), 131 + i * 100, 284 - h * k, 20, "#33363c", clamp(k * 4)); });
    word(c, String(Math.round(208 * seg(t, 1.66, 2.76, ease.out))), 402, 74, 34, "#dc2f2f", seg(t, 1.7, 2)); rc.draw(part(ring, seg(t, 3.1, 3.7, ease.lin), 1)); };
}

// 由工整变潦草
export function d5(root) {
  const [c, rc] = open(root);
  return (t) => { const k = seg(t, 0.6, 3.9, ease.sine), r = k * 5.2, o = (i, x) => ({ seed: 40 + i, roughness: r, bowing: 0.4 + r, stroke: "#f4f1e6", strokeWidth: 3, hachureGap: 9, fillWeight: 2.4, fillStyle: "hachure", ...x });
    c.fillStyle = "#1f4a3c"; c.fillRect(0, 0, W, H); [gen.circle(120, 150, 130, o(1, { fill: "#ffd166" })), gen.rectangle(256, 86, 128, 128, o(2, { fill: "#ef8a7a" })), gen.polygon([[520, 78], [596, 214], [444, 214]], o(3, { fill: "#8ecae6" })), gen.line(60, 262, 580, 262, o(4))].forEach((d) => rc.draw(d));
    word(c, "粗糙度", 250, 306, 26, "#f4f1e6"); word(c, r.toFixed(1), 372, 306, 40, "#ffd166"); };
}
