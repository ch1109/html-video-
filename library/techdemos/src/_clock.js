/* 虚拟时钟：在任何库加载之前运行。准备阶段走真实时间，arm() 之后只随画面帧前进，保证每次渲染一致。 */
(() => {
  const real = { raf: requestAnimationFrame.bind(window), caf: cancelAnimationFrame.bind(window), set: setTimeout.bind(window), clear: clearTimeout.bind(window), every: setInterval.bind(window), stop: clearInterval.bind(window), now: performance.now.bind(performance), date: Date.now };
  const EPOCH = Date.UTC(2026, 0, 1); let armed = false, now = 0, id = 1e6, seed = 20261224;
  const frames = new Map(), timers = new Map();
  Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  performance.now = () => (armed ? now : 0);
  Date.now = () => EPOCH + (armed ? now : 0);
  window.requestAnimationFrame = (fn) => { if (!armed) return real.raf(() => fn(0)); frames.set(++id, fn); return id; };
  window.cancelAnimationFrame = (n) => { frames.delete(n) || real.caf(n); };
  window.setTimeout = (fn, ms = 0, ...a) => { if (!armed) return real.set(fn, ms, ...a); timers.set(++id, { at: now + Math.max(0, +ms || 0), fn: () => fn(...a) }); return id; };
  window.clearTimeout = (n) => { timers.delete(n) || real.clear(n); };
  window.setInterval = (fn, ms = 0, ...a) => { if (!armed) return real.every(fn, ms, ...a); const gap = Math.max(1, +ms || 1); timers.set(++id, { at: now + gap, gap, fn: () => fn(...a) }); return id; };
  window.clearInterval = (n) => { timers.delete(n) || real.stop(n); };
  window.__clock = { real,
    arm() { armed = true; now = 0; },
    /** 走到 ms：先按时间先后触发定时器，再触发一次动画帧 */
    to(ms) {
      for (let k = 0; k < 1e4; k++) { let next = null; for (const [n, x] of timers) if (x.at <= ms && (!next || x.at < next[1].at)) next = [n, x]; if (!next) break; now = Math.max(now, next[1].at); if (next[1].gap) next[1].at += next[1].gap; else timers.delete(next[0]); next[1].fn(); }
      now = ms; const run = [...frames.values()]; frames.clear(); run.forEach((fn) => fn(now));
    } };
})();
