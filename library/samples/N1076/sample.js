AVSLook.sample("N1076", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const fadeIn = AVSLook.ease.out(AVSLook.seg(p, 0.05, 0.40));
      const breath = AVSLook.ease.io(AVSLook.seg(p, 0.45, 0.85));

      // Ultra-clean dark charcoal canvas (zero clutter)
      ctx.fillStyle = "#0E1014";
      ctx.fillRect(0, 0, w, h);

      // Hairline 1px architectural frame
      const pad = Math.round(Math.min(w, h) * 0.08);
      ctx.strokeStyle = "rgba(255,255,255,0.14)";
      ctx.lineWidth = 1;
      ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

      // Oversized Ultra-Light headline
      const heroFs = Math.round(Math.min(w, h) * (wide ? 0.19 : 0.15));
      ctx.save();
      ctx.globalAlpha = fadeIn;
      ctx.fillStyle = "#F8FAFC";
      ctx.font = `100 ${heroFs}px "Helvetica Neue", "PingFang SC", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const trackExtra = Math.round(breath * 10);
      const word = "0.8mm";
      ctx.fillText(word, w / 2, h * 0.44);

      // Subtle hairline divider echoing stroke weight
      const lineW = Math.round(w * (0.28 + 0.14 * breath));
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.fillRect((w - lineW) / 2, h * 0.59, lineW, 1);

      const subFs = Math.max(12, Math.round(Math.min(w, h) * 0.028));
      ctx.font = `200 ${subFs}px "PingFang SC", "Helvetica Neue", sans-serif`;
      ctx.fillStyle = "#CBD5E1";
      ctx.fillText("极细字重  ·  超大字号  ·  纯净留白", w / 2, h * 0.67);
      ctx.restore();

      // Technical spec footnote
      ctx.fillStyle = "#64748B";
      ctx.font = `600 ${Math.max(10, Math.round(Math.min(w, h) * 0.018))}px monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText("WEIGHT: 100 ULTRA-LIGHT  |  WHITESPACE: 74%  |  CONTRAST: 16.4:1", w / 2, h - pad - 14);
    }

    draw(0);
    return { seek: draw };
  }
});
