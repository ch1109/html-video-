AVSLook.sample("N1083", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function drawHighlight(x, y, bw, bh, prog, color) {
      if (prog <= 0.01) return;
      const curW = bw * prog;
      ctx.save();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x - 4, y + bh * 0.36);
      ctx.lineTo(x + curW + 4, y + bh * 0.32);
      ctx.lineTo(x + curW, y + bh * 1.04);
      ctx.lineTo(x - 7, y + bh * 1.06);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const h1 = AVSLook.ease.out(AVSLook.seg(p, 0.14, 0.44));
      const h2 = AVSLook.ease.out(AVSLook.seg(p, 0.48, 0.78));

      ctx.fillStyle = "#FCFBF7";
      ctx.fillRect(0, 0, w, h);

      const padX = Math.round(w * 0.08);
      const fs = Math.max(18, Math.round(Math.min(w, h) * (wide ? 0.058 : 0.044)));

      ctx.fillStyle = "#64748B";
      ctx.font = `700 ${Math.max(11, Math.round(fs * 0.36))}px monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("HIGHLIGHTER STRIP BACKING · 荧光笔底色高亮", padX, Math.round(h * 0.08));

      ctx.font = `700 ${fs}px "PingFang SC", "Microsoft YaHei", sans-serif`;
      const y1 = Math.round(h * 0.32);
      const y2 = Math.round(h * 0.54);

      const l1Pre = "不改字号，仅用";
      const l1Key = "高对比荧光色带";
      const l1Post = "托底";
      const l1KeyX = padX + ctx.measureText(l1Pre).width;
      const l1KeyW = ctx.measureText(l1Key).width;

      const l2Pre = "单屏高亮严控在 ";
      const l2Key = "15% 关键词以内";
      const l2KeyX = padX + ctx.measureText(l2Pre).width;
      const l2KeyW = ctx.measureText(l2Key).width;

      // Paint highlighter strips UNDER text
      drawHighlight(l1KeyX, y1, l1KeyW, fs, h1, "#FEF08A");
      drawHighlight(l2KeyX, y2, l2KeyW, fs, h2, "#BBF7D0");

      // Render crisp dark ink text over strips
      ctx.fillStyle = "#111827";
      ctx.fillText(l1Pre + l1Key + l1Post, padX, y1);
      ctx.fillText(l2Pre + l2Key, padX, y2);

      // Coverage meter
      ctx.fillStyle = "#64748B";
      ctx.font = `700 ${Math.max(10, Math.round(fs * 0.34))}px monospace`;
      ctx.fillText("STRIP HEIGHT: 60% GLYPH  ·  HIGHLIGHT RATIO: 14%  ·  CONTRAST: 15.2:1", padX, Math.round(h * 0.80));
    }

    draw(0);
    return { seek: draw };
  }
});
