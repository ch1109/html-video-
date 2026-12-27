AVSLook.sample("N1079", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function drawTrackedText(text, cx, y, fs, trackPx, color) {
      ctx.font = `700 ${fs}px "Helvetica Neue", Arial, sans-serif`;
      const chars = text.split("");
      const widths = chars.map((c) => ctx.measureText(c).width);
      const total = widths.reduce((a, b) => a + b, 0) + trackPx * (chars.length - 1);
      let curX = cx - total / 2;
      ctx.fillStyle = color;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      chars.forEach((c, i) => {
        ctx.fillText(c, curX, y);
        curX += widths[i] + trackPx;
      });
    }

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const trackAnim = AVSLook.ease.io(AVSLook.seg(p, 0.12, 0.55));
      const badgeAnim = AVSLook.ease.out(AVSLook.seg(p, 0.60, 0.85));

      ctx.fillStyle = "#111827";
      ctx.fillRect(0, 0, w, h);

      const subFs = Math.max(11, Math.round(Math.min(w, h) * 0.024));
      const heroFs = Math.round(Math.min(w, h) * (wide ? 0.115 : 0.088));
      const trackPx = AVSLook.lerp(0, subFs * 0.42, trackAnim);

      // Wide-tracked uppercase eyebrow
      drawTrackedText("ANNUAL DESIGN SYMPOSIUM · 2026", w / 2, h * 0.34, subFs, trackPx, "#38BDF8");

      // Tight heavy main headline below for loose-vs-tight contrast
      ctx.fillStyle = "#F8FAFC";
      ctx.font = `900 ${heroFs}px "PingFang SC", "Helvetica Neue", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("松紧反差标题组", w / 2, h * 0.51);

      // Subtle underline rule
      ctx.fillStyle = "#334155";
      ctx.fillRect(w * 0.25, h * 0.64, w * 0.50, 1.5);

      // Metric readout
      ctx.save();
      ctx.globalAlpha = 0.4 + 0.6 * badgeAnim;
      ctx.fillStyle = "#94A3B8";
      ctx.font = `700 ${Math.max(10, Math.round(subFs * 0.9))}px monospace`;
      ctx.fillText(`EYEBROW TRACKING: +${(trackPx / subFs).toFixed(2)}em  |  HEADLINE: TIGHT 0.00em`, w / 2, h * 0.73);
      ctx.restore();
    }

    draw(0);
    return { seek: draw };
  }
});
