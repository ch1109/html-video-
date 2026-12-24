/* Revideo：同一个场景模板，用变量渲染出多个版本。 */
import * as core from "@revideo/core";
import { all, easeInOutCubic, easeOutBack, easeOutCubic, sequence, useScene, waitFor } from "@revideo/core";
import { Circle, Img, Line, Node, Path, Rect, Txt, makeScene2D } from "@revideo/2d";
import { driver } from "./_mc.js";
import { html } from "./_kit.js";
const run = driver(core), F = { fontFamily: "Noto Sans SC", fontWeight: 900 }, txt = (o) => new Txt({ ...F, ...o }), v = (k) => useScene().variables.get(k, null)(), scene = (fn) => () => makeScene2D("demo", fn);
/** 把几个版本摆在同一画面里，每个版本都是独立渲染的场景 */
const wall = async (root, bg, list) => { root.style.background = bg; const S = []; for (const [make, x, y, w, h, vars] of list) { const s = await run(root, make, { w, h, vars }); Object.assign(s.canvas.style, { position: "absolute", left: x + "px", top: y + "px" }); S.push(s); } return async (t) => { for (const s of S) await s(t); }; };
export const posters = { 1: 2.6, 2: 2.6, 3: 1.6, 4: 2.8, 5: 2.6 };

// 一模板四城市
const weather = scene(function* (view) {
  const sun = v("kind") === "sun", snow = v("kind") === "snow", name = txt({ text: v("city"), fontSize: 38, fill: v("ink"), x: -134, y: -46, offsetX: -1, opacity: 0 }), deg = txt({ text: "0°", fontSize: 66, fill: v("ink"), x: -134, y: 30, offsetX: -1 }), icon = new Node({ x: 84, y: -10, scale: 0 }), fall = core.createSignal(0);
  view.fill(v("bg")); if (sun) icon.add([...Array(8)].map((_, i) => new Rect({ width: 10, height: 26, radius: 5, fill: v("hot"), position: [Math.cos(i * Math.PI / 4) * 58, Math.sin(i * Math.PI / 4) * 58], rotation: i * 45 + 90 })).concat(new Circle({ size: 74, fill: v("hot") })));
  else { const D = []; for (let i = 0; i < 5; i++) { const d = snow ? new Circle({ size: 9, fill: "#fff" }) : new Rect({ width: 5, height: 18, radius: 3, fill: v("hot"), rotation: 14 }); const k = () => (fall() + (i * 3) / 5) % 1; d.x(() => -36 + i * 18 - (snow ? 0 : k() * 12)); d.y(() => 24 + k() * 62); d.opacity(() => 1 - k() ** 3); D.push(d); } icon.add([...D, new Circle({ size: 58, x: -28, fill: v("cloud") }), new Circle({ size: 76, x: 8, y: -14, fill: v("cloud") }), new Rect({ width: 116, height: 38, y: 12, radius: 19, fill: v("cloud") })]); }
  view.add([name, deg, icon]); yield sun ? icon.rotation(150, 6, core.linear) : fall(snow ? 4 : 8, 6, core.linear);
  yield* all(name.opacity(1, 0.5), name.x(-134, 0).to(-134, 0.1), icon.scale(1, 0.9, easeOutBack), core.tween(1.8, (k) => deg.text(Math.round(easeOutCubic(k, 0, v("deg"))) + "°"))); yield* waitFor(4);
});
export const d1 = (root) => wall(root, "#fff", [["上海", 26, "rain", "#3c5a78", "#fff", "#9fd3ff", "#dbe6f0"], ["三亚", 33, "sun", "#ffcf56", "#7a2e0e", "#f2612c", ""], ["哈尔滨", -14, "snow", "#8fb8d9", "#12304d", "#fff", "#f2f7fb"], ["昆明", 21, "sun", "#bfe3a1", "#1f4d2b", "#f7a823", ""]].map(([city, deg, kind, bg, ink, hot, cloud], i) => [weather, (i % 2) * 322, i > 1 ? 181 : 0, 318, 179, { city, deg, kind, bg, ink, hot, cloud }]));

