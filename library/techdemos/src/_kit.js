/* 技术示例的共用小工具。只放时间、随机与排版，不放任何画面实现，画面必须由各自的库完成。 */
export const W = 640, H = 360, D = 5, FPS = 24, TAU = Math.PI * 2;
export const FONT = '"Noto Sans SC"';
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const ease = {
  lin: (x) => x, in: (x) => x ** 3, out: (x) => 1 - (1 - x) ** 3, out5: (x) => 1 - (1 - x) ** 5,
  io: (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2), sine: (x) => 0.5 - Math.cos(Math.PI * x) / 2,
  back: (x) => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2,
};
export const seg = (t, a, b, fn = ease.io) => fn(clamp((t - a) / (b - a)));
export const rng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
};
/** 往舞台放一段样式与 HTML */
export const html = (root, css, body = "") => { root.innerHTML = `<style>${css}</style>${body}`; return (q) => root.querySelector(q); };
export const canvas = (root, w = W, h = H) => { const c = Object.assign(document.createElement("canvas"), { width: w, height: h }); root.append(c); return c; };
/** 固定步长推进的物理：step 每 1/60 秒调用一次，与画面帧率无关 */
export const stepper = (fn, dt = 1 / 60) => { let n = 0; return (t) => { while ((n + 1) * dt <= t + 1e-6) fn(n++ * dt, dt); }; };
/** 可滚动的舞台，右侧画出真实滚动位置。to(y) 写入滚动位置，max 为可滚动距离 */
export const scroller = (root, css, body) => {
  const q = html(root, `#sc{position:absolute;inset:0;overflow:auto;scrollbar-width:none}#sc::-webkit-scrollbar{display:none}#bar{position:absolute;right:7px;top:8px;width:6px;height:344px;border-radius:3px;background:rgba(128,128,128,.28);z-index:99}#bar i{position:absolute;left:0;width:6px;border-radius:3px;background:rgba(110,110,110,.9)}${css}`, `<div id="sc">${body}</div><div id="bar"><i></i></div>`), el = q("#sc"), i = q("#bar i");
  const mark = () => { const h = Math.max(30, (344 * el.clientHeight) / el.scrollHeight); i.style.height = h + "px"; i.style.top = (el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight)) * (344 - h) + "px"; };
  mark(); return { q, el, mark, get max() { return el.scrollHeight - el.clientHeight; }, to(y) { el.scrollTop = y; mark(); } };
};
/** 演示用的指针，按下时缩小并出现圆环 */
export const cursor = (root, x = 320, y = 180) => { const d = document.createElement("div"); d.style.cssText = "position:absolute;left:0;top:0;width:0;height:0;z-index:999;pointer-events:none"; d.innerHTML = `<i style="position:absolute;left:-19px;top:-19px;width:38px;height:38px;border-radius:50%;border:3px solid rgba(20,20,20,.55);opacity:0"></i><svg width="30" height="34" viewBox="0 0 30 34" style="position:absolute;left:-4px;top:-3px"><path d="M4 3v24l6-5 4 9 5-2-4-9h8z" fill="#111" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/></svg>`; root.append(d); const at = (a, b, down = 0) => { d.style.transform = `translate(${a}px,${b}px)`; d.firstChild.style.opacity = down; d.lastChild.style.transform = `scale(${1 - 0.14 * down})`; }; at(x, y); return at; };
/** 按时刻表走位：[[秒, x, y, 是否按下], …] */
export const along = (list, t) => { let i = 0; while (i < list.length - 1 && t >= list[i + 1][0]) i++; const a = list[i], b = list[Math.min(i + 1, list.length - 1)], k = b === a ? 0 : seg(t, a[0], b[0]); return [lerp(a[1], b[1], k), lerp(a[2], b[2], k), a[3] || 0]; };
/** 到点执行一次的动作：[[秒, 函数], …] */
export const cues = (list) => { let i = 0; return async (t) => { while (i < list.length && t >= list[i][0]) await list[i++][1](); }; };
/** 把浏览器原生动画（CSS、WAAPI）接到虚拟时钟：第一次见到就暂停，之后按虚拟时间写 currentTime，到点再结束 */
export const native = (real) => { const seen = new Map(); return async (t) => { await new Promise((r) => real.raf(r)); for (const a of document.getAnimations()) { if (a.timeline && !(a.timeline instanceof DocumentTimeline)) continue; if (!seen.has(a)) { a.pause(); seen.set(a, t); } const now = (t - seen.get(a)) * 1000 * (a.playbackRate || 1), end = a.effect.getComputedTiming().endTime; if (now >= end && end !== Infinity) a.finish(); else a.currentTime = now; } }; };
/** 在元素上派发真实的指针事件，供拖拽、悬停类库使用 */
export const pointer = (type, x, y, target = document.elementFromPoint(x, y) || document.body) => { const o = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, screenX: x, screenY: y, pageX: x, pageY: y, pointerId: 1, pointerType: "mouse", isPrimary: true, button: type.endsWith("move") ? -1 : 0, buttons: /up$|leave$|out$/.test(type) ? 0 : 1, view: window }; target.dispatchEvent(type.startsWith("pointer") ? new PointerEvent(type, o) : new MouseEvent(type, { ...o, button: 0 })); return target; };
