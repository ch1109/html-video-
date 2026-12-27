AVSLook.sample("N1069", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const rev = AVSLook.ease.out(AVSLook.seg(p, 0.05, 0.42));
      const callout = AVSLook.ease.io(AVSLook.seg(p, 0.48, 0.80));

      // Warm rice paper background
      ctx.fillStyle = "#F5F0E6";
      ctx.fillRect(0, 0, w, h);

      // Subtle paper border rule
      const pad = Math.round(Math.min(w, h) * 0.06);
      ctx.strokeStyle = "rgba(44,36,28,0.16)";
      ctx.lineWidth = 1;
      ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

      const fs = Math.max(12, Math.round(Math.min(w, h) * 0.024));
      ctx.fillStyle = "#786A5A";
      ctx.font = `600 ${Math.round(fs * 0.85)}px "PingFang SC", sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("REGULAR SCRIPT · 楷体手写意", pad + 18, pad + 16);

      // Main Kai-style quote
      const kaiFont = '"Kaiti SC", "STKaiti", "KaiTi", "Songti SC", Georgia, serif';
      const quoteSize = Math.round(Math.min(w, h) * (wide ? 0.088 : 0.072));
      ctx.save();
      ctx.globalAlpha = rev;
      ctx.fillStyle = "#1E1915";
      ctx.font = `400 ${quoteSize}px ${kaiFont}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const cy = h * 0.44;
      const slide = (1 - rev) * 16;
      ctx.fillText("清风徐来，水波不兴", w / 2, cy - quoteSize * 0.58 + slide);
      ctx.fillText("提按分明，端正自如", w / 2, cy + quoteSize * 0.62 + slide);

      // Small vermilion seal stamp
      const sx = w / 2 + quoteSize * 4.55;
      const sy = cy + quoteSize * 0.62;
      if (sx < w - pad - 28) {
        ctx.fillStyle = "#B91C1C";
        ctx.fillRect(sx, sy - 16, 26, 26);
        ctx.fillStyle = "#F5F0E6";
        ctx.font = `700 13px ${kaiFont}`;
        ctx.fillText("楷", sx + 13, sy - 2);
      }
      ctx.restore();

      // Anatomy comparison bar at bottom: Kai vs Sans stroke contrast
      const barY = h * 0.74;
      const barH = Math.round(h * 0.14);
      const bw = w - pad * 2 - 36;
      const bx = pad + 18;
      ctx.save();
      ctx.globalAlpha = 0.25 + 0.75 * callout;
      ctx.fillStyle = "#ECE5D7";
      ctx.fillRect(bx, barY, bw, barH);
      ctx.strokeStyle = "#CBBFA8";
      ctx.strokeRect(bx, barY, bw, barH);

      ctx.fillStyle = "#2C241C";
      ctx.font = `700 ${Math.round(fs * 0.9)}px ${kaiFont}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText("笔势特征：起笔顿点 · 横细竖粗 · 撇捺舒展不连笔", bx + 16, barY + barH * 0.36);

      ctx.fillStyle = "#786A5A";
      ctx.font = `600 ${Math.max(10, Math.round(fs * 0.74))}px monospace`;
      ctx.fillText("LINE-HEIGHT: 1.85  |  MIN SIZE: 15PX  |  SPACE: GENEROUS", bx + 16, barY + barH * 0.72);
      ctx.restore();
    }

    draw(0);
    return { seek: draw };
  }
});
