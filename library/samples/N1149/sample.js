AVSLook.sample("N1149", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    const layers = 28;
    const stepDt = 0.045;

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#070910";
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        const cx = w * 0.5, cy = h * 0.5;

        // Draw oldest feedback echo to newest foreground
        for (let i = layers - 1; i >= 0; i--) {
          const ti = t - i * stepDt;
          const a = (ti / 5.0) * Math.PI * 2;
          const decay = Math.pow(0.91, i);
          const sc = Math.pow(0.962, i);
          const rot = i * 0.058 + Math.sin(a) * 0.25;

          const ox = Math.cos(a * 2) * unit * 0.14 * sc;
          const oy = Math.sin(a * 3) * unit * 0.10 * sc;
          const r = unit * 0.24 * sc;
          const hue = (195 + ti * 38 + i * 7) % 360;

          g.save();
          g.translate(cx + ox, cy + oy);
          g.rotate(rot);
          g.globalAlpha = decay * (i === 0 ? 1.0 : 0.72);
          g.strokeStyle = `hsl(${hue}, 88%, ${48 + decay * 24}%)`;
          g.lineWidth = Math.max(1.2, (1.5 + decay * 4.5));

          // Rounded hexagon ring
          g.beginPath();
          for (let k = 0; k < 6; k++) {
            const pa = (k / 6) * Math.PI * 2;
            const px = Math.cos(pa) * r;
            const py = Math.sin(pa) * r;
            if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
          }
          g.closePath();
          g.stroke();
          g.restore();
        }
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", echoes: layers };
      }
    };
  }
});
