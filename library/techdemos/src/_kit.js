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
