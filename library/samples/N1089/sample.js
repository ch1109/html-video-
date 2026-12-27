AVSLook.sample("N1089", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const subAmt = AVSLook.ease.io(AVSLook.seg(p, 0.22, 0.58));

      ctx.fillStyle = "#FAF6F0";
      ctx.fillRect(0, 0, w, h);

      const fs = Math.max(12, Math.round(Math.min(w, h) * 0.024));
      ctx.fillStyle = "#78716C";
      ctx.font = `700 ${fs}px monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText("PICTOGRAPHIC STROKE SUBSTITUTION · 局部笔画图形替换", w / 2, Math.round(h * 0.08));

      // Draw word "COFFEE" where 5 letters remain pure geometric sans and only the 'O' morphs into a same-weight coffee bean icon
      const heroFs = Math.round(Math.min(w * 0.145, h * 0.28));
      const cy = h * 0.48;
      ctx.font = `900 ${heroFs}px "Helvetica Neue", Arial, sans-serif`;
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";

      const letters = ["C", "O", "F", "F", "E", "E"];
      const step = heroFs * 0.78;
      const startX = w / 2 - ((letters.length - 1) * step) / 2;

      letters.forEach((ch, i) => {
        const lx = startX + i * step;
        if (i !== 1) {
          ctx.fillStyle = "#1C1917";
          ctx.fillText(ch, lx, cy);
        } else {
          // Single substituted pictographic glyph matching stroke weight & cap height
          const r = heroFs * 0.34;
          const sw = Math.max(8, heroFs * 0.125);
          ctx.save();
          ctx.translate(lx, cy - heroFs * 0.02);
          ctx.rotate(-0.35 * subAmt);
          ctx.strokeStyle = subAmt > 0.5 ? "#B45309" : "#1C1917";
          ctx.lineWidth = sw;
          ctx.beginPath();
          ctx.ellipse(0, 0, r * (1 - 0.16 * subAmt), r * 1.05, 0, 0, Math.PI * 2);
          ctx.stroke();

          // Inner coffee-bean S-seam fading in at matching weight
          if (subAmt > 0.05) {
            ctx.globalAlpha = subAmt;
            ctx.lineWidth = sw * 0.62;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(0, -r * 0.85);
            ctx.bezierCurveTo(r * 0.38, -r * 0.25, -r * 0.38, r * 0.25, 0, r * 0.85);
            ctx.stroke();
          }
          ctx.restore();
        }
      });

      // Callout badge pointing to the single substituted element
      const bx = startX + step;
      ctx.strokeStyle = "#B45309";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(bx, cy + heroFs * 0.44);
      ctx.lineTo(bx, cy + heroFs * 0.72);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "#B45309";
      ctx.font = `700 ${Math.max(11, Math.round(fs * 0.92))}px "PingFang SC", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText("仅替换 1 处字形 · 笔画粗细与字高严格同构 · 90% 原字易认", w / 2, cy + heroFs * 0.76);
    }

    draw(0);
    return { seek: draw };
  }
});
