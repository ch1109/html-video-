/* GSAP SplitText：拆分、遮罩与自动重拆都由插件完成。 */
import { gsap } from "gsap";
import { SplitText } from "gsap/SplitText";
import { html, seg, lerp } from "./_kit.js";
gsap.registerPlugin(SplitText); gsap.ticker.lagSmoothing(0);
const tl = () => gsap.timeline({ paused: true });
export const posters = { 1: 1.9, 2: 1.2, 4: 1.1, 5: 2.4 };

// 三级拆分
export function d1(root) {
  const q = html(root, `#s{position:absolute;inset:0;background:#e8e2d4;color:#1e2a26;padding:52px 60px}#p{font-size:56px;font-weight:900;line-height:1.5}#k{position:absolute;left:62px;bottom:26px;font-size:22px;font-weight:900;color:#c4492a}`, `<div id="s"><div id="p">take the long<br>way home and<br>walk slowly</div><div id="k"></div></div>`), s = new SplitText("#p", { type: "lines,words,chars" }), T = tl().from(s.lines, { yPercent: 90, opacity: 0, duration: 0.7, stagger: 0.16, ease: "power3.out" }, 0.1).to(s.words, { y: (i) => (i % 2 ? 13 : -13), rotation: (i) => (i % 2 ? 7 : -6), color: (i) => (i % 2 ? "#c4492a" : "#1e2a26"), duration: 0.5, stagger: 0.05, ease: "back.out(2)" }, 1.4).to(s.words, { y: 0, rotation: 0, duration: 0.4, ease: "power2.inOut" }, 2.6).to(s.chars, { y: -20, duration: 0.24, stagger: { each: 0.03, yoyo: true, repeat: 1 }, ease: "sine.inOut" }, 3).to(s.words, { color: "#1e2a26", duration: 0.4 }, 4.1), k = q("#k");
  return (t) => { T.time(t); k.textContent = t < 1.35 ? "按行" : t < 2.95 ? "按词" : "按字"; };
}

// 遮罩行升起
export function d2(root) {
  html(root, `#s{position:absolute;inset:0;background:#0f2e2a;color:#f3e9c9;padding:40px 54px}#p{font-size:60px;font-weight:900;line-height:1.3;width:540px}`, `<div id="s"><div id="p">灯一盏盏亮起来<br>城市开始说<br>另一种语言</div></div>`); const s = new SplitText("#p", { type: "lines,chars", mask: "lines" }); s.masks.forEach((m) => { m.style.borderBottom = "3px solid #e2b04a"; m.style.marginBottom = "8px"; }); const T = tl().from(s.lines, { yPercent: 105, duration: 1, stagger: 0.28, ease: "expo.out" }, 0.25).to(s.lines, { yPercent: -105, duration: 0.8, stagger: 0.14, ease: "expo.in" }, 3.5); return (t) => T.time(t);
}

// 随宽度重拆
export function d3(root) {
  const q = html(root, `#s{position:absolute;inset:0;background:#fbe3d6}#b{position:absolute;left:36px;top:34px;height:292px;border:4px solid #2c2b5a;background:#fff8f2;padding:18px 24px;color:#2c2b5a}#p{font-size:33px;font-weight:900;line-height:1.38}#h{position:absolute;right:-13px;top:128px;width:22px;height:44px;border-radius:8px;background:#ee5a36}`, `<div id="s"><div id="b"><div id="p">窗外的雨停了，我们把椅子搬回院子里，继续聊刚才没说完的事。</div><i id="h"></i></div></div>`), b = q("#b"); b.style.width = "560px"; const TXT = q("#p").textContent; let s = null, a = null, at = 0, n = 0;
  const cut = (t) => { a?.kill(); q("#p").textContent = TXT; s = new SplitText("#p", { type: "lines,words", wordDelimiter: { delimiter: /\u200b/, replaceWith: "" }, prepareText: (x) => x.replace(/(.)(?![，。]|$)/g, "$1\u200b") }); s.lines.forEach((l, i) => { l.style.color = i % 2 ? "#ee5a36" : ""; }); a = gsap.from(s.lines, { x: 36, opacity: 0.3, duration: 0.42, stagger: 0.07, ease: "power3.out", paused: true }); at = t; n = lines(); };
  const lines = () => { const p = q("#p"), c = document.createElement("div"); c.style.cssText = `position:absolute;visibility:hidden;width:${b.clientWidth - 48}px;font:900 33px/1.38 "Noto Sans SC"`; c.textContent = TXT; root.append(c); const k = Math.round(c.offsetHeight / (33 * 1.38)); c.remove(); return k; }; cut(0);
  return (t) => { b.style.width = lerp(560, 316, seg(t, 0.9, 2.5)) + seg(t, 3.2, 4.4) * 170 + "px"; if (lines() !== n) cut(t); a.time(t - at); };
}

// 随机字符落位
export function d4(root) {
  html(root, `#s{position:absolute;inset:0;background:#fdc500;color:#00296b;display:grid;place-content:center}#p{font-size:92px;font-weight:900;line-height:1.2;text-align:center;white-space:nowrap}`, `<div id="s"><div id="p">找到自己<br>的位置</div></div>`); const s = new SplitText("#p", { type: "chars" }), r = gsap.utils.random, T = tl().from(s.chars, { x: () => r(-380, 380), y: () => r(-300, 300), rotation: () => r(-260, 260), scale: () => r(0.3, 2.6), duration: 1.5, ease: "expo.inOut", stagger: { amount: 1.1, from: "random" } }, 0.1).to(s.chars, { color: "#e63946", duration: 0.15, stagger: { each: 0.07, yoyo: true, repeat: 1 } }, 3.2); return (t) => T.time(t);
}

// 关键词脱队
export function d5(root) {
  html(root, `#s{position:absolute;inset:0;background:#241b2f;color:#efe6f7;display:grid;place-content:center}#p{font-size:46px;font-weight:900;white-space:nowrap}#p em{font-style:normal;color:#ff5d8f}`, `<div id="s"><div id="p">其实你只需要<em>休息</em>一下</div></div>`); const s = new SplitText("#p", { type: "chars" }), key = new Set(root.querySelector("em").querySelectorAll("*")), K = s.chars.filter((c) => key.has(c)), O = s.chars.filter((c) => !key.has(c)), box = s.chars.map((c) => c.getBoundingClientRect()), left = box[s.chars.indexOf(K[0])].left, T = tl().from(s.chars, { opacity: 0, y: 24, duration: 0.4, stagger: 0.05 }, 0.1).to(O, { opacity: 0.22, y: (i) => (i < 6 ? -118 : 118), duration: 0.7, ease: "power3.inOut" }, 1.4).to(K, { x: (i) => 320 - left - 150 + i * (150 - 46) + (i ? 0 : 0) + 0, scale: 3.3, transformOrigin: "50% 50%", duration: 0.8, stagger: 0.14, ease: "back.out(1.5)" }, 1.5).to(K, { x: 0, scale: 1, duration: 0.7, stagger: 0.06, ease: "power3.inOut" }, 3.4).to(O, { opacity: 1, y: 0, duration: 0.7, ease: "power3.inOut" }, 3.5); return (t) => T.time(t);
}
