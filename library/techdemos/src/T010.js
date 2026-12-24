/* Anime.js v4：时间线、错峰、形变、描线与路径都用库自带的方法，按毫秒定位。 */
import { createTimeline, stagger, svg, utils, splitText, random } from "animejs";
import { html } from "./_kit.js";
const tl = (o) => createTimeline({ autoplay: false, ...o }), seek = (T) => (t) => { T.seek(t * 1000); };
export const posters = { 1: 1, 2: 3.6, 3: 2, 4: 2.2, 5: 1.6 };

// 网格涟漪
export function d1(root) {
  const X = 17, Y = 9; html(root, `#g{position:absolute;inset:0;background:#0a2540;display:grid;grid-template-columns:repeat(${X},36px);grid-auto-rows:38px;place-content:center;place-items:center}#g i{width:13px;height:13px;border-radius:50%;background:#3b82a0}`, `<div id="g">${"<i></i>".repeat(X * Y)}</div>`); const T = tl();
  [[4 + 2 * X, 100, "#ffd23f"], [13 + 6 * X, 1700, "#ff5d73"], [8 + 4 * X, 3300, "#5ef2c2"]].forEach(([from, at, c]) => T.add("#g i", { scale: [{ to: 2.7, duration: 240, ease: "out(3)" }, { to: 1, duration: 700, ease: "inOut(2)" }], backgroundColor: [{ to: c, duration: 240 }, { to: "#3b82a0", duration: 800 }], delay: stagger(85, { grid: [X, Y], from }) }, at)); return seek(T);
}

// 描线变形
export function d2(root) {
  const pts = (f) => Array.from({ length: 60 }, (_, i) => { const a = -Math.PI / 2 + i / 60 * Math.PI * 2, r = f(i); return `${(320 + Math.cos(a) * r).toFixed(1)},${(180 + Math.sin(a) * r).toFixed(1)}`; }).join(" "), star = (i) => { const k = (i % 12) / 6, u = k > 1 ? 2 - k : k; return 150 - u * 82; };
  html(root, `svg{background:#fdf0d5}`, `<svg width="640" height="360"><polygon id="a" points="${pts(() => 120)}" fill="#c1121f" fill-opacity="0" stroke="#003049" stroke-width="9" stroke-linejoin="round"/><polygon id="b" points="${pts(star)}" style="display:none"/></svg>`);
  return seek(tl().add(svg.createDrawable("#a"), { draw: ["0 0", "0 1"], duration: 1500, ease: "inOut(3)" }, 100).add("#a", { points: svg.morphTo("#b", 0), duration: 1100, ease: "inOutElastic(1,.7)" }, 1750).add("#a", { "fill-opacity": 1, duration: 500 }, 2850).add("#a", { rotate: 72, transformOrigin: "320px 180px", duration: 1100, ease: "inOutBack(1.6)" }, 3500));
}

// 圆点沿轨
export function d3(root) {
  html(root, `svg{position:absolute;background:#2b0a3d}.k{position:absolute;left:-13px;top:-13px;width:26px;height:26px;border-radius:50%}`, `<svg width="640" height="360"><path id="p" d="M320 180C420 40 600 60 590 180S420 320 320 180 60 60 50 180 220 320 320 180Z" fill="none" stroke="#6b2c8f" stroke-width="6"/></svg>${Array.from({ length: 12 }, (_, i) => `<div class="k" style="background:hsl(${18 + i * 14} 95% ${66 - i * 1.5}%)"></div>`).join("")}`);
  const { translateX, translateY } = svg.createMotionPath("#p"); const T = tl({ defaults: { duration: 2500, ease: "inOut(2.2)" } }).add(".k", { translateX, translateY, delay: stagger(95), loop: 3, scale: [{ to: 1.5, duration: 1250 }, { to: 0.8, duration: 1250 }] }, 0); return (t) => { T.seek(t * 1000 + 1250); };
}

// 多属性分拍
export function d4(root) {
  html(root, `#s{position:absolute;inset:0;background:#e9f5db}#b{position:absolute;left:54px;top:54px;width:120px;height:120px;background:#386641}.r{position:absolute;left:54px;height:16px;width:532px;border-radius:8px;background:#cfe1b9}.r i{position:absolute;inset:0;border-radius:8px;transform-origin:0 50%;transform:scaleX(0)}.r b{position:absolute;right:0;top:-3px;font-size:15px}`, `<div id="s"><div id="b"></div>${["位移", "旋转", "圆角", "颜色"].map((n, i) => `<div class="r" style="top:${226 + i * 30}px;width:480px;left:106px"><i style="background:${["#386641", "#bc4749", "#f2a541", "#457b9d"][i]}"></i><b style="right:auto;left:-54px;font-size:18px;line-height:20px">${n}</b></div>`).join("")}</div>`);
  const T = tl(), P = [[2000, "inOut(4)", { x: 412 }], [1450, "out(4)", { rotate: 270 }], [900, "linear", { borderRadius: "60px" }], [600, "linear", { backgroundColor: "#bc4749" }]]; P.forEach(([duration, ease, to], i) => { T.add("#b", { ...to, duration, ease }, 200).add(`.r:nth-of-type(${i + 2}) i`, { scaleX: [0, duration / 2000], duration, ease: "linear" }, 200); const back = Object.fromEntries(Object.keys(to).map((k) => [k, { x: 0, rotate: 0, borderRadius: "0px", backgroundColor: "#386641" }[k]])); T.add("#b", { ...back, duration, ease }, 4700 - duration).add(`.r:nth-of-type(${i + 2}) i`, { scaleX: 0, duration, ease: "linear" }, 4700 - duration); }); return seek(T);
}

// 字符波浪
export function d5(root) {
  html(root, `#s{position:absolute;inset:0;background:#ff4d6d;display:grid;place-content:center}#p{font-size:104px;font-weight:900;color:#fff0f3;white-space:nowrap}#p span{color:inherit}`, `<div id="s"><div id="p">海风吹过来</div></div>`); const { chars } = splitText("#p", { chars: true });
  return seek(tl().add(chars, { y: [{ to: -78, duration: 420, ease: "out(3)" }, { to: 0, duration: 620, ease: "outBounce" }], rotate: [{ to: stagger([-24, 24]), duration: 420 }, { to: 0, duration: 620 }], color: [{ from: "#fff0f3", to: "#ffe14d", duration: 300 }, { to: "#fff0f3", duration: 500 }], delay: stagger(170, { from: "center" }), loop: 2 }, 150));
}
