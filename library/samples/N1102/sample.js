AVSLook.sample("N1102", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      // Container narrows smoothly from 86% -> 54% width while wdth axis adapts 108 -> 76
      const squeeze = 0.5 - 0.5 * Math.cos(p * Math.PI * 2);
      const boxW = Math.round(w * AVSLook.lerp(0.86, 0.54, squeeze));
      const wdth = AVSLook.lerp(108, 76, squeeze);
      const bx = Math.round((w - boxW) / 2);
      const by = Math.round(h * 0.24);
      const bh = Math.round(h * 0.44);

      ctx.fillStyle = "#0F172A";
      ctx.fillRect(0, 0, w, h);

      const fs = Math.max(12, Math.round(Math.min(w, h) * 0.024));
      ctx.fillStyle = "#38BDF8";
      ctx.font = `700 ${fs}px monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText("VARIABLE WIDTH AXIS (wdth) · 自适应挤排不折行", w / 2, Math.round(h * 0.07));

      // Responsive container box with animated width handles
      ctx.fillStyle = "#1E293B";
      ctx.fillRect(bx, by, boxW, bh);
      ctx.strokeStyle = "#38BDF8";
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, boxW, bh);

      // Left/right drag handle bars
      ctx.fillStyle = "#38BDF8";
      ctx.fillRect(bx - 4, by + bh * 0.35, 8, bh * 0.30);
      ctx.fillRect(bx + boxW - 4, by + bh * 0.35, 8, bh * 0.30);

      // Fitted single-line headline keeping constant height & stroke clarity
      const heroFs = Math.round(Math.min(w * 0.095, h * 0.16));
      ctx.save();
      ctx.translate(w / 2, by + bh * 0.50);
      ctx.scale(wdth / 100, 1);
      ctx.fillStyle = "#F8FAFC";
      ctx.font = `800 ${heroFs}px "DIN Condensed", "Helvetica Neue", Arial, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("BREAKING HEADLINE", 0, 0);
      ctx.restore();

      // Live readout bar at bottom
      ctx.fillStyle = "#CBD5E1";
      ctx.font = `700 ${Math.max(11, Math.round(fs * 0.9))}px monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(`CONTAINER: ${boxW}PX  |  wdth: ${Math.round(wdth)}%  |  FONT-SIZE: LOCKED (0 WRAP)`, w / 2, by + bh + 28);
    }

    draw(0);
    return { seek: draw };
  }
});
