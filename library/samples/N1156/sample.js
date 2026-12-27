AVSLook.sample("N1156", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, rng } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    const fpsPix = 6;
    const totalF = 30;
    const rand = rng(1336);
    const flickers = Array.from({ length: totalF + 2 }, () => (rand() - 0.5) * 0.045);

    return {
      duration: 5.0,
      seek(t) {
        const fi = Math.min(totalF - 1, Math.floor(t * fpsPix));
        const u = fi / (totalF - 1);
        const unit = Math.min(w, h);

        // Fixed tripod street scene
        g.fillStyle = "#DCE6F2";
        g.fillRect(0, 0, w, h);

        // Buildings facade (locked tripod)
        const horizonY = h * 0.72;
        const bColors = ["#CBD5E1", "#B8C4D4", "#D1DAE6", "#94A3B8"];
        for (let i = 0; i < 6; i++) {
          const bx = (w / 6) * i;
          const bh = h * (0.28 + ((i * 37) % 19) * 0.01);
          g.fillStyle = bColors[i % bColors.length];
          g.fillRect(bx, horizonY - bh, w / 6 - 3, bh);
        }

        // Sidewalk + calibration tick marks
        g.fillStyle = "#64748B";
        g.fillRect(0, horizonY, w, h - horizonY);
        g.strokeStyle = "rgba(255,255,255,0.28)";
        g.lineWidth = 2;
        for (let i = 0; i < totalF; i += 2) {
          const mx = w * (0.12 + (i / (totalF - 1)) * 0.76);
          g.beginPath(); g.moveTo(mx, horizonY + 14); g.lineTo(mx, horizonY + 26); g.stroke();
        }

        // Rigid upright pixilation figure sliding & hovering mid-run
        const px = w * (0.12 + u * 0.76);
        const hover = fi >= 10 && fi <= 18 ? Math.sin(((fi - 9) / 10) * Math.PI) * unit * 0.14 : 0;
        const py = horizonY + 10 - hover;
        const figH = unit * 0.30;

        // Ground shadow shrinks during hover
        g.fillStyle = "rgba(15,23,42,0.30)";
        g.beginPath();
        g.ellipse(px, horizonY + 14, figH * 0.16 * (1 - hover / (unit * 0.35)), 6, 0, 0, Math.PI * 2);
        g.fill();

        // Upright rigid actor pose (legs together, arms straight)
        g.fillStyle = "#1E293B";
        g.beginPath();
        g.roundRect(px - figH * 0.10, py - figH * 0.42, figH * 0.20, figH * 0.42, 4);
        g.fill();
        g.fillStyle = "#EA580C";
        g.beginPath();
        g.roundRect(px - figH * 0.14, py - figH * 0.76, figH * 0.28, figH * 0.36, 8);
        g.fill();
        g.fillStyle = "#FDBA74";
        g.beginPath();
        g.arc(px, py - figH * 0.87, figH * 0.10, 0, Math.PI * 2);
        g.fill();

        // Subtle exposure flicker between discrete shots
        const fl = flickers[fi];
        if (fl !== 0) {
          g.fillStyle = fl > 0 ? `rgba(255,255,255,${fl})` : `rgba(0,0,0,${-fl})`;
          g.fillRect(0, 0, w, h);
        }

        // Shutter frame badge
        const fs = Math.round(unit * 0.026);
        g.fillStyle = "#0F172A";
        g.font = `700 ${fs}px monospace`;
        g.textAlign = "left";
        g.fillText(`PIXILATION · 6 FPS · SHOT #${String(fi + 1).padStart(2, "0")}/${totalF}${hover > 4 ? " · HOVER" : ""}`, w * 0.06, h * 0.09);
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", fps: fpsPix };
      }
    };
  }
});
