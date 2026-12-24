/* SplitType：把文字拆成行、词、字三级元素，动作写在拆出来的元素上。包名 split-type */
import SplitType from "split-type";
import { clamp, html, lerp, seg } from "./_kit.js";
const cut = (el, types = "lines, words, chars") => new SplitType(el, { types }), base = (bg, c, css = "") => `#s{position:absolute;inset:0;background:${bg};color:${c};font-weight:900}#t{position:absolute;margin:0}${css}`;
export const posters = { 1: 1.1, 2: 2.6, 3: 1.1, 4: 1.7, 5: 2.6 };

// 字符翻牌
export function d1(root) {
  html(root, base("#0b525b", "#fff", `#t{left:0;right:0;top:116px;text-align:center;font-size:92px;letter-spacing:8px;perspective:700px}.char{background:#ff6b35;border-radius:10px;padding:4px 6px;transform-origin:50% 50%;backface-visibility:hidden}`), `<div id="s"><p id="t">今日航班</p></div>`); const { chars: C } = cut("#t", "chars"); return (t) => C.forEach((e, i) => { const k = seg(t, 0.3 + i * 0.28, 0.95 + i * 0.28, (x) => 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2), o = seg(t, 3.7 + i * 0.12, 4.2 + i * 0.12, (x) => x * x); e.style.transform = `rotateX(${(1 - k) * -95 + o * 95}deg)`; });
}

// 逐词聚焦
export function d2(root) {
  html(root, base("#f8f4e3", "#2f3e46", `#t{left:60px;top:78px;width:530px;font-size:46px;line-height:1.5}`), `<div id="s"><p id="t">慢慢来， 先看清楚 路在哪里， 再决定 往哪边走。</p></div>`); const { words: w } = cut("#t", "words"); return (t) => w.forEach((e, i) => { const k = seg(t, 0.4 + i * 0.72, 1.05 + i * 0.72, (x) => x); e.style.filter = k < 1 ? `blur(${(1 - k) * 9}px)` : "none"; e.style.opacity = lerp(0.35, 1, k); e.style.color = k > 0 && k < 1 ? "#d1495b" : ""; });
}

// 奇偶行对开
export function d3(root) {
  html(root, base("#5f0f40", "#ffd6a5", `#t{left:58px;top:42px;width:540px;font-size:44px;line-height:1.55}.line:nth-child(even){color:#fb8b24}`), `<div id="s"><p id="t">第一行从左边 走进来， 第二行从右边 赶过来， 它们在中间 停下脚步， 正好拼成了 同一段话。</p></div>`); const { lines: L } = cut("#t", "lines, words"); return (t) => L.forEach((e, i) => { const s = i % 2 ? 1 : -1, k = seg(t, 0.25 + i * 0.12, 1.75 + i * 0.12, (x) => 1 - (1 - x) ** 4), o = seg(t, 4.1, 4.9, (x) => x ** 3); e.style.transform = `translateX(${s * ((1 - k) * 680 - o * 680 * 1)}px)`; });
}

// 首字带队
export function d4(root) {
  html(root, base("#e9f5db", "#31572c", `#t{left:70px;top:44px;width:540px;font-size:58px;line-height:1.5}.word{margin-right:22px}`), `<div id="s"><p id="t">春暖花开 夏日炎炎 秋高气爽 冬雪皑皑</p></div>`); const { words: w } = cut("#t", "words, chars"); return (t) => w.forEach((e, i) => [...e.querySelectorAll(".char")].forEach((c, j) => { if (!j) { const k = seg(t, 0.2 + i * 0.18, 0.7 + i * 0.18, (x) => 1 + 3 * (x - 1) ** 3 + 2 * (x - 1) ** 2); c.style.color = "#d62828"; c.style.transform = `scale(${Math.max(0, k)})`; } else { const k = seg(t, 1.35 + i * 0.4 + j * 0.13, 1.8 + i * 0.4 + j * 0.13, (x) => 1 - (1 - x) ** 3); c.style.opacity = clamp(k * 2); c.style.transform = `translateX(${(1 - k) * -46 * j}px)`; } }));
}

// 拆分边框揭示
export function d5(root) {
  html(root, base("#ffffff", "#1b263b", `#t{left:64px;top:92px;width:530px;font-size:52px;line-height:1.6}.line,.word,.char{outline:3px solid transparent}#k{position:absolute;left:64px;top:28px;font-size:26px}`), `<div id="s"><p id="t">一句话 可以拆成 几个层级 再慢慢 合回来</p><div id="k"></div></div>`); const r = cut("#t"), k = root.querySelector("#k"), step = [["行", "lines", "#e63946"], ["词", "words", "#0077b6"], ["字", "chars", "#2a9d8f"]]; return (t) => { const n = Math.floor((t - 0.5) / 1.15); k.textContent = n >= 0 && n < 3 ? `按${step[n][0]}拆分` : ""; k.style.color = step[clamp(n, 0, 2)][2]; step.forEach(([, key, c], i) => r[key].forEach((e, j) => { const a = 0.5 + i * 1.15, on = t > a + (j / r[key].length) * 0.55 && t < a + 1.15; e.style.outlineColor = on ? c : "transparent"; e.style.background = on ? c + "22" : ""; })); };
}
