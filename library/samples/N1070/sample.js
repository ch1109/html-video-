AVSLook.sample("N1070", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const ringProg = AVSLook.ease.io(AVSLook.seg(p, 0.14, 0.46));
      const arrowProg = AVSLook.ease.io(AVSLook.seg(p, 0.44, 0.68));
      const noteProg = AVSLook.ease.out(AVSLook.seg(p, 0.64, 0.86));

      ctx.fillStyle = "#F8FAFC";
      ctx.fillRect(0, 0, w, h);

      const padX = Math.round(w * 0.08);
      const fs = Math.max(14, Math.round(Math.min(w, h) * (wide ? 0.044 : 0.036)));
      const lineY = Math.round(h * 0.50);

      // Clean printed editorial sentence
      ctx.fillStyle = "#64748B";
      ctx.font = `700 ${Math.max(11, Math.round(fs * 0.48))}px monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("HANDWRITTEN ANNOTATION · 印刷正文 + 手绘旁注", padX, Math.round(h * 0.08));

      ctx.fillStyle = "#0F172A";
      ctx.font = `700 ${fs}px "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.textBaseline = "middle";
      const pre = "核心指标在第三周出现 ";
      const key = "结构性拐点";
      const post = " 并持续抬升";
      const preW = ctx.measureText(pre).width;
      const keyW = ctx.measureText(key).width;
      const totalW = preW + keyW + ctx.measureText(post).width;
      const startX = Math.max(padX, (w - totalW) / 2);

      ctx.fillText(pre, startX, lineY);
      ctx.fillStyle = "#0F172A";
      ctx.fillText(key, startX + preW, lineY);
      ctx.fillStyle = "#334155";
      if (wide) ctx.fillText(post, startX + preW + keyW, lineY);

      // Hand-drawn slightly open organic oval circle around keyword
      const kx = startX + preW + keyW / 2;
      const ky = lineY;
      const rx = keyW * 0.58;
      const ry = fs * 0.78;
      if (ringProg > 0.01) {
        ctx.save();
        ctx.strokeStyle = "#DC2626";
        ctx.lineWidth = 3.2;
        ctx.lineCap = "round";
        ctx.beginPath();
        const steps = 48;
        const maxI = Math.floor(steps * ringProg);
        for (let i = 0; i <= maxI; i++) {
          const a = -0.3 + (i / steps) * (Math.PI * 1.92);
          const wobble = 1 + 0.045 * Math.sin(i * 0.7);
          const px = kx + Math.cos(a) * rx * wobble;
          const py = ky + Math.sin(a) * ry * wobble;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Hand-drawn curved arrow pointing up-right into clean whitespace
      const ax0 = kx + rx * 0.45, ay0 = ky - ry * 0.92;
      const ax1 = kx + rx * 0.95, ay1 = ky - ry * 2.15;
      const ax2 = kx + rx * 0.35, ay2 = ky - ry * 2.55;
      if (arrowProg > 0.01) {
        ctx.save();
        ctx.strokeStyle = "#DC2626";
        ctx.lineWidth = 2.6;
        ctx.lineCap = "round";
        ctx.beginPath();
        const segs = 24;
        const lim = Math.floor(segs * arrowProg);
        for (let i = 0; i <= lim; i++) {
          const u = i / segs;
          const px = (1 - u) * (1 - u) * ax0 + 2 * (1 - u) * u * ax1 + u * u * ax2;
          const py = (1 - u) * (1 - u) * ay0 + 2 * (1 - u) * u * ay1 + u * u * ay2;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
        if (arrowProg > 0.85) {
          ctx.beginPath();
          ctx.moveTo(ax0 + 2, ay0 - 12);
          ctx.lineTo(ax0, ay0);
          ctx.lineTo(ax0 + 13, ay0 - 3);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Tilted handwritten margin callout note (never overlaps printed text)
      if (noteProg > 0.01) {
        ctx.save();
        ctx.globalAlpha = noteProg;
        ctx.translate(ax2 - 12, ay2 - 8);
        ctx.rotate(-0.08);
        ctx.fillStyle = "#DC2626";
        ctx.font = `600 ${Math.round(fs * 0.88)}px "Kaiti SC", "STKaiti", cursive, serif`;
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.fillText("这里最关键！留白旁注不挡原文", 0, 0);
        ctx.restore();
      }
    }

    draw(0);
    return { seek: draw };
  }
});
