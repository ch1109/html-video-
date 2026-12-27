AVSLook.sample("N1073", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const geoOverlay = AVSLook.ease.io(AVSLook.seg(p, 0.20, 0.55));
      const fadeOut = 1 - 0.5 * AVSLook.ease.io(AVSLook.seg(p, 0.78, 0.96));

      ctx.fillStyle = "#F8FAFC";
      ctx.fillRect(0, 0, w, h);

      const padX = Math.round(w * 0.06);
      const fs = Math.max(12, Math.round(Math.min(w, h) * 0.024));

      ctx.fillStyle = "#0F172A";
      ctx.font = `700 ${fs}px "Futura", "Century Gothic", "Helvetica Neue", sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("GEOMETRIC SANS-SERIF  /  几何无衬线体", padX, Math.round(h * 0.06));

      // Draw constructed geometric primitives: A (triangle), O (true circle), H (monoline bars)
      const cy = h * 0.48;
      const u = Math.round(Math.min(w * 0.16, h * 0.28));
      const strokeW = Math.max(10, Math.round(u * 0.14));
      const cxA = w * 0.25, cxO = w * 0.50, cxH = w * 0.75;

      // Construction guides (circle, triangle, horizontal cap/baseline)
      if (geoOverlay > 0.01) {
        ctx.save();
        ctx.strokeStyle = `rgba(37,99,235,${0.55 * geoOverlay * fadeOut})`;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        // Cap height & baseline
        ctx.beginPath();
        ctx.moveTo(padX, cy - u / 2); ctx.lineTo(w - padX, cy - u / 2);
        ctx.moveTo(padX, cy + u / 2); ctx.lineTo(w - padX, cy + u / 2);
        ctx.stroke();

        // Circle guide on O
        ctx.beginPath();
        ctx.arc(cxO, cy, u / 2, 0, Math.PI * 2);
        ctx.stroke();

        // Isosceles triangle guide on A
        ctx.beginPath();
        ctx.moveTo(cxA, cy - u / 2);
        ctx.lineTo(cxA + u * 0.52, cy + u / 2);
        ctx.lineTo(cxA - u * 0.52, cy + u / 2);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }

      // Draw monoline geometric A, O, H
      ctx.save();
      ctx.strokeStyle = "#0F172A";
      ctx.lineWidth = strokeW;
      ctx.lineCap = "butt";
      ctx.lineJoin = "miter";

      // A
      ctx.beginPath();
      ctx.moveTo(cxA - u * 0.44, cy + u / 2);
      ctx.lineTo(cxA, cy - u / 2 + strokeW * 0.35);
      ctx.lineTo(cxA + u * 0.44, cy + u / 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cxA - u * 0.24, cy + u * 0.14);
      ctx.lineTo(cxA + u * 0.24, cy + u * 0.14);
      ctx.stroke();

      // O (true geometric circle)
      ctx.beginPath();
      ctx.arc(cxO, cy, u / 2 - strokeW / 2, 0, Math.PI * 2);
      ctx.stroke();

      // H (flat monoline bars)
      ctx.beginPath();
      ctx.moveTo(cxH - u * 0.36, cy - u / 2);
      ctx.lineTo(cxH - u * 0.36, cy + u / 2);
      ctx.moveTo(cxH + u * 0.36, cy - u / 2);
      ctx.lineTo(cxH + u * 0.36, cy + u / 2);
      ctx.moveTo(cxH - u * 0.36, cy);
      ctx.lineTo(cxH + u * 0.36, cy);
      ctx.stroke();
      ctx.restore();

      // Labels below each glyph
      const lfs = Math.max(10, Math.round(fs * 0.78));
      ctx.fillStyle = "#2563EB";
      ctx.font = `700 ${lfs}px monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText("ISOSCELES APEX", cxA, cy + u / 2 + 22);
      ctx.fillText("TRUE CIRCLE", cxO, cy + u / 2 + 22);
      ctx.fillText("MONOLINE FLAT", cxH, cy + u / 2 + 22);
    }

    draw(0);
    return { seek: draw };
  }
});
