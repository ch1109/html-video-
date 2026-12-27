AVSLook.sample("N1087", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, null, "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    const off = document.createElement("canvas");
    off.width = w; off.height = h;
    const octx = off.getContext("2d");

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const waveShift = p * Math.PI * 2;
      const reveal = 0.25 + 0.75 * AVSLook.ease.out(AVSLook.seg(p, 0, 0.22));

      ctx.fillStyle = "#0F1117";
      ctx.fillRect(0, 0, w, h);

      // Step 1: Solid heavy text mask
      octx.clearRect(0, 0, w, h);
      octx.globalCompositeOperation = "source-over";
      const heroFs = Math.round(wide ? Math.min(w * 0.24, h * 0.46) : Math.min(w * 0.32, h * 0.22));
      octx.font = `900 ${heroFs}px "Noto Sans SC", "Helvetica Neue", "Arial Black", sans-serif`;
      octx.textAlign = "center";
      octx.textBaseline = "middle";
      octx.fillStyle = "#FFFFFF";
      if (wide) {
        octx.fillText("OCEAN", w / 2, h * 0.49);
      } else {
        octx.fillText("SEA", w / 2, h * 0.39);
        octx.fillText("WAVE", w / 2, h * 0.59);
      }

      // Step 2: Fill interior with vibrant ocean/sunset gradient (source-in)
      octx.globalCompositeOperation = "source-in";
      const g = octx.createLinearGradient(0, h * 0.20, w, h * 0.80);
      g.addColorStop(0, "#0284C7");
      g.addColorStop(0.42, "#06B6D4");
      g.addColorStop(0.72, "#F97316");
      g.addColorStop(1, "#FACC15");
      octx.fillStyle = g;
      octx.fillRect(0, 0, w, h);

      // Step 3: Draw flowing wave ribbons strictly INSIDE existing pixels (source-atop!)
      octx.globalCompositeOperation = "source-atop";
      for (let i = 0; i < 9; i++) {
        octx.beginPath();
        const baseY = h * 0.22 + i * (h * 0.072);
        for (let x = 0; x <= w; x += 16) {
          const y = baseY + Math.sin(x * 0.014 + waveShift + i * 0.85) * (h * 0.028);
          if (x === 0) octx.moveTo(x, y); else octx.lineTo(x, y);
        }
        octx.strokeStyle = i % 2 === 0 ? "rgba(255,255,255,0.48)" : "rgba(15,23,42,0.34)";
        octx.lineWidth = Math.max(8, h * 0.018);
        octx.stroke();
      }
      octx.globalCompositeOperation = "source-over";

      ctx.save();
      ctx.globalAlpha = reveal;
      ctx.drawImage(off, 0, 0);
      ctx.restore();

      const fs = Math.max(12, Math.round(Math.min(w, h) * 0.024));
      ctx.fillStyle = "#CBD5E1";
      ctx.font = `700 ${fs}px "Noto Sans SC", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText("IMAGE-CLIPPED KNOCK-OUT TEXT  ·  图纹蒙版填字", w / 2, Math.round(h * 0.10));

      ctx.fillStyle = "#94A3B8";
      ctx.textBaseline = "bottom";
      ctx.fillText("SOURCE-IN + SOURCE-ATOP · TEXTURE MASK INSIDE STROKES", w / 2, Math.round(h * 0.89));
    }

    draw(0);
    return { duration: 6, seek: draw };
  }
});
