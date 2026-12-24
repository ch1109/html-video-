/* NumberFlow：<number-flow> 元素自己判断哪几位变化，逐位滚动。包名 number-flow */
import NumberFlow from "number-flow";
import { along, cues, cursor, html } from "./_kit.js";
void NumberFlow;
/** 数字的动画写在影子根里，逐个接到虚拟时钟 */
const drive = (real, root) => { const seen = new Map(); return async (t) => { await new Promise((r) => real.raf(r)); for (const a of [...root.querySelectorAll("number-flow")].flatMap((f) => f.shadowRoot.getAnimations({ subtree: true }).concat(f.getAnimations()))) { if (!seen.has(a)) { a.pause(); seen.set(a, t); } const n = (t - seen.get(a)) * 1000, end = a.effect.getComputedTiming().endTime; if (n >= end) a.finish(); else a.currentTime = n; } }; };
const flow = (el, v, o = {}) => { const { format, ...p } = o; if (format) el.format = format; Object.assign(el, { locales: "zh-CN", respectMotionPreference: false, transformTiming: { duration: 800, easing: "cubic-bezier(.2,.8,.2,1)" }, ...p }); el.update(v); return el; };
const S = (bg, c, css) => `#s{position:absolute;inset:0;background:${bg};color:${c};font-weight:900}number-flow{font-weight:900;font-variant-numeric:tabular-nums}${css}`;
export const posters = { 1: 1.4, 2: 2.5, 3: 2, 4: 2.1, 5: 2.2 };

// 价格切换
export function d1(root, real) {
  const q = html(root, S("#fff1e6", "#3d2645", `number-flow{font-size:112px;position:absolute;left:0;right:0;top:128px;text-align:center}#g{position:absolute;left:196px;top:44px;width:248px;height:52px;border-radius:26px;background:#f0d5c5;font-size:24px;line-height:52px}#g i{position:absolute;left:4px;top:4px;width:120px;height:44px;border-radius:22px;background:#ff5d8f}#g b{position:absolute;width:124px;text-align:center}#u{position:absolute;left:0;right:0;top:278px;text-align:center;font-size:24px;opacity:.7}`), `<div id="s"><div id="g"><i></i><b>按月</b><b style="left:124px">按年</b></div><number-flow></number-flow><div id="u"></div></div>`), f = flow(q("number-flow"), 38, { format: { style: "currency", currency: "CNY", maximumFractionDigits: 0 } }), hand = cursor(root), tick = drive(real, root); let on = 0, x = 0; const set = (v) => () => { on = v; f.update([38, 1280][v]); }, go = cues([[1, set(1)], [2.6, set(0)], [4, set(1)]]); return async (t) => { await go(t); hand(...along([[0, 520, 240], [0.8, 386, 74, 1], [1.1, 386, 74], [2.4, 262, 74, 1], [2.7, 262, 74], [3.8, 386, 74, 1], [4.1, 386, 74], [5, 500, 200]], t)); x += (on - x) * 0.3; q("#g i").style.transform = `translateX(${x * 120}px)`; q("#u").textContent = on ? "每年" : "每月"; await tick(t); };
}

// 订阅人数
export function d2(root, real) {
  const q = html(root, S("#1d3557", "#fff", `number-flow{font-size:124px;position:absolute;left:0;right:0;top:112px;text-align:center}#h{position:absolute;left:0;right:0;top:52px;text-align:center;font-size:30px;color:#a8dadc}#p{position:absolute;left:0;right:0;top:272px;text-align:center;font-size:30px;color:#ffd166}`), `<div id="s"><div id="h">订阅人数</div><number-flow></number-flow><div id="p"></div></div>`), f = flow(q("number-flow"), 9998), tick = drive(real, root), go = cues([[0.9, 9999], [1.8, 10000], [2.8, 10001], [3.7, 10002]].map(([a, v]) => [a, () => { f.update(v); q("#p").textContent = v >= 10000 ? "破万" : ""; }])); return async (t) => { await go(t); await tick(t); };
}

