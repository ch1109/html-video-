/* 画布样片的公用函数。放在 runtime.js 之外单独引入，旧样片不受影响。 */
window.AVSDraw = (() => {
  "use strict";
  const rgb = (h) => (h.length === 4 ? [1, 2, 3].map((i) => parseInt(h[i] + h[i], 16)) : [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
  const mix = (a, b, k) => { const x = rgb(a), y = rgb(b), q = Math.min(1, Math.max(0, k)); return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * q).toString(16).padStart(2, "0")).join(""); };
  const rgba = (h, a) => `rgba(${rgb(h).join(",")},${a})`;
  /** 相对亮度，用来决定压在色块上的字用深色还是浅色 */
  const luma = (h) => { const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const font = (size, weight = 900) => `${weight} ${size}px "Noto Sans SC"`;
  function canvas(root, w, h) {
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
    root.appendChild(cv);
    return cv.getContext("2d");
  }
  /** 单行文字能放下的最大字号；最小字号也放不下时记入溢出，由检查报告 */
  function fit(c, text, width, size, min = 18, weight = 900) {
    c.letterSpacing = "0px";
    c.font = font(100, weight);
    const need = c.measureText(text).width / 100;
    const out = Math.min(size, need ? width / need : size);
    if (out < min) { if (!AVSLook.overflow.includes(text)) AVSLook.overflow.push(text.slice(0, 20)); return min; }
    return out;
  }
  function text(c, s, x, y, size, color, o = {}) {
    c.font = font(size, o.weight || 900);
    c.textAlign = o.align || "left"; c.textBaseline = o.base || "alphabetic"; c.letterSpacing = (o.space || 0) + "px";
    c.fillStyle = color; c.fillText(s, x, y);
    const w = c.measureText(s).width; c.letterSpacing = "0px";
    return w;
  }
  /** 等比铺满，居中裁切，不拉伸 */
  function cover(c, img, x, y, w, h) {
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, k = Math.max(w / iw, h / ih), sw = w / k, sh = h / k;
    c.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
  }
  const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("图片读不出来")); i.src = src; });
  /** 离屏画一张图 */
  const paint = (w, h, fn) => { const cv = document.createElement("canvas"); cv.width = w; cv.height = h; fn(cv.getContext("2d"), w, h); return cv; };
  return { rgb, mix, rgba, luma, font, canvas, fit, text, cover, load, paint };
})();
