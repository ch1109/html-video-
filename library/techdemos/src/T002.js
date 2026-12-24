/* Motion Canvas：用生成器写的真实场景，逐帧推进。 */
import * as core from "@motion-canvas/core";
import { all, chain, createSignal, easeInOutCubic, easeOutBack, easeOutCubic, easeInOutQuad, sequence, waitFor, Vector2 } from "@motion-canvas/core";
import { Camera, Circle, Code, LezerHighlighter, Line, Node, Rect, Txt, lines, makeScene2D } from "@motion-canvas/2d";
import { parser } from "@lezer/javascript";
import { driver } from "./_mc.js";
const run = driver(core), play = (root, fn) => run(root, () => makeScene2D(fn), { scale: 1 }), F = { fontFamily: "Noto Sans SC", fontWeight: 900 }, txt = (o) => new Txt({ ...F, ...o });
export const posters = { 1: 3.2, 2: 2.4, 3: 3.4, 4: 2.2, 5: 3.6 };

// 代码逐行改写
const OLD = `function total(items) {
  let sum = 0;
  for (let i = 0; i < items.length; i++) {
    sum = sum + items[i].price;
  }
  return sum;
}`, NEW = `function total(items, off = 1) {
  const sum = items
    .filter((x) => x.inStock)
    .reduce((s, x) => s + x.price, 0);
  return sum * off;
}`;
export const d1 = (root) => play(root, function* (view) {
  view.fill("#14171f"); const code = new Code({ highlighter: new LezerHighlighter(parser), code: OLD, fontFamily: "Menlo, monospace", fontSize: 23, lineHeight: 44, x: -286, offsetX: -1 }), c = () => code; view.add(code);
  yield* waitFor(0.5); yield* c().selection(lines(1, 4), 0.4); yield* waitFor(0.15); yield* all(c().code(NEW, 1.3, easeInOutCubic), c().selection(lines(0, 5), 0.8)); yield* waitFor(0.25); yield* c().selection(lines(2, 3), 0.4); yield* waitFor(2);
});

// 公式推导：3、4、5 的单位方格逐个搬到斜边上
export const d2 = (root) => play(root, function* (view) {
  view.fill("#f7f1e1"); const u = 30, o = new Vector2(66, 42), cell = (x, y, fill, r = 0) => new Rect({ size: u - 2, x, y, fill, rotation: r, scale: 0, radius: 3 }), A = [], B = [], g = new Node({});
  view.add(new Line({ points: [[o.x, o.y], [o.x, o.y - 3 * u], [o.x + 4 * u, o.y]], closed: true, stroke: "#2b2a33", lineWidth: 4, lineJoin: "round", fill: "#fff" })); view.add(g);
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) A.push(cell(o.x - (i + 0.5) * u, o.y - (j + 0.5) * u, "#e4572e")); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) B.push(cell(o.x + (i + 0.5) * u, o.y + (j + 0.5) * u, "#2e86ab")); g.add([...A, ...B]);
  const f = [["a²", "#e4572e"], ["+ b²", "#2e86ab"], ["= c²", "#2b2a33"]].map(([text, fill], i) => txt({ text, fill, fontSize: 58, x: -290, offsetX: -1, y: -76 + i * 76, opacity: 0 })); view.add(f);
  yield* all(f[0].opacity(1, 0.4), sequence(0.035, ...A.map((x) => x.scale(1, 0.35, easeOutBack)))); yield* all(f[1].opacity(1, 0.4), sequence(0.03, ...B.map((x) => x.scale(1, 0.35, easeOutBack)))); yield* waitFor(0.1);
  const to = (k) => { const i = k % 5, j = Math.floor(k / 5); return [o.x + (4 * (i + 0.5) + 3 * (j + 0.5)) * u / 5, o.y - 3 * u + (3 * (i + 0.5) - 4 * (j + 0.5)) * u / 5]; };
  yield* all(sequence(0.055, ...[...A, ...B].map((x, k) => all(x.position(to(k), 0.7, easeInOutCubic), x.rotation(36.87, 0.7)))), chain(waitFor(1.2), f[2].opacity(1, 0.4))); yield* waitFor(1);
});

