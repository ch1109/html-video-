/* GSAP：动作全部写成时间线，按秒定位。 */
import { gsap } from "gsap";
import { Flip } from "gsap/Flip";
import { MotionPathPlugin } from "gsap/MotionPathPlugin";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { html } from "./_kit.js";
gsap.registerPlugin(Flip, MotionPathPlugin, DrawSVGPlugin); gsap.ticker.lagSmoothing(0);
const tl = (o) => gsap.timeline({ paused: true, ...o });
export const posters = { 2: 1.3, 3: 1.6, 4: 2.6, 5: 4.3 };

// 重叠时间线片头
export function d1(root) {
  html(root, `#s{position:absolute;inset:0;background:#f04e23;overflow:hidden;color:#fff6e6;font-weight:900}#c{position:absolute;left:-160px;top:-60px;width:480px;height:480px;border-radius:50%;background:#ffb21a}#n{position:absolute;right:-20px;top:0;width:210px;height:360px;background:#1a1b3a}.w{position:absolute;overflow:hidden;white-space:nowrap}.w b{display:block}#l{position:absolute;left:52px;top:206px;width:400px;height:8px;background:#1a1b3a}#i{position:absolute;right:52px;top:44px;width:92px;height:92px;border:16px solid #ffb21a;border-radius:50%}#j{position:absolute;right:86px;top:168px;width:24px;height:130px;background:#f04e23}`, `<div id="s"><div id="c"></div><div id="n"></div><div id="i"></div><div id="j"></div><div class="w" style="left:48px;top:86px;font-size:96px;line-height:116px;color:#1a1b3a"><b id="a">第一拍</b></div><div id="l"></div><div class="w" style="left:52px;top:226px;font-size:28px;line-height:42px;color:#1a1b3a"><b id="b">六个动作，同时落定</b></div></div>`);
  const T = tl({ defaults: { ease: "expo.out" } }).from("#c", { scale: 0, duration: 1.7 }, 0.1).from("#n", { yPercent: 100, duration: 1.4, ease: "expo.inOut" }, 0.4).from("#a", { yPercent: 110, duration: 1.1 }, 0.7).from("#l", { scaleX: 0, transformOrigin: "0 50%", duration: 0.95, ease: "power4.inOut" }, 0.85).from("#i", { scale: 0, rotation: -180, duration: 0.8, ease: "back.out(2)" }, 1).from("#j", { yPercent: 260, duration: 0.7 }, 1.1).from("#b", { yPercent: 120, duration: 0.6 }, 1.2).to("#s > *", { y: -8, duration: 0.12, ease: "power2.out" }, 1.8).to("#s > *", { y: 0, duration: 0.5, ease: "bounce.out" }, 1.92).to("#i", { rotation: 180, borderRightColor: "#f04e23", duration: 1.2, ease: "power2.inOut" }, 2.5).to("#s > *", { x: (i) => (i % 2 ? 760 : -760), duration: 0.9, ease: "expo.in", stagger: 0.04 }, 3.9);
  return (t) => T.time(t);
}

// 弹性错峰网格
export function d2(root) {
  html(root, `#g{position:absolute;inset:0;background:#10243e;display:grid;grid-template-columns:repeat(7,38px);gap:8px;place-content:center}#g i{width:38px;height:38px;border-radius:8px;background:#ffd166}`, `<div id="g">${"<i></i>".repeat(49)}</div>`); const g = { grid: [7, 7], amount: 0.9 };
  const T = tl().from("#g i", { scale: 0, duration: 1.1, ease: "elastic.out(1,.45)", stagger: { ...g, from: "center" } }, 0.1).to("#g i", { backgroundColor: "#ef476f", borderRadius: 19, rotation: 90, duration: 0.6, ease: "back.inOut(2)", stagger: { ...g, from: "center", amount: 0.7 } }, 1.9).to("#g i", { scale: 0, duration: 0.55, ease: "back.in(2.6)", stagger: { ...g, from: "edges" } }, 3.4);
  return (t) => T.time(t);
}

