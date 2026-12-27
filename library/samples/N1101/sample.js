AVSLook.sample("N1101", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const morph = AVSLook.ease.io(AVSLook.seg(p, 0.18, 0.60));

      ctx.fillStyle = "#FAF8F4";
      ctx.fillRect(0, 0, w, h);

      const padX = Math.round(w * 0.065);
      const fs = Math.max(12, Math.round(Math.min(w, h) * 0.024));
      ctx.fillStyle = "#475569";
      ctx.font = `700 ${fs}px monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("OPTICAL SIZE AXIS (opsz) · 小字耐读 / 大字锐利", padX, Math.round(h * 0.06));

      const gap = Math.round(w * 0.03);
      const cw = wide ? Math.round((w - padX * 2 - gap) / 2) : w - padX * 2;
      const ch = wide ? Math.round(h * 0.70) : Math.round(h * 0.36);
      const yTop = Math.round(h * 0.16);

      // Panel 1: Small Text Optical Tuning (opsz=12: wider counter, lower stroke contrast, wider tracking)
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(padX, yTop, cw, ch);
      ctx.strokeStyle = "#2563EB";
      ctx.lineWidth = 2;
      ctx.strokeRect(padX, yTop, cw, ch);

      ctx.fillStyle = "#2563EB";
      ctx.font = `700 ${Math.max(10, Math.round(fs * 0.75))}px monospace`;
      ctx.fillText("opsz: 12 (TEXT 小字优化)", padX + 14, yTop + 14);

      // Draw enlarged schematic 'e' showing sturdy horizontal bar & wide counter
      const r1 = Math.min(cw, ch) * 0.22;
      const c1x = padX + cw * 0.5, c1y = yTop + ch * 0.52;
      ctx.save();
      ctx.strokeStyle = "#0F172A";
      ctx.lineWidth = Math.max(8, r1 * 0.24);
      ctx.beginPath();
      ctx.arc(c1x, c1y, r1, 0.25 * Math.PI, 1.98 * Math.PI);
      ctx.stroke();
      ctx.lineWidth = Math.max(7, r1 * 0.20); // Sturdy crossbar (low contrast)
      ctx.beginPath(); ctx.moveTo(c1x - r1, c1y); ctx.lineTo(c1x + r1, c1y); ctx.stroke();
      ctx.restore();

      ctx.fillStyle = "#475569";
      ctx.font = `600 ${Math.max(10, Math.round(fs * 0.72))}px "PingFang SC", sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText("低反差 · 宽内白 · 放宽字距防糊字", c1x, yTop + ch - 20);

      // Panel 2: Display Optical Tuning (opsz=96: high stroke contrast, razor hairline, tight tracking)
      const p2x = wide ? padX + cw + gap : padX;
      const p2y = wide ? yTop : yTop + ch + Math.round(h * 0.04);
      ctx.fillStyle = "#0F172A";
      ctx.fillRect(p2x, p2y, cw, ch);
      ctx.strokeStyle = "#F59E0B";
      ctx.lineWidth = 2;
      ctx.strokeRect(p2x, p2y, cw, ch);

      ctx.fillStyle = "#F59E0B";
      ctx.font = `700 ${Math.max(10, Math.round(fs * 0.75))}px monospace`;
      ctx.textAlign = "left";
      ctx.fillText("opsz: 96 (DISPLAY 大字锐利)", p2x + 14, p2y + 14);

      const c2x = p2x + cw * 0.5, c2y = p2y + ch * 0.52;
      ctx.save();
      ctx.strokeStyle = "#F8FAFC";
      ctx.lineWidth = Math.max(10, r1 * (0.24 + 0.14 * morph)); // Thick main curve
      ctx.beginPath();
      ctx.arc(c2x, c2y, r1, 0.25 * Math.PI, 1.98 * Math.PI);
      ctx.stroke();
      ctx.lineWidth = Math.max(2, r1 * (0.20 - 0.15 * morph)); // Razor-thin hairline crossbar
      ctx.beginPath(); ctx.moveTo(c2x - r1, c2y); ctx.lineTo(c2x + r1, c2y); ctx.stroke();
      ctx.restore();

      ctx.fillStyle = "#CBD5E1";
      ctx.font = `600 ${Math.max(10, Math.round(fs * 0.72))}px "PingFang SC", sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText("高反差 · 锐利细横 · 紧凑字距显精工", c2x, p2y + ch - 20);
    }

    draw(0);
    return { seek: draw };
  }
});