// 二叉树中序遍历
export const d3 = (root) => play(root, function* (view) {
  view.fill("#0d3b45"); const P = [[0, -130], [-150, -50], [150, -50], [-225, 34], [-75, 34], [75, 34], [225, 34]], V = [8, 4, 12, 2, 6, 10, 14], order = [3, 1, 4, 0, 5, 2, 6], E = {}, N = [];
  for (let i = 1; i < 7; i++) { const p = Math.floor((i - 1) / 2); view.add(new Line({ points: [P[p], P[i]], stroke: "#2b6a75", lineWidth: 5 })); E[i] = new Line({ points: [P[p], P[i]], stroke: "#ffc857", lineWidth: 6, end: 0 }); view.add(E[i]); }
  P.forEach((p, i) => { N[i] = new Circle({ size: 58, position: p, fill: "#17535f", stroke: "#7fc8c2", lineWidth: 4, children: [txt({ text: String(V[i]), fontSize: 26, fill: "#eafaf6" })] }); view.add(N[i]); });
  for (let i = 0; i < 7; i++) view.add(new Rect({ size: 58, x: (i - 3) * 68, y: 128, stroke: "#2b6a75", lineWidth: 4, radius: 8 }));
  yield* waitFor(0.3); let n = 0;
  for (const i of order) { const c = txt({ text: String(V[i]), fontSize: 28, fill: "#0d3b45", position: P[i], zIndex: 5 }), box = new Rect({ size: 52, position: P[i], fill: "#ffc857", radius: 26, children: [c], scale: 0.6 }); c.position(0); view.add(box); yield* all(N[i].fill("#ffc857", 0.14), N[i].scale(1.18, 0.14).to(1, 0.2), E[i] ? E[i].end(1, 0.2) : waitFor(0.2), box.position([(n++ - 3) * 68, 128], 0.52, easeInOutCubic), box.radius(8, 0.5), box.scale(1, 0.4)); N[i].children()[0].fill("#0d3b45"); } yield* waitFor(1);
});

// 信号联动
export const d4 = (root) => play(root, function* (view) {
  view.fill("#fdf6ec"); const r = createSignal(46), C = [-150, 0], n = (x) => Math.round(x).toLocaleString("en-US");
  view.add([new Circle({ position: C, size: () => r() * 2, fill: "#f7b2ad", stroke: "#c8374a", lineWidth: 6 }), new Line({ points: [C, () => [C[0] + r(), 0]], stroke: "#2d2a4a", lineWidth: 5 }), new Circle({ size: 26, x: () => C[0] + r(), fill: "#fff", stroke: "#2d2a4a", lineWidth: 6 }), txt({ text: () => "r = " + n(r()), fontSize: 26, x: C[0], y: () => -r() - 22, fill: "#2d2a4a" })]);
  [["周长", () => 2 * Math.PI * r(), "#c8374a", 942], ["面积", () => Math.PI * r() ** 2, "#e08e45", 70686]].forEach(([name, f, fill, max], i) => { const y = -78 + i * 128; view.add([txt({ text: name, fontSize: 26, x: 60, y, offsetX: -1, fill: "#2d2a4a" }), txt({ text: () => n(f()), fontSize: 48, x: 286, y: y - 2, offsetX: 1, fill }), new Rect({ x: 60, y: y + 44, offsetX: -1, height: 20, width: 226, fill: "#eadfd0", radius: 10 }), new Rect({ x: 60, y: y + 44, offsetX: -1, height: 20, width: () => Math.max(20, 226 * f() / max), fill, radius: 10 })]); });
  yield* waitFor(0.3); yield* r(132, 1.5, easeInOutCubic); yield* waitFor(0.25); yield* r(70, 1, easeInOutCubic); yield* r(118, 1.2, easeInOutQuad); yield* waitFor(1);
});

// 镜头推入架构图
export const d5 = (root) => play(root, function* (view) {
  view.fill("#101828"); const box = (t, x, y, w = 120, fill = "#26344d") => new Rect({ position: [x, y], width: w, height: 58, radius: 10, fill, stroke: "#5b7299", lineWidth: 2.500, children: [txt({ text: t, fontSize: 20, fill: "#e8eef9" })] }), L = (a, b) => new Line({ points: [a, b], stroke: "#5b7299", lineWidth: 3, endArrow: true, arrowSize: 9 });
  const others = [L([-190, -90], [-132, -90]), L([-8, -90], [50, -90]), L([110, -60], [110, 22]), L([-70, -60], [-70, 22]), L([-8, 52], [48, 52]), box("用户", -250, -90), box("网关", -70, -90), box("服务", 110, -90), box("队列", -70, 52), box("数据库", 262, 52, 96)], inner = [["查键", "#f6ae2d"], ["未命中", "#f26419"], ["回填", "#86bbd8"]].map(([t, fill], i) => new Rect({ x: -45 + i * 45, y: 9, width: 40, height: 22, radius: 4, fill, scale: 0, children: [txt({ text: t, fontSize: 10, fill: "#101828" })] })), head = txt({ text: "缓存", fontSize: 20, fill: "#101828" }), node = new Rect({ position: [110, 52], width: 120, height: 58, radius: 10, fill: "#f8d66d", children: [head, ...inner] }), l2 = L([172, 52], [212, 52]); others.push(l2);
  const lens = new Camera({ scene: new Node({ children: [...others, node] }) }), cam = () => lens; view.add(lens); yield* waitFor(0.7);
  yield* all(cam().centerOn([110, 52], 1.4, easeInOutCubic), cam().zoom(3.4, 1.4, easeInOutCubic), ...others.map((x) => x.opacity(0.18, 1)), node.size([150, 62], 1.4), node.fill("#fff6d6", 1.4), head.fontSize(12, 1.2), head.y(-18, 1.2)); yield* sequence(0.32, ...inner.map((x) => x.scale(1, 0.4, easeOutBack))); yield* waitFor(2);
});
