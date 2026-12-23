/* 样片运行时。画面只由 seek(t) 决定，预览与导出运行同一份代码。
 * 样片：AVSLook.sample(id, {duration, create(ctx) -> {seek(t), destroy?, facts?}})
 * 动效：AVSLook.effect(id, {duration, create(opts) -> {seek(t)}})，t 为动效自身的秒数，可单独取用。
 */
(() => {
  "use strict";
  const samples = {}, effects = {};
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, k) => a + (b - a) * k;
  const ease = {
    lin: (x) => x, in: (x) => x ** 3, out: (x) => 1 - (1 - x) ** 3, out5: (x) => 1 - (1 - x) ** 5,
    io: (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2),
    sine: (x) => 0.5 - Math.cos(Math.PI * x) / 2,
    back: (x) => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2,
  };
  /** t 在 [a, b] 内的进度，套缓动。 */
  const seg = (t, a, b, fn = ease.io) => fn(clamp((t - a) / (b - a)));
  const rng = (seed) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  function el(parent, css = {}, text = null, tag = "div") {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(css)) n.style[k] = typeof v === "number" && !["opacity", "zIndex", "fontWeight", "lineHeight", "flex", "order"].includes(k) ? v + "px" : v;
    if (text !== null) n.textContent = text;
    if (parent) parent.appendChild(n);
    return n;
  }
  const set = (n, css) => { for (const k in css) n.style[k] = css[k]; };
  /** 逐字包成 span，便于取每个字的真实位置。按字素切分，不拆开表情。 */
  const glyphs = (s) => (window.Intl && Intl.Segmenter ? [...new Intl.Segmenter("zh", { granularity: "grapheme" }).segment(s)].map((x) => x.segment) : [...s]);
  function spans(node, text) {
    return glyphs(text).map((c) => {
      const s = document.createElement("span");
      s.textContent = c;
      node.appendChild(s);
      return s;
    });
  }
  /** 把字号缩到放得下为止；放不下最小字号时记为溢出，由检查报告。 */
  const overflow = [];
  function fit(node, w, h, max, min = 24) {
    let size = max;
    node.style.fontSize = size + "px";
    while (size > min && (node.scrollWidth > w + 1 || node.offsetHeight > h + 1)) {
      size = Math.max(min, Math.floor(size * 0.95));
      node.style.fontSize = size + "px";
    }
    if (node.scrollWidth > w + 1 || node.offsetHeight > h + 1) overflow.push(node.textContent.slice(0, 20));
    return size;
  }
  /** 相对舞台的矩形。舞台自身不带变换，创建时量一次即可。 */
  const rect = (n) => { const r = n.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };

  window.AVSLook = {
    sample: (id, d) => { samples[id] = d; }, effect: (id, d) => { effects[id] = d; }, effects, samples,
    clamp, lerp, ease, seg, rng, el, set, spans, glyphs, fit, rect, overflow,
  };

  async function boot() {
    const cfg = JSON.parse(document.getElementById("look-config").textContent);
    const root = document.getElementById("stage");
    const say = (m) => { if (window.parent !== window) window.parent.postMessage(m, "*"); };
    window.addEventListener("error", (e) => say({ avs: "error", message: String(e.message).slice(0, 300) }));
    try {
      await Promise.all([400, 900].map((w) => document.fonts.load(`${w} 40px "Noto Sans SC"`, "字Aa1")));
      const d = samples[cfg.id];
      if (!d) throw new Error("没有找到样片 " + cfg.id);
      const s = await d.create({ root, w: cfg.width, h: cfg.height, fps: cfg.fps, params: cfg.params, asset: (p) => cfg.assetBase + p,
        wide: cfg.width > cfg.height * 1.15, tall: cfg.height > cfg.width * 1.15 });
      const native = s.duration || d.duration, total = cfg.duration || native;
      const seek = (t) => s.seek(clamp(t, 0, total) * native / total);
      window.seekTo = seek;
      seek(0);
      window.__facts = () => ({ ...(s.facts ? s.facts() : {}), overflow });
      window.addEventListener("message", (e) => {
        const m = e.data;
        if (!m || e.source !== window.parent) return;
        if (m.avs === "seek" && Number.isFinite(m.t)) { seek(m.t); if (m.ack) requestAnimationFrame(() => say({ avs: "painted", t: m.t })); }
        if (m.avs === "destroy") { s.destroy?.(); root.replaceChildren(); window.seekTo = () => {}; }
      });
      window.__ready = true;
      say({ avs: "ready", duration: total, facts: window.__facts() });
    } catch (e) {
      say({ avs: "error", message: String(e.message || e).slice(0, 300) });
      throw e;
    }
  }
  if (!document.getElementById("look-config")) return; // 嵌进作品时由作品自己驱动
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
