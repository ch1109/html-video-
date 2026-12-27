AVSLook.sample("N1077", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const comp = AVSLook.ease.io(AVSLook.seg(p, 0.20, 0.56));

      ctx.fillStyle = "#111318";
      ctx.fillRect(0, 0, w, h);

      const padX = Math.round(w * 0.06);
      const fs = Math.max(12, Math.round(Math.min(w, h) * 0.024));

      ctx.fillStyle = "#94A3B8";
      ctx.font = `700 ${fs}px monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("CONDENSED DISPLAY · 原生窄体 vs 强行压扁", padX, Math.round(h * 0.06));

      // Narrow column box demonstrating horizontal constraint
      const colW = wide ? Math.round(w * 0.42) : Math.round(w * 0.84);
      const colH = Math.round(h * 0.68);
      const colX = wide ? padX : Math.round((w - colW) / 2);
      const colY = Math.round(h * 0.17);

      // Left / Top: True Condensed Display
      ctx.fillStyle = "#1C2029";
      ctx.fillRect(colX, colY, colW, colH);
      ctx.strokeStyle = "#F59E0B";
      ctx.lineWidth = 2;
      ctx.strokeRect(colX, colY, colW, colH);

      ctx.fillStyle = "#F59E0B";
      ctx.font = `700 ${Math.max(10, Math.round(fs * 0.78))}px monospace`;
      ctx.fillText("NATIVE CONDENSED · 笔画等粗高耸", colX + 14, colY + 14);

      const bigFs = Math.round(Math.min(colW * 0.26, colH * 0.26));
      ctx.save();
      ctx.fillStyle = "#F8FAFC";
      ctx.font = `800 ${bigFs}px "DIN Condensed", "Arial Narrow", "Impact", sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      const lines = ["MAXIMUM", "IMPACT IN", "NARROW", "COLUMNS"];
      lines.forEach((ln, i) => {
        ctx.fillText(ln, colX + 16, colY + 46 + i * Math.round(bigFs * 0.94));
      });
      ctx.restore();

      // Right panel (wide only) showing Fake ScaleX distortion warning
      if (wide) {
        const rx = colX + colW + Math.round(w * 0.04);
        ctx.fillStyle = "#1C2029";
        ctx.fillRect(rx, colY, colW, colH);
        ctx.strokeStyle = "#EF4444";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(rx, colY, colW, colH);

        ctx.fillStyle = "#EF4444";
        ctx.font = `700 ${Math.max(10, Math.round(fs * 0.78))}px monospace`;
        ctx.fillText("AVOID: FAKE SCALEX(0.55) · 竖细横粗畸变", rx + 14, colY + 14);

        ctx.save();
        ctx.translate(rx + 16, colY + 46);
        ctx.scale(AVSLook.lerp(1, 0.56, comp), 1);
        ctx.fillStyle = "#94A3B8";
        ctx.font = `900 ${bigFs}px "Helvetica Neue", Arial, sans-serif`;
        lines.forEach((ln, i) => {
          ctx.fillText(ln, 0, i * Math.round(bigFs * 0.94));
        });
        ctx.restore();
      }
    }

    draw(0);
    return { seek: draw };
  }
});