// 商品批量广告
const goods = [["马克杯", 39, "陶瓷 350ml", "#e4572e", "M-40-46H34V38Q34 50 22 50H-28Q-40 50-40 38ZM34-26H50Q66-26 66-8V6Q66 22 50 22H34V8H46Q52 8 52 2V-4Q52-12 46-12H34Z"], ["台灯", 129, "三档调光", "#3a7d44", "M-46-2-24-50H24L46-2ZM-5-2H5V42H-5ZM-32 42H32V52H-32Z"], ["帆布包", 59, "能装电脑", "#2e5eaa", "M-46-14H46L38 52H-38ZM-26-14Q-26-52 0-52 26-52 26-14H16Q16-42 0-42-16-42-16-14Z"], ["花瓶", 88, "手工拉坯", "#8d5a97", "M-16-52H16V-30Q42-12 42 16 42 52 0 52-42 52-42 16-42-12-16-30Z"], ["积木", 45, "一盒六十块", "#d99a00", "M-52 4H-4V52H-52ZM4 4H52V52H4ZM-24-48H24V-2H-24Z"]];
const ad = scene(function* (view) {
  const rows = v("rows"), stage = new Rect({ x: 118, width: 404, height: 360, clip: true, fill: "#fff" }); view.fill("#23252b"); view.add(stage); const mark = new Rect({ x: -202, y: -96, width: 218, height: 44, radius: 6, fill: "#fff" }); view.add([txt({ text: "商品表", fontSize: 20, fill: "#9aa0ad", x: -306, y: -146, offsetX: -1 }), mark]);
  const cells = rows.map((r, i) => { const a = txt({ text: r[0], fontSize: 20, x: -300, y: -96 + i * 54, offsetX: -1, fill: "#d5d8e0" }), b = txt({ text: "¥" + r[1], fontSize: 20, x: -104, y: -96 + i * 54, offsetX: 1, fill: "#d5d8e0" }); view.add([a, b]); return [a, b]; }); let last = null;
  for (const [i, r] of rows.entries()) { const p = new Rect({ width: 404, height: 360, x: i ? 404 : 0, fill: r[3] + "26", children: [new Rect({ width: 404, height: 360, fill: "#fff", zIndex: -1 }), new Circle({ x: 76, y: -14, size: 220, fill: r[3] }), new Path({ data: r[4], fill: "#fff", x: 76, y: -14, scale: 0.4 }), txt({ text: r[0], fontSize: 40, x: -180, y: -120, offsetX: -1, fill: "#23252b" }), txt({ text: r[2], fontSize: 20, x: -180, y: 128, offsetX: -1, fill: "#23252b" }), txt({ text: "¥" + r[1], fontSize: 50, x: 184, y: 128, offsetX: 1, fill: r[3] })] }); stage.add(p); cells.forEach((c, k) => c.forEach((x) => x.fill(k === i ? "#23252b" : "#d5d8e0")));
    yield* all(p.x(0, 0.3, easeOutCubic), last ? last.x(-404, 0.3, easeOutCubic) : waitFor(0.3), mark.y(-96 + i * 54, 0.25), p.children()[2].scale(1.5, 0.5, easeOutBack)); yield* waitFor(0.47); last?.remove(); last = p; } yield* waitFor(2);
});
export const d2 = (root) => wall(root, "#23252b", [[ad, 0, 0, 640, 360, { rows: goods }]]);

// 多语言同步版
const lang = scene(function* (view) {
  view.fill(v("bg")); const flex = new Rect({ layout: true, gap: 14, alignItems: "center", x: -290, offsetX: -1 }), W = v("words").map((w, i) => new Rect({ layout: true, padding: [6, 14], radius: 8, fill: i === v("key") ? v("hot") : v("bg"), scale: 0, children: [txt({ text: w, fontSize: v("size"), fill: i === v("key") ? v("bg") : "#fff" })] })); flex.add(W); view.add([flex, txt({ text: v("tag"), fontSize: 17, fill: "#ffffffb0", x: 296, y: 38, offsetX: 1 })]);
  yield* waitFor(0.2); for (const w of W) yield* w.scale(1, 0.4, easeOutBack); yield* waitFor(0.3); const k = W[v("key")]; yield* k.scale(1.14, 0.25).to(1, 0.3); yield* k.rotation(-4, 0.2).to(0, 0.25); yield* waitFor(1); yield* flex.x(-290, 0).to(-960, 0.7, core.easeInCubic); yield* waitFor(2);
});
export const d3 = (root) => wall(root, "#111", [["中文", ["把", "周末", "还给", "自己"], 1, "#b23a48", "#ffd9a0", 44], ["English", ["Give", "weekends", "back", "to you"], 1, "#264e70", "#ffd9a0", 34], ["日本語", ["ご自分に", "週末を", "取り", "戻そう"], 1, "#3f6b4f", "#ffd9a0", 36]].map(([tag, words, key, bg, hot, size], i) => [lang, 0, i * 121, 640, 118, { tag, words, key, bg, hot, size }]));

