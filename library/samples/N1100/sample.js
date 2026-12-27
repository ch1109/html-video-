AVSLook.sample("N1100", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function drawSlider(x, y, sw, label, val, minV, maxV, color) {
      const norm = (val - minV) / (maxV - minV);
      ctx.fillStyle = "#94A3B8";
      ctx.font = "700 12px monospace";
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";
      ctx.fillText(`${label}: ${Math.round(val)}`, x, y - 6);
      ctx.fillStyle = "#1E293B";
      ctx.fillRect(x, y, sw, 8);
      ctx.fillStyle = color;
      ctx.fillRect(x, y, sw * norm, 8);
      ctx.beginPath();
      ctx.arc(x + sw * norm, y + 4, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const wave = 0.5 - 0.5 * Math.cos(p * Math.PI * 2);
      const wght = AVSLook.lerp(150, 900, wave);
      const wdth = AVSLook.lerp(82, 118, 0.5 - 0.5 * Math.cos(p * Math.PI * 4));

      ctx.fillStyle = "#0F172A";
      ctx.fillRect(0, 0, w, h);

      const padX = Math.round(w * 0.07);
      const fs = Math.max(12, Math.round(Math.min(w, h) * 0.024));
      ctx.fillStyle = "#38BDF8";
      ctx.font = `700 ${fs}px monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("VARIABLE FONT AXES CONTROL · 无级字轴插值", padX, Math.round(h * 0.065));

      // Continuous variable stroke demo using vector-simulated stroke thickness + width
      const heroFs = Math.round(Math.min(w * 0.16, h * 0.28));
      const cy = h * 0.45;
      ctx.save();
      ctx.translate(w / 2, cy);
      ctx.scale(wdth / 100, 1);
      const quantWght = Math.round(wght / 100) * 100;
      ctx.font = `${quantWght} ${heroFs}px "Helvetica Neue", Arial, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      // Add subtle continuous stroke interpolation for smooth weight transitions
      const extraStroke = ((wght - 150) / 750) * (heroFs * 0.055);
      ctx.lineWidth = extraStroke;
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#F8FAFC";
      ctx.fillStyle = "#F8FAFC";
      if (extraStroke > 0.5) ctx.strokeText("VARIABLE", 0, 0);
      ctx.fillText("VARIABLE", 0, 0);
      ctx.restore();

      // Live axis sliders at bottom
      const sy = Math.round(h * 0.74);
      const sw = wide ? Math.round((w - padX * 2 - 40) / 2) : w - padX * 2;
      drawSlider(padX, sy, sw, "AXIS wght (字重)", wght, 100, 900, "#38BDF8");
      if (wide) {
        drawSlider(padX + sw + 40, sy, sw, "AXIS wdth (字宽 %)", wdth, 75, 125, "#F59E0B");
      } else {
        drawSlider(padX, sy + 44, sw, "AXIS wdth (字宽 %)", wdth, 75, 125, "#F59E0B");
      }
    }

    draw(0);
    return { seek: draw };
  }
});
