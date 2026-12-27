AVSLook.sample("N1090", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const cutAmt = AVSLook.ease.io(AVSLook.seg(p, 0.18, 0.55));

      // Industrial olive-slate cargo backdrop
      ctx.fillStyle = "#1C211E";
      ctx.fillRect(0, 0, w, h);

      // Subtle industrial frame
      const pad = Math.round(Math.min(w, h) * 0.06);
      ctx.strokeStyle = "rgba(234,179,8,0.35)";
      ctx.lineWidth = 2;
      ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

      const heroFs = Math.round(wide ? Math.min(w * 0.18, h * 0.34) : Math.min(w * 0.24, h * 0.18));
      const cy = h * 0.48;
      const word = "CARGO 07";

      // Draw bold geometric stencil word
      ctx.font = `900 ${heroFs}px "Helvetica Neue", "Arial Black", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#FACC15";
      ctx.fillText(word, w / 2, cy);

      // Uniform stencil bridge cutouts cleanly slicing junctions
      if (cutAmt > 0.01) {
        const gapW = Math.max(4, Math.round(heroFs * 0.055 * cutAmt));
        const totalW = ctx.measureText(word).width;
        const leftX = w / 2 - totalW / 2;
        ctx.fillStyle = "#1C211E";
        // Vertical bridge cuts across closed counters (A, R, O, 0) & horizontal bridge cut
        const cutFracs = [0.16, 0.31, 0.54, 0.78];
        cutFracs.forEach((f) => {
          ctx.fillRect(leftX + totalW * f - gapW / 2, cy - heroFs * 0.52, gapW, heroFs * 1.04);
        });
        ctx.fillRect(leftX - 8, cy - gapW * 0.45, totalW + 16, gapW * 0.9);
      }

      const fs = Math.max(11, Math.round(Math.min(w, h) * 0.022));
      ctx.fillStyle = "#A3B18A";
      ctx.font = `700 ${fs}px monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("STENCIL DISCONNECTED STROKE // 减笔断桥几何字", pad + 14, pad + 14);

      ctx.textBaseline = "bottom";
      ctx.fillStyle = "#FACC15";
      ctx.fillText(`UNIFORM BRIDGE CUT: ${Math.round(cutAmt * 38)}% STROKE WIDTH  ·  GESTALT CLOSURE ACTIVE`, pad + 14, h - pad - 14);
    }

    draw(0);
    return { seek: draw };
  }
});