// 布局翻转
export function d3(root) {
  const bg = ["#e76f51", "#2a9d8f", "#e9c46a", "#264653", "#f4a261", "#8ab17d"], q = html(root, `#s{position:absolute;inset:0;background:#efe8dc}#s i{position:absolute;border:7px solid #fff;box-shadow:0 4px 12px rgba(60,40,20,.28)}`, `<div id="s">${bg.map((c, i) => `<i data-flip-id="${i}" style="background:radial-gradient(circle at ${20 + i * 13}% ${70 - i * 9}%,rgba(255,255,255,.55) 0 22%,transparent 23%),linear-gradient(${i * 40}deg,rgba(0,0,0,.2) 40%,transparent 41%),${c}"></i>`).join("")}</div>`), P = [...q("#s").children]; let live = null, at = 0, n = 0;
  const put = (f) => P.forEach((x, i) => { const [l, t, w, h, r] = f(i); gsap.set(x, { clearProps: "transform" }); Object.assign(x.style, { left: l + "px", top: t + "px", width: w + "px", height: h + "px" }); gsap.set(x, { rotation: r }); });
  const loose = (i) => [[30, 220, 400, 70, 270, 440][i], [24, 60, 14, 190, 178, 200][i], 150 + (i % 3) * 34, 104 + (i % 2) * 34, [-11, 7, 13, 9, -8, -14][i]], grid = (i) => [40 + (i % 3) * 191, 24 + (i > 2) * 160, 178, 150, 0], hero = (i) => (i ? [32, 26 + (i - 1) * 64, 92, 50, 0] : [146, 26, 460, 306, 0]);
  const go = (f, t) => { live?.progress(1); const st = Flip.getState(P); put(f); at = t; live = Flip.from(st, { duration: 1.1, ease: "power3.inOut", stagger: 0.07, paused: true }); };
  put(loose); return (t) => { if (n === 0 && t >= 0.6) { n++; go(grid, 0.6); } if (n === 1 && t >= 2.9) { n++; go(hero, 2.9); } live?.time(Math.min(live.duration(), t - at)); };
}

// 路径飞行
export function d4(root) {
  html(root, `svg{background:#bfe3ea}`, `<svg width="640" height="360"><g fill="#fff" opacity=".85"><path d="M70 90a24 24 0 0 1 46-8 18 18 0 0 1 30 14h-80zM430 280a28 28 0 0 1 54-8 20 20 0 0 1 34 16h-96zM470 70a18 18 0 0 1 35-5 13 13 0 0 1 22 10h-62z"/></g><path id="p" d="M-30 300C120 330 160 120 280 130S400 290 300 280 230 90 420 100 560 210 690 60" fill="none" stroke="#1c4e63" stroke-width="4" stroke-linecap="round"/><g id="f"><path d="M30 0-24-20-12 0-24 20z" fill="#fff" stroke="#1c4e63" stroke-width="3" stroke-linejoin="round"/><path d="M30 0-12 0-20 9z" fill="#f2603c"/></g></svg>`);
  const T = tl({ defaults: { duration: 4.6, ease: "sine.inOut" } }).to("#f", { motionPath: { path: "#p", align: "#p", alignOrigin: [0.45, 0.5], autoRotate: true } }, 0.15).fromTo("#p", { drawSVG: "0% 0%" }, { drawSVG: "0% 100%" }, 0.15);
  return (t) => T.time(t);
}

// 慢放收束
export function d5(root) {
  html(root, `svg{background:#17120f}`, `<svg width="640" height="360"><g transform="translate(320 180)"><g class="k"><rect x="-96" y="-96" width="60" height="192" fill="#ff5b2e"/></g><g class="k"><rect x="-26" y="-96" width="60" height="118" fill="#ffc23d"/></g><g class="k"><circle cx="74" cy="-66" r="30" fill="#f8efe0"/></g><g class="k"><path d="M-26 96 44 32 104 96z" fill="#31b5a5"/></g><g class="k"><rect x="44" y="-26" width="60" height="48" fill="#ff8f6b"/></g></g><text id="r" x="616" y="336" text-anchor="end" font-size="24" font-weight="900" fill="#8d7c6c"></text></svg>`);
  const from = [[-520, -90, -500], [90, -380, 420], [520, -140, 0], [-120, 420, -380], [480, 260, 600]], T = tl(); gsap.utils.toArray(".k").forEach((k, i) => T.fromTo(k, { x: from[i][0], y: from[i][1], rotation: from[i][2], scale: 1.7, transformOrigin: "50% 50%" }, { x: 0, y: 0, rotation: 0, scale: 1, duration: 3 - i * 0.12, ease: "none" }, i * 0.12)); const head = tl().to(T, { time: 1.9, duration: 0.8, ease: "power2.in" }).to(T, { time: 2.55, duration: 2.4, ease: "none" }).to(T, { time: 3, duration: 0.22, ease: "power4.in" }).fromTo("svg > g", { scale: 1.12, transformOrigin: "50% 50%" }, { scale: 1, duration: 0.5, ease: "elastic.out(1,.4)" }), r = root.querySelector("#r"); let last = 0;
  return (t) => { head.time(t + 0.05); r.textContent = t < 0.8 ? "2.4 倍速" : t < 3.2 ? "0.3 倍速" : t < 3.45 ? "" : "停"; };
}