// 涨跌读数
export function d3(root, real) {
  const q = html(root, S("#f1faee", "#222", `number-flow{font-size:104px;position:absolute;left:50px;top:52px}#a{position:absolute;right:56px;top:86px;font-size:44px}svg{position:absolute;left:40px;top:190px}`), `<div id="s"><number-flow></number-flow><div id="a"></div><svg width="560" height="150"><path fill="none" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/><circle r="9"/></svg></div>`), V = [86.42, 87.15, 88.03, 87.36, 86.2, 85.74, 87.02, 89.31, 88.6], f = flow(q("number-flow"), V[0], { format: { minimumFractionDigits: 2, maximumFractionDigits: 2 }, transformTiming: { duration: 420, easing: "ease-out" } }), tick = drive(real, root); let n = 0; const draw = () => { const up = !n || V[n] >= V[n - 1], c = up ? "#d62828" : "#2a9d5c", P = V.slice(0, n + 1).map((v, i) => [12 + i * 66, 134 - (v - 85.4) * 31]); q("path").setAttribute("d", "M" + P.join("L")); q("path").setAttribute("stroke", c); q("circle").setAttribute("cx", P[n][0]); q("circle").setAttribute("cy", P[n][1]); q("circle").setAttribute("fill", c); q("number-flow").style.color = c; q("#a").style.color = c; q("#a").textContent = n ? `${up ? "涨" : "跌"} ${Math.abs(V[n] - V[n - 1]).toFixed(2)}` : ""; }; draw(); const go = cues(V.slice(1).map((v, i) => [0.4 + i * 0.55, () => { n = i + 1; f.update(v); draw(); }])); return async (t) => { await go(t); await tick(t); };
}

// 倒计时
export function d4(root, real) {
  const q = html(root, S("#240046", "#fff", `#r{position:absolute;left:0;right:0;top:110px;display:flex;justify-content:center;gap:14px;font-size:96px}.c{width:164px;height:140px;border-radius:20px;background:#3c096c;display:grid;place-items:center}.c:last-child{background:#ff6d00}`), `<div id="s"><div id="r">${`<div class="c"><number-flow></number-flow></div>`.repeat(3)}</div></div>`), F = [...root.querySelectorAll("number-flow")], tick = drive(real, root), set = (s) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].forEach((v, i) => (F[i]._v === v ? 0 : ((F[i]._v = v), F[i].update(v)))); F.forEach((f, i) => { flow(f, 0, { trend: -1, format: { minimumIntegerDigits: 2 }, digits: i ? { 1: { max: 5 } } : undefined, transformTiming: { duration: 620, easing: "cubic-bezier(.3,1,.3,1)" } }); }); set(3602); const go = cues([1, 2, 3, 4, 5].map((n) => [0.35 + (n - 1) * 0.95, () => set(3602 - n)])); return async (t) => { await go(t); await tick(t); };
}

// 紧凑单位
export function d5(root, real) {
  const q = html(root, S("#ccff33", "#10451d", `#w{position:absolute;left:0;right:0;top:92px;text-align:center}#w span{display:inline-block;padding:10px 44px;border-radius:34px;background:#10451d;color:#ccff33;font-size:128px;line-height:1.1}#h{position:absolute;left:0;right:0;top:38px;text-align:center;font-size:28px}`), `<div id="s"><div id="h">播放量</div><div id="w"><span><number-flow></number-flow></span></div></div>`), f = flow(q("number-flow"), 999, { locales: "en-US", format: { notation: "compact", maximumFractionDigits: 1 } }), tick = drive(real, root), go = cues([[0.8, 1200], [1.8, 86400], [2.8, 1200000], [3.8, 999]].map(([a, v]) => [a, () => f.update(v)])); return async (t) => { await go(t); await tick(t); };
}