// 个性化贺卡
const card = scene(function* (view) {
  view.fill(v("bg")); const paper = new Rect({ width: 300, height: 190, fill: "#fffaf0", radius: 6, y: 60, children: [txt({ text: v("name") + "：", fontSize: 30, fill: v("hot"), x: -126, y: -62, offsetX: -1 }), txt({ text: v("wish"), fontSize: 24, fill: "#3a332c", x: -126, y: -16, offsetX: -1 })] }), env = new Node({ y: 0, children: [new Rect({ width: 350, height: 210, y: 62, fill: v("dark"), radius: 8 }), new Rect({ width: 350, height: 212, y: 62, clip: false, children: [] })] }), flap = new Line({ points: [[-175, -43], [0, 72], [175, -43]], closed: true, fill: v("mid"), stroke: v("dark"), lineWidth: 3, lineJoin: "round" }), front = new Line({ points: [[-175, -43], [0, 86], [175, -43], [175, 167], [-175, 167]], closed: true, fill: v("env"), radius: 6 }), to = txt({ text: "给 " + v("name"), fontSize: 32, y: 128, fill: v("dark") });
  view.add([env, paper, front, flap, to]); view.y(view.y()); yield* waitFor(0.15); yield* flap.scale.y(-1, 0.28, easeInOutCubic); flap.y(-86); flap.zIndex(-1); yield* paper.y(-66, 0.5, easeOutBack); yield* waitFor(3);
});
export async function d4(root) {
  const L = [["小满", "新的一岁，\n也要慢慢来。", "#f6c6b8", "#c8452d", "#8e2c1c", "#e7745c", "#d95f46"], ["阿哲", "毕业快乐，\n去看更大的海。", "#b7dbe5", "#1f6f8b", "#164b60", "#4fa0b8", "#3a8ba5"], ["外婆", "天冷加衣，\n周末回家吃饭。", "#f3dc9b", "#a86a00", "#7a4c00", "#e0a92e", "#cf961a"]], S = []; for (const [name, wish, bg, hot, dark, env, mid] of L) S.push(await run(root, card, { vars: { name, wish, bg, hot, dark, env, mid } })); S.forEach((s) => Object.assign(s.canvas.style, { position: "absolute", inset: 0 }));
  return async (t) => { const k = Math.min(2, Math.floor(t / 1.667)); S.forEach((s, i) => { s.canvas.style.visibility = i === k ? "" : "hidden"; }); await S[k](t - k * 1.667); };
}

// 横竖方三版
const intro = scene(function* (view) {
  const { x: w, y: h } = useScene().getSize(), tall = h > w * 1.2, wide = w > h * 1.2, m = Math.min(w, h), at = wide ? [w * 0.24, 0] : [0, tall ? h * 0.12 : h * 0.22], tx = wide ? [-w * 0.44, -h * 0.12] : [-w * 0.42, tall ? -h * 0.36 : -h * 0.36], f = m * (wide ? 0.155 : 0.145);
  view.fill("#ff7a45"); const disc = new Circle({ size: 0, position: at, fill: "#ffd8a8" }), pot = new Node({ position: at, scale: 0, children: [new Path({ data: "M-46-30H40V30Q40 54 16 54H-22Q-46 54-46 30ZM40-16H58Q72-16 72 2T56 26H40V14H52Q58 14 58 4T52-4H40ZM-30-36H24V-44H4V-54H-10V-44H-30Z", fill: "#5b2333" })] }), a = txt({ text: "三分钟", fontSize: f, position: tx, offsetX: -1, fill: "#fff", opacity: 0 }), b = txt({ text: "一壶好茶", fontSize: f, position: [tx[0], tx[1] + f * 1.35], offsetX: -1, fill: "#5b2333", opacity: 0 });
  view.add([disc, pot, a, b]); yield* waitFor(0.2); yield* all(disc.size(m * 0.72, 0.7, easeOutBack), pot.scale(m / (wide || tall ? 230 : 270), 0.8, easeOutBack)); yield* sequence(0.2, all(a.opacity(1, 0.3), a.x(tx[0] - 20, 0).to(tx[0], 0.4)), all(b.opacity(1, 0.3), b.x(tx[0] - 20, 0).to(tx[0], 0.4))); yield* pot.rotation(-14, 0.6, easeInOutCubic).to(0, 0.6, easeInOutCubic); yield* all(disc.size(m * 2.6, 0.9, easeInOutCubic), a.fill("#ff7a45", 0.9)); yield* waitFor(2);
});
export const d5 = (root) => wall(root, "#2a1b20", [[intro, 54, 15, 330, 186], [intro, 258, 217, 126, 126], [intro, 400, 15, 186, 328]]).then((f) => { root.insertAdjacentHTML("beforeend", `<div style="position:absolute;left:54px;top:240px;color:#ffd8a8;font-weight:900;font-size:24px;line-height:1.6">一份脚本<br>三种画幅</div>`); return f; });
