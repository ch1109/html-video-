/* GSAP ScrollTrigger：脚本只写入滚动位置，固定、吸附、擦动与触发都由插件完成。 */
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { H, scroller, seg, lerp } from "./_kit.js";
gsap.registerPlugin(ScrollTrigger); gsap.ticker.lagSmoothing(0);
const start = (s) => { ScrollTrigger.defaults({ scroller: s.el }); ScrollTrigger.refresh(); }, go = (s, y) => { s.to(y); ScrollTrigger.update(); };
export const posters = { 1: 2.9, 2: 1.4, 3: 2.4, 4: 2.5, 5: 2.2 };

// 固定产品拆解
export function d1(root) {
  const part = (c, body = "") => `<div class="p" style="background:${c}">${body}</div>`, s = scroller(root, `#sc{background:#e9e4da}.b{height:360px;position:relative;overflow:hidden}.i{position:absolute;left:44px;top:128px;font-weight:900;font-size:52px;line-height:1.15;color:#23262b}.w{position:absolute;left:400px;top:196px;transform-style:preserve-3d;transform:rotateX(58deg) rotateZ(-38deg)}.p{position:absolute;left:-88px;top:-120px;width:176px;height:240px;border-radius:26px;box-shadow:-5px 5px 0 rgba(0,0,0,.25)}.p i{position:absolute;border-radius:8px}.n{position:absolute;left:44px;font-size:24px;font-weight:900;color:#d2492a;opacity:0}`, `<div class="b" id="pin"><div class="i" id="h">一台<br>播放器</div><div class="n" style="top:70px">外壳</div><div class="n" style="top:160px">电路与芯片</div><div class="n" style="top:250px">电池</div><div class="w">${part("#3a3f47")}${part("#f0b429", `<i style="left:20px;top:22px;width:136px;height:190px;background:#d99a12"></i>`)}${part("#1f7a5c", `<i style="left:56px;top:60px;width:64px;height:64px;background:#16251f"></i><i style="left:24px;top:150px;width:40px;height:60px;background:#8fd6b8"></i><i style="left:84px;top:160px;width:66px;height:18px;background:#8fd6b8"></i>`)}${part("#f8f5ee", `<i style="left:18px;top:20px;width:140px;height:92px;background:#23262b"></i><i style="left:42px;top:126px;width:92px;height:92px;border-radius:50%;background:#d9d2c4"></i>`)}</div></div><div class="b" style="background:#23262b"></div>`), P = s.el.querySelectorAll(".p"); P.forEach((x, i) => gsap.set(x, { z: i * 12 }));
  gsap.timeline({ scrollTrigger: { trigger: "#pin", scroller: s.el, start: "top top", end: "+=900", pin: true, scrub: true } }).to("#h", { opacity: 0, x: -30, duration: 0.25 }, 0).to(P[3], { z: 215, duration: 1 }, 0).to(P[2], { z: 118, duration: 0.8 }, 0.25).to(P[0], { z: -46, duration: 0.8 }, 0.35).to(".n", { opacity: 1, stagger: 0.28, duration: 0.2 }, 0.3).to(".w", { rotateZ: -58, duration: 1.2, ease: "none" }, 0); start(s); s.mark();
  return (t) => go(s, 900 * (seg(t, 0.4, 3) - 0.0 * t) - seg(t, 3.7, 4.8) * 900);
}

// 章节吸附
export function d2(root) {
  const C = [["壹", "启程", "#274c77", "#ffd166"], ["贰", "迷路", "#a63d40", "#f6e7cb"], ["叁", "归来", "#3a5a40", "#ffd6a5"]], s = scroller(root, `.c{height:360px;position:relative;color:#fff;overflow:hidden;font-weight:900}.c b{position:absolute;left:50px;top:36px;font-size:210px;line-height:1.2}.c span{position:absolute;left:320px;top:190px;font-size:70px}#d{position:absolute;right:36px;top:138px;z-index:9;display:grid;gap:14px}#d i{width:14px;height:14px;border:3px solid #fff;border-radius:50%}#d i.on{background:#fff;height:38px;border-radius:8px}`, C.map(([a, b, c, d]) => `<section class="c" style="background:${c}"><b style="color:${d}">${a}</b><span>${b}</span></section>`).join("")); root.insertAdjacentHTML("beforeend", `<div id="d"><i class="on"></i><i></i><i></i></div>`); const D = root.querySelectorAll("#d i"), on = (n) => D.forEach((x, i) => x.classList.toggle("on", i === n));
  s.el.querySelectorAll(".c").forEach((x, i) => ScrollTrigger.create({ trigger: x, scroller: s.el, start: "top center", end: "bottom center", onToggle: (e) => e.isActive && on(i) })); start(s); const snap = gsap.utils.snap(360), ease = gsap.parseEase("back.out(1.4)"), hand = (t) => (t < 1.1 ? seg(t, 0.3, 1.1) * 235 : t < 2.6 ? lerp(235, snap(235), ease(Math.min(1, (t - 1.15) / 0.6 > 0 ? (t - 1.15) / 0.6 : 0))) : t < 3.5 ? 360 + seg(t, 2.6, 3.5) * 255 : lerp(615, snap(615), ease(Math.max(0, Math.min(1, (t - 3.55) / 0.6)))));
  return (t) => go(s, hand(t));
}

