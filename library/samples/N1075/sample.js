AVSLook.sample("N1075", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function drawMixedLine(x, y, fs, gapPx, latinScale, baselineShift, showGaps) {
      const segs = [
        { t: "新版引擎支持", latin: false },
        { t: "4K", latin: true },
        { t: "与", latin: false },
        { t: "60fps", latin: true },
        { t: "无损渲染，兼容", latin: false },
        { t: "HDR10", latin: true },
        { t: "标准。", latin: false }
      ];
      let cx = x;
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      segs.forEach((s, i) => {
        if (i > 0 && s.latin !== segs[i - 1].latin) {
          if (showGaps && gapPx > 0.5) {
            ctx.fillStyle = "rgba(37,99,235,0.28)";
            ctx.fillRect(cx, y - fs * 0.85, gapPx, fs * 1.05);
          }
          cx += gapPx;
        }
        if (s.latin) {
          ctx.font = `700 ${Math.round(fs * latinScale)}px "Helvetica Neue", Arial, sans-serif`;
          ctx.fillStyle = "#1D4ED8";
          ctx.fillText(s.t, cx, y + baselineShift);
        } else {
          ctx.font = `600 ${fs}px "PingFang SC", "Microsoft YaHei", sans-serif`;
          ctx.fillStyle = "#0F172A";
          ctx.fillText(s.t, cx, y);
        }
        cx += ctx.measureText(s.t).width;
      });
    }

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const fixAmt = AVSLook.ease.io(AVSLook.seg(p, 0.20, 0.58));
      const showGuides = AVSLook.ease.io(AVSLook.seg(p, 0.58, 0.88));

      ctx.fillStyle = "#F8FAFC";
      ctx.fillRect(0, 0, w, h);

      const padX = Math.round(w * 0.065);
      const fs = Math.max(15, Math.round(Math.min(w, h) * (wide ? 0.044 : 0.032)));

      ctx.fillStyle = "#475569";
      ctx.font = `700 ${Math.max(11, Math.round(fs * 0.48))}px monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("CJK-LATIN MIXED TYPESETTING · 中英混排基线与窄间距", padX, Math.round(h * 0.07));

      // Top card: Before (cramped, unscaled)
      const y1 = Math.round(h * 0.30);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(padX, y1 - fs * 1.4, w - padX * 2, fs * 2.5);
      ctx.strokeStyle = "#E2E8F0";
      ctx.strokeRect(padX, y1 - fs * 1.4, w - padX * 2, fs * 2.5);
      ctx.fillStyle = "#DC2626";
      ctx.font = `700 ${Math.max(10, Math.round(fs * 0.42))}px monospace`;
      ctx.fillText("BEFORE · 零间距死贴 / 视觉字高偏小", padX + 14, y1 - fs * 1.2);
      drawMixedLine(padX + 14, y1 + fs * 0.38, fs, 0, 0.92, 2, false);

      // Bottom card: Animated calibrated version
      const y2 = Math.round(h * 0.62);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(padX, y2 - fs * 1.4, w - padX * 2, fs * 2.7);
      ctx.strokeStyle = fixAmt > 0.5 ? "#2563EB" : "#E2E8F0";
      ctx.lineWidth = fixAmt > 0.5 ? 2 : 1;
      ctx.strokeRect(padX, y2 - fs * 1.4, w - padX * 2, fs * 2.7);

      const gapPx = AVSLook.lerp(0, fs * 0.24, fixAmt);
      const lScale = AVSLook.lerp(0.92, 1.06, fixAmt);
      const bShift = AVSLook.lerp(2, -1, fixAmt);

      ctx.fillStyle = "#15803D";
      ctx.font = `700 ${Math.max(10, Math.round(fs * 0.42))}px monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(`AFTER · 窄间距 +${(gapPx / fs).toFixed(2)}em · 西文视觉字高 ${Math.round(lScale * 100)}%`, padX + 14, y2 - fs * 1.2);

      // Baseline alignment laser
      if (showGuides > 0.01) {
        ctx.save();
        ctx.strokeStyle = `rgba(22,163,74,${0.55 * showGuides})`;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(padX + 14, y2 + fs * 0.38);
        ctx.lineTo(w - padX - 14, y2 + fs * 0.38);
        ctx.stroke();
        ctx.restore();
      }
      drawMixedLine(padX + 14, y2 + fs * 0.38, fs, gapPx, lScale, bShift, showGuides > 0.1);
    }

    draw(0);
    return { seek: draw };
  }
});
