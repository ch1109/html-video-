AVSLook.sample("N1084", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function drawPill(x, y, text, bg, fg, fs, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${fs}px "PingFang SC", "Helvetica Neue", sans-serif`;
      const tw = ctx.measureText(text).width;
      const ph = Math.round(fs * 1.95);
      const pw = Math.round(tw + fs * 1.7);
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(x, y, pw, ph, ph / 2);
      ctx.fill();
      ctx.fillStyle = fg;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, x + pw / 2, y + ph / 2 + 1);
      ctx.restore();
      return pw;
    }

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const pop = AVSLook.ease.back(AVSLook.seg(p, 0.15, 0.55));

      // Busy patterned photo-like backdrop to prove pill isolation
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, "#1E293B");
      grad.addColorStop(0.5, "#64748B");
      grad.addColorStop(1, "#0F172A");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Diagonal busy texture stripes
      ctx.strokeStyle = "rgba(255,255,255,0.14)";
      ctx.lineWidth = 14;
      for (let x = -h; x < w + h; x += 44) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + h * 0.7, h);
        ctx.stroke();
      }

      const padX = Math.round(w * 0.07);
      const fs = Math.max(13, Math.round(Math.min(w, h) * 0.03));

      // Top pills isolating short labels from busy background
      const pills = [
        { text: "● LIVE 直播中", bg: "#DC2626", fg: "#FFFFFF" },
        { text: "新品首发", bg: "#0F172A", fg: "#F8FAFC" },
        { text: "4K HDR", bg: "#FACC15", fg: "#0F172A" }
      ];
      let px = padX;
      const py = Math.round(h * 0.24);
      pills.forEach((pl, i) => {
        const lp = AVSLook.ease.out(AVSLook.seg(p, 0.08 + i * 0.14, 0.36 + i * 0.14));
        const pw = drawPill(px, py + (1 - lp) * 14, pl.text, pl.bg, pl.fg, fs, lp);
        px += pw + Math.round(fs * 0.8);
      });

      // Anatomy breakdown card at bottom
      const cardY = Math.round(h * 0.50);
      const cardH = Math.round(h * 0.36);
      ctx.fillStyle = "rgba(15,23,42,0.88)";
      ctx.fillRect(padX, cardY, w - padX * 2, cardH);
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.strokeRect(padX, cardY, w - padX * 2, cardH);

      // Highlight large demo pill with padding spec
      drawPill(padX + 24, cardY + Math.round(cardH * 0.22), "实心圆角胶囊 · 2–5 字", "#2563EB", "#FFFFFF", Math.round(fs * 1.1), Math.min(1, pop));

      ctx.fillStyle = "#CBD5E1";
      ctx.font = `600 ${Math.max(10, Math.round(fs * 0.72))}px monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";
      ctx.fillText("RADIUS: 999PX  ·  PADDING: 2.2X HORIZONTAL  ·  ZERO WRAP", padX + 24, cardY + cardH - 18);
    }

    draw(0);
    return { seek: draw };
  }
});
