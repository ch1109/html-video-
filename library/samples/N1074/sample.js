AVSLook.sample("N1074", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const roundAmt = AVSLook.ease.io(AVSLook.seg(p, 0.22, 0.62));

      // Warm cream friendly backdrop
      ctx.fillStyle = "#FFF8F0";
      ctx.fillRect(0, 0, w, h);

      const padX = Math.round(w * 0.07);
      const fs = Math.max(12, Math.round(Math.min(w, h) * 0.025));

      ctx.fillStyle = "#9A3412";
      ctx.font = `700 ${fs}px "PingFang SC", sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("圆体亲和标题 · 端头与转折全圆弧倒角", padX, Math.round(h * 0.07));

      // Rounded card container echoing rounded stroke terminals
      const cardX = padX, cardY = Math.round(h * 0.18), cardW = w - padX * 2, cardH = Math.round(h * 0.46);
      const rad = Math.round(28 * roundAmt);
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.roundRect(cardX, cardY, cardW, cardH, rad);
      ctx.fill();
      ctx.strokeStyle = "#FDBA74";
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Custom stroke-cap morph demonstration: square cap/miter -> round cap/round join
      const cy = cardY + cardH * 0.48;
      const strokeW = Math.max(14, Math.round(Math.min(w, h) * 0.038));
      ctx.save();
      ctx.strokeStyle = "#EA580C";
      ctx.lineWidth = strokeW;
      ctx.lineCap = roundAmt > 0.5 ? "round" : "butt";
      ctx.lineJoin = roundAmt > 0.5 ? "round" : "miter";

      // Draw a friendly stylized "口" + "L" geometric pair to clearly show corner & terminal rounding
      const u = Math.min(cardW * 0.14, cardH * 0.34);
      const lx = w * 0.30, rx = w * 0.54;
      // Left rounded square glyph
      ctx.beginPath();
      ctx.roundRect(lx - u / 2, cy - u / 2, u, u, Math.round(u * 0.24 * roundAmt));
      ctx.stroke();

      // Center open stroke showing terminal caps clearly
      ctx.beginPath();
      ctx.moveTo(rx - u * 0.45, cy - u * 0.42);
      ctx.lineTo(rx - u * 0.45, cy + u * 0.42);
      ctx.lineTo(rx + u * 0.45, cy + u * 0.42);
      ctx.stroke();

      // Headline text on right
      ctx.fillStyle = "#431407";
      ctx.font = `800 ${Math.round(Math.min(w, h) * (wide ? 0.07 : 0.055))}px "Yuanti SC", "Hiragino Maru Gothic ProN", "PingFang SC", sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      if (wide) ctx.fillText("温和亲近", w * 0.65, cy);
      ctx.restore();

      // Terminal zoom indicator pill
      const pillY = Math.round(h * 0.74);
      const pillH = Math.round(h * 0.12);
      ctx.fillStyle = roundAmt > 0.5 ? "#FFEDD5" : "#E2E8F0";
      ctx.beginPath();
      ctx.roundRect(padX, pillY, w - padX * 2, pillH, Math.round(pillH / 2 * roundAmt));
      ctx.fill();
      ctx.fillStyle = roundAmt > 0.5 ? "#9A3412" : "#334155";
      ctx.font = `800 ${Math.round(fs * 0.92)}px monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(roundAmt > 0.5 ? "CAP: ROUND  ·  JOIN: ROUND  ·  SOFT & FRIENDLY" : "CAP: FLAT  ·  JOIN: MITER  ·  SHARP CORNERS", w / 2, pillY + pillH / 2);
    }

    draw(0);
    return { seek: draw };
  }
});
