AVSLook.sample("N1181", {
  duration: 4.5,
  create(ctx) {
    const { root, w, h, params } = ctx;
    const cv = AVSLook.el(root, { width: "100%", height: "100%", display: "block" }, "", "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");

    function draw(t) {
      const spd = (params && params.speed) || 1.0;
      const ts = t * spd;
      const sc = Math.min(w, h) * 0.0014;

      // Subject shifts right suddenly around t=1.8..2.6s; handheld operator follows with natural 0.25s lag!
      const subjShift = AVSLook.seg(ts, 1.7, 2.5, AVSLook.ease.io) * 115 * sc;
      const camFollow = AVSLook.seg(ts, 1.95, 2.85, AVSLook.ease.io) * 105 * sc;

      // Deterministic organic handheld breathing + micro hand tremor
      const breathY = Math.sin(ts * 2.1) * 7.5 * sc + Math.sin(ts * 5.7 + 0.8) * 2.4 * sc;
      const swayX = Math.cos(ts * 1.45 + 0.4) * 9.0 * sc + Math.sin(ts * 7.3) * 1.9 * sc;
      const rollRad = (Math.sin(ts * 1.7 + 0.3) * 1.15 + Math.cos(ts * 4.9) * 0.35) * Math.PI / 180;

      g.fillStyle = "#0b0f17";
      g.fillRect(0, 0, w, h);

      g.save();
      g.translate(w * 0.5, h * 0.5);
      g.rotate(rollRad);
      g.translate(-w * 0.5 + swayX - camFollow, -h * 0.5 + breathY);

      // Overscan workshop interior background
      const bg = g.createLinearGradient(0, -40, 0, h + 40);
      bg.addColorStop(0, "#1d222b");
      bg.addColorStop(1, "#10141b");
      g.fillStyle = bg;
      g.fillRect(-160, -80, w + 320, h + 160);

      // Workshop shelves & warm practical lamp
      g.fillStyle = "#272e3a";
      g.fillRect(-80, h * 0.22, w + 260, 14 * sc);
      g.fillRect(-80, h * 0.42, w + 260, 14 * sc);
      for (let i = 0; i < 9; i++) {
        g.fillStyle = i % 2 === 0 ? "#334155" : "#475569";
        g.fillRect(w * 0.08 + i * 95 * sc, h * 0.22 - 44 * sc, 28 * sc, 44 * sc);
      }
      const lampX = w * 0.72, lampY = h * 0.24;
      const lg = g.createRadialGradient(lampX, lampY, 8, lampX, lampY, 210 * sc);
      lg.addColorStop(0, "rgba(251,191,36,0.34)");
      lg.addColorStop(1, "rgba(251,191,36,0)");
      g.fillStyle = lg;
      g.beginPath(); g.arc(lampX, lampY, 210 * sc, 0, Math.PI * 2); g.fill();

      // Workbench table
      g.fillStyle = "#2d241e";
      g.fillRect(-120, h * 0.68, w + 300, h * 0.4);
      g.fillStyle = "#46372d";
      g.fillRect(-120, h * 0.68, w + 300, 12 * sc);

      // Documentary subject (artisan moving to reach tool on right)
      const px = w * 0.46 + subjShift;
      const py = h * 0.52;
      g.fillStyle = "#3b82f6";
      g.beginPath();
      g.moveTo(px - 68 * sc, h * 0.72);
      g.quadraticCurveTo(px - 58 * sc, py - 10 * sc, px, py - 18 * sc);
      g.quadraticCurveTo(px + 58 * sc, py - 10 * sc, px + 68 * sc, h * 0.72);
      g.closePath();
      g.fill();
      // Head
      g.fillStyle = "#e2c7a8";
      g.beginPath(); g.arc(px, py - 58 * sc, 36 * sc, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#1e293b";
      g.beginPath(); g.arc(px, py - 66 * sc, 36 * sc, Math.PI, Math.PI * 2); g.fill();
      // Raised hand gesture
      const handRaise = Math.sin(ts * 2.4) * 14 * sc;
      g.strokeStyle = "#e2c7a8";
      g.lineWidth = 14 * sc;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(px + 42 * sc, py + 24 * sc);
      g.lineTo(px + 78 * sc, py + 8 * sc + handRaise);
      g.stroke();

      g.restore();

      // Documentary viewfinder HUD & live tremor waveform strip
      const m = Math.min(w, h) * 0.05;
      g.strokeStyle = "rgba(248,250,252,0.45)";
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(w / 2 - 14, h / 2); g.lineTo(w / 2 + 14, h / 2);
      g.moveTo(w / 2, h / 2 - 14); g.lineTo(w / 2, h / 2 + 14);
      g.stroke();

      // REC indicator
      g.fillStyle = "#ef4444";
      g.beginPath(); g.arc(m + 8, m + 10, 5, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#f8fafc";
      g.font = "12px monospace";
      g.fillText("HANDHELD  ROLL " + (rollRad * 180 / Math.PI).toFixed(2) + "°", m + 20, m + 14);

      // Live X/Y micro-tremor strip (bottom-right)
      const rw = 164, rh = 68;
      const rx = w - m - rw, ry = h - m - rh;
      g.fillStyle = "rgba(15,23,42,0.84)";
      g.fillRect(rx, ry, rw, rh);
      g.strokeStyle = "rgba(148,163,184,0.35)";
      g.strokeRect(rx, ry, rw, rh);
      g.strokeStyle = "#38bdf8";
      g.lineWidth = 1.5;
      g.beginPath();
      for (let i = 0; i <= 60; i++) {
        const tt = ts - (60 - i) * 0.03;
        const yy = ry + rh * 0.58 + (Math.sin(tt * 2.1) * 10 + Math.sin(tt * 5.7 + 0.8) * 3.5);
        const xx = rx + 8 + (i / 60) * (rw - 16);
        if (i === 0) g.moveTo(xx, yy); else g.lineTo(xx, yy);
      }
      g.stroke();
      g.fillStyle = "#94a3b8";
      g.font = "10px monospace";
      g.fillText("BREATH & TREMOR", rx + 10, ry + 15);
    }

    return { seek(t) { draw(t); } };
  }
});
