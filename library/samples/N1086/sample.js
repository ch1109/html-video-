AVSLook.sample("N1086", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function drawWavy(x, y, len, amp, freq, prog, color, lw) {
      if (prog <= 0.01) return;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.lineCap = "round";
      ctx.beginPath();
      const steps = 60;
      const lim = Math.floor(steps * prog);
      for (let i = 0; i <= lim; i++) {
        const u = i / steps;
        const px = x + u * len;
        const py = y + Math.sin(u * Math.PI * 2 * freq) * amp;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const w1 = AVSLook.ease.out(AVSLook.seg(p, 0.12, 0.48));
      const w2 = AVSLook.ease.out(AVSLook.seg(p, 0.48, 0.82));

      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, w, h);

      const padX = Math.round(w * 0.08);
      const fs = Math.max(20, Math.round(Math.min(w, h) * (wide ? 0.064 : 0.048)));

      ctx.fillStyle = "#64748B";
      ctx.font = `700 ${Math.max(11, Math.round(fs * 0.34))}px monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("WAVY & SKETCHY UNDERLINE · 微距波浪下划线", padX, Math.round(h * 0.08));

      ctx.font = `800 ${fs}px "PingFang SC", "Helvetica Neue", sans-serif`;
      ctx.fillStyle = "#0F172A";
      ctx.textBaseline = "alphabetic";

      // Line 1 with coral wavy underline offset cleanly below baseline
      const y1 = Math.round(h * 0.40);
      const p1a = "让复杂规则 ";
      const p1k = "轻盈聚焦";
      const p1b = " 不抢戏";
      ctx.fillText(p1a + p1k + p1b, padX, y1);
      const k1x = padX + ctx.measureText(p1a).width;
      const k1w = ctx.measureText(p1k).width;
      drawWavy(k1x, y1 + Math.round(fs * 0.22), k1w, Math.max(3, fs * 0.07), 3.5, w1, "#F97316", Math.max(3, fs * 0.08));

      // Line 2 with clean double-arc underline on English/CJK descender safe offset
      const y2 = Math.round(h * 0.64);
      const p2a = "保留 ";
      const p2k = "4–6px 缝隙";
      const p2b = " 不切笔画";
      ctx.fillText(p2a + p2k + p2b, padX, y2);
      const k2x = padX + ctx.measureText(p2a).width;
      const k2w = ctx.measureText(p2k).width;
      if (w2 > 0.01) {
        ctx.save();
        ctx.strokeStyle = "#2563EB";
        ctx.lineWidth = Math.max(2.5, fs * 0.065);
        ctx.lineCap = "round";
        [0.18, 0.30].forEach((off, idx) => {
          ctx.beginPath();
          ctx.moveTo(k2x, y2 + fs * off);
          ctx.quadraticCurveTo(k2x + k2w * 0.5 * w2, y2 + fs * (off + (idx === 0 ? -0.05 : 0.04)), k2x + k2w * w2, y2 + fs * off);
          ctx.stroke();
        });
        ctx.restore();
      }

      ctx.fillStyle = "#64748B";
      ctx.font = `700 ${Math.max(10, Math.round(fs * 0.32))}px monospace`;
      ctx.fillText("OFFSET: 5PX BELOW BASELINE  ·  DESCENDER-SAFE  ·  LIGHTWEIGHT FOCUS", padX, Math.round(h * 0.84));
    }

    draw(0);
    return { seek: draw };
  }
});