// 横向固定段
export function d3(root) {
  const P = [["春", "#cfe8b4", "#3f7d3a", "50% 100%"], ["夏", "#ffd45e", "#e4572e", "72% 24%"], ["秋", "#eba36b", "#8c3b1b", "20% 90%"], ["冬", "#dbe9f1", "#4d7794", "80% 100%"]], s = scroller(root, `#sc{background:#201c1a;color:#f5ead8;font-weight:900}.h{height:360px;display:grid;place-content:center;font-size:54px}#p{height:360px;overflow:hidden}#r{display:flex;width:2560px}#r div{width:640px;height:360px;position:relative;font-size:250px;line-height:340px;padding-left:60px}`, `<div class="h">往下滚</div><div id="p"><div id="r">${P.map(([n, a, b, at]) => `<div style="background:radial-gradient(circle at ${at},${b} 0 118px,transparent 119px),${a};color:${b}">${n}</div>`).join("")}</div></div><div class="h">一年过去了</div>`);
  gsap.to("#r", { x: -1920, ease: "none", scrollTrigger: { trigger: "#p", scroller: s.el, start: "top top", end: "+=1500", pin: true, scrub: true } }); start(s); return (t) => go(s, seg(t, 0.2, 4.8, (x) => x + Math.sin(x * Math.PI * 2) * -0.03) * 2220);
}

// 进度擦动
export function d4(root) {
  const R = Array.from({ length: 11 }, (_, j) => `<g class="f">${`<rect x="222" y="${292 - j * 23}" width="196" height="22" fill="${j % 2 ? "#d8734a" : "#e88a5d"}"/>`}${[0, 1, 2, 3, 4].map((i) => `<rect x="${234 + i * 37}" y="${296 - j * 23}" width="22" height="13" fill="${(i * 3 + j) % 4 ? "#ffe7a8" : "#5b2a3c"}"/>`).join("")}</g>`).join(""), s = scroller(root, `#pin{height:360px;background:#8fc3c9}svg{display:block}`, `<div id="pin"><svg width="640" height="360"><circle id="sun" cx="140" cy="250" r="38" fill="#fff1c7"/><rect y="314" width="640" height="46" fill="#33545a"/>${R}<g id="top"><path d="M212 62H428L400 38H240Z" fill="#5b2a3c"/></g><g id="k" stroke="#2a3d42" stroke-width="7" fill="none"><path d="M500 316V26M400 44H590M500 26 420 44M500 26 570 44"/><path id="rope" d="M424 44V110" stroke-width="3"/></g><text id="pc" x="36" y="60" font-size="40" font-weight="900" fill="#1f3a40"></text></svg></div>`), pc = root.querySelector("#pc");
  gsap.timeline({ scrollTrigger: { trigger: "#pin", scroller: s.el, start: "top top", end: "+=1000", pin: true, scrub: true, onUpdate: (e) => { pc.textContent = Math.round(e.progress * 100) + "%"; } } }).from(".f", { y: -46, opacity: 0, duration: 0.12, stagger: 0.08, ease: "power2.in" }, 0).from("#top", { y: -80, opacity: 0, duration: 0.12 }, 0.95).to("#rope", { attr: { d: "M424 44V56" }, duration: 1, ease: "none" }, 0).to("#sun", { attr: { cy: 70, cx: 110 }, duration: 1.07, ease: "none" }, 0); start(s); pc.textContent = "0%";
  return (t) => go(s, 1000 * (seg(t, 0.2, 2) * 0.85 - seg(t, 2.3, 3.3) * 0.5 + seg(t, 3.5, 4.8) * 0.65));
}

// 标记线触发
export function d5(root) {
  const s = scroller(root, `#sc{background:#f3f0fa}.g{height:300px}.k{width:330px;height:150px;margin:0 0 130px 60px;border-radius:18px;color:#fff;font-weight:900;font-size:40px;padding:44px 34px}.k small{display:block;font-size:18px;margin-top:4px}`, `<div class="g"></div>${[["第一张", "#6d4aff"], ["第二张", "#ff5c7a"], ["第三张", "#12a594"]].map(([n, c]) => `<div class="k" style="background:${c}">${n}<small>等待触发</small></div>`).join("")}<div style="height:200px"></div>`);
  s.el.querySelectorAll(".k").forEach((k) => { const sm = k.querySelector("small"), a = gsap.from(k, { x: 200, rotation: 9, opacity: 0.25, duration: 0.5, ease: "back.out(1.6)", paused: true }); ScrollTrigger.create({ trigger: k, scroller: s.el, start: "top 72%", end: "bottom 22%", markers: { startColor: "#0a8f5b", endColor: "#d11f3f", fontSize: "15px", indent: 24 }, onToggle: (e) => { e.isActive ? a.play() : a.reverse(); sm.textContent = e.isActive ? "已进入" : "已离开"; } }); }); start(s);
  return (t) => go(s, seg(t, 0.2, 3.6, (x) => x) * 560 - seg(t, 3.8, 4.8) * 260);
}
