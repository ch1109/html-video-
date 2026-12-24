/* 示意的实时运行：同一份源码按 KX 倍清晰度画，接到样片运行时上，由外部时钟驱动。
 * 模糊、阴影和图片取样不随画布变换缩放，这里统一补上，源码不用改。 */
(() => {
  const P = CanvasRenderingContext2D.prototype, own = (n) => Object.getOwnPropertyDescriptor(P, n), scaled = (ctx) => ctx.canvas.__k > 1;
  if (KX !== 1) {
    const f = own("filter");
    Object.defineProperty(P, "filter", { get: f.get, set(v) { f.set.call(this, scaled(this) ? String(v).replace(/blur\(([\d.]+)px\)/g, (_, n) => `blur(${n * KX}px)`) : v); } });
    for (const n of ["shadowBlur", "shadowOffsetX", "shadowOffsetY"]) { const d = own(n); Object.defineProperty(P, n, { get: d.get, set(v) { d.set.call(this, scaled(this) ? v * KX : v); } }); }
    const draw = P.drawImage;
    P.drawImage = function (s, ...a) {
      const k = s.__k || 1;
      if (k > 1 && a.length === 2) a.push(s.width / k, s.height / k);
      if (k > 1 && a.length === 8) for (let i = 0; i < 4; i++) a[i] *= k;
      return draw.call(this, s, ...a);
    };
  }
  /** 换过的文字若画到了画面外，记为溢出。原文案本来就出画的不算。 */
  const watch = window.AVS_CHANGED || [], fill = P.fillText;
  let probing = false;
  if (watch.length) P.fillText = function (s, x, y, ...r) {
    if (probing && this.canvas.__k && watch.some((w) => w && String(s).includes(w)) && this.globalAlpha > 0.3) {
      const w = this.measureText(s).width, off = { left: 0, start: 0, center: w / 2, right: w, end: w }[this.textAlign] || 0, m = this.getTransform();
      const a = m.transformPoint(new DOMPoint(x - off, y)), b = m.transformPoint(new DOMPoint(x - off + w, y)), W1 = this.canvas.width;
      if ((Math.min(a.x, b.x) < -2 || Math.max(a.x, b.x) > W1 + 2) && !AVSLook.overflow.includes(s)) AVSLook.overflow.push(s);
    }
    return fill.call(this, s, x, y, ...r);
  };
  AVSLook.sample(window.AVS_ID, {
    duration: D,
    create({ root }) {
      const cv = document.createElement("canvas");
      Object.assign(cv, { width: W * KX, height: H * KX, __k: KX });
      cv.style.cssText = "display:block;width:100%;height:100%";
      root.append(cv);
      const main = cv.getContext("2d"), seek = (x) => {
        const t = Math.min(D - 1e-4, Math.max(0, x));
        c = main; c.setTransform(KX, 0, 0, KX, 0, 0); c.globalAlpha = 1; c.filter = "none"; c.globalCompositeOperation = "source-over"; c.clearRect(0, 0, W, H);
        c.save(); try { SK[window.AVS_ID](t); } finally { c.restore(); }
      };
      if (watch.length) { probing = true; for (let i = 0; i < 9; i++) seek((i + 0.5) * D / 9); probing = false; }
      return { seek };
    },
  });
})();
