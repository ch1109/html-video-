AVSLook.sample("N1088", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const outlineAmt = AVSLook.ease.io(AVSLook.seg(p, 0.22, 0.56));
      const sway = Math.sin(p * Math.PI * 2) * (wide ? 28 : 16);

      ctx.fillStyle = "#111318";
      ctx.fillRect(0, 0, w, h);

      const heroFs = Math.round(wide ? Math.min(w * 0.19, h * 0.36) : Math.min(w * 0.24, h * 0.18));
      const word = "DEPTH";
      const cy = h * 0.49;

      // Layer 1 (Back): Solid bold headline
      ctx.font = `900 ${heroFs}px "Helvetica Neue", "Arial Black", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#F97316";
      ctx.fillText(word, w / 2, cy);

      // Layer 2 (Middle): Foreground subject silhouette occluding center of text
      const subW = Math.round(Math.min(w, h) * (wide ? 0.34 : 0.44));
      const subH = Math.round(h * (wide ? 0.64 : 0.46));
      const subX = w / 2 - subW / 2 + sway;
      const subY = cy - subH / 2;

      const grad = ctx.createLinearGradient(subX, subY, subX + subW, subY + subH);
      grad.addColorStop(0, "#1E293B");
      grad.addColorStop(1, "#0F172A");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(subX, subY, subW, subH, 18);
      ctx.fill();
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Subject graphic accent inside foreground card
      ctx.fillStyle = "#38BDF8";
      ctx.beginPath();
      ctx.arc(subX + subW / 2, subY + subH * 0.34, subW * 0.19, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#CBD5E1";
      ctx.font = `700 ${Math.max(10, Math.round(Math.min(w, h) * 0.02))}px monospace`;
      ctx.fillText("FOREGROUND SUBJECT", subX + subW / 2, subY + subH * 0.80);

      // Layer 3 (Front): Pixel-aligned crisp outline stroke passing OVER subject
      if (outlineAmt > 0.01) {
        ctx.save();
        ctx.globalAlpha = outlineAmt;
        ctx.font = `900 ${heroFs}px "Helvetica Neue", "Arial Black", sans-serif`;
        ctx.lineWidth = Math.max(2, Math.round(heroFs * 0.022));
        ctx.strokeStyle = "#FFF7ED";
        ctx.strokeText(word, w / 2, cy);
        ctx.restore();
      }

      // Layer legend
      const fs = Math.max(11, Math.round(Math.min(w, h) * 0.022));
      ctx.fillStyle = "#94A3B8";
      ctx.font = `700 ${fs}px monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText("Z1 SOLID BACK  +  Z2 SUBJECT  +  Z3 OUTLINE FRONT", w / 2, Math.round(h * 0.08));
    }

    draw(0);
    return { seek: draw };
  }
});
