AVSLook.sample("N1163", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, ease } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#0C111C";
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        const cyc = (t % 2.5) / 2.5;
        const dir = cyc < 0.5 ? cyc * 2 : (1 - cyc) * 2;
        const linU = dir;
        const slowU = ease.io(dir);

        const x0 = w * 0.12, x1 = w * 0.88;
        const yLin = h * 0.34;
        const ySlow = h * 0.66;
        const r = Math.max(14, unit * 0.032);
        const fs = Math.round(unit * 0.026);

        // Linear track + evenly spaced timing ticks
        g.fillStyle = "#94A3B8";
        g.font = `600 ${fs}px "Noto Sans SC", sans-serif`;
        g.fillText("匀速直线：每帧间距相等（机械僵硬）", x0, yLin - r * 2.1);

        g.strokeStyle = "rgba(148,163,184,0.28)";
        g.lineWidth = 2;
        g.beginPath(); g.moveTo(x0, yLin); g.lineTo(x1, yLin); g.stroke();

        const ticks = 16;
        for (let i = 0; i <= ticks; i++) {
          const u = i / ticks;
          const tx = x0 + (x1 - x0) * u;
          g.strokeStyle = "rgba(148,163,184,0.45)";
          g.beginPath(); g.moveTo(tx, yLin - 12); g.lineTo(tx, yLin + 12); g.stroke();
        }
        g.fillStyle = "#94A3B8";
        g.beginPath(); g.arc(x0 + (x1 - x0) * linU, yLin, r, 0, Math.PI * 2); g.fill();

        // Slow-in Slow-out track + dense-sparse-dense onion skin rings
        g.fillStyle = "#38BDF8";
        g.fillText("慢入慢出：两端密叠减速 · 中段拉稀加速（具惯性分量）", x0, ySlow - r * 2.1);

        g.strokeStyle = "rgba(56,189,248,0.32)";
        g.lineWidth = 2;
        g.beginPath(); g.moveTo(x0, ySlow); g.lineTo(x1, ySlow); g.stroke();

        for (let i = 0; i <= ticks; i++) {
          const u = ease.io(i / ticks);
          const tx = x0 + (x1 - x0) * u;
          g.strokeStyle = "rgba(56,189,248,0.38)";
          g.lineWidth = 1.5;
          g.beginPath(); g.arc(tx, ySlow, r * 0.72, 0, Math.PI * 2); g.stroke();
        }
        g.fillStyle = "#38BDF8";
        g.beginPath(); g.arc(x0 + (x1 - x0) * slowU, ySlow, r, 0, Math.PI * 2); g.fill();
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", spacingTicks: 16 };
      }
    };
  }
});
