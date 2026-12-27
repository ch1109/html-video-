AVSLook.sample("N1175", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    return {
      duration: 5.0,
      seek(t) {
        const unit = Math.min(w, h);
        const cyc = (t / 5.0) * Math.PI * 2;

        // 100% Frozen still background (warm cafe table + window light)
        const bg = g.createLinearGradient(0, 0, w, h);
        bg.addColorStop(0, "#1C1917");
        bg.addColorStop(1, "#292524");
        g.fillStyle = bg;
        g.fillRect(0, 0, w, h);

        // Frozen window light beam
        g.fillStyle = "rgba(254,243,199,0.06)";
        g.beginPath();
        g.moveTo(w * 0.12, 0); g.lineTo(w * 0.44, 0); g.lineTo(w * 0.72, h); g.lineTo(w * 0.30, h);
        g.closePath();
        g.fill();

        // Frozen wooden table
        const tableY = h * 0.70;
        g.fillStyle = "#44403C";
        g.fillRect(0, tableY, w, h - tableY);

        // Frozen ceramic mug (zero movement)
        const cx = w * 0.50, cupY = tableY - unit * 0.18;
        const cupW = unit * 0.22, cupH = unit * 0.22;
        g.strokeStyle = "#E7E5E4";
        g.lineWidth = Math.max(8, unit * 0.018);
        g.beginPath(); g.arc(cx + cupW * 0.52, cupY + cupH * 0.48, cupH * 0.28, -Math.PI * 0.45, Math.PI * 0.45); g.stroke();
        g.fillStyle = "#D6D3D1";
        g.beginPath(); g.roundRect(cx - cupW * 0.5, cupY, cupW, cupH, [6, 6, 28, 28]); g.fill();
        g.fillStyle = "#451A03";
        g.beginPath(); g.ellipse(cx, cupY + 4, cupW * 0.46, cupW * 0.12, 0, 0, Math.PI * 2); g.fill();

        // ONLY active live region: feathered oval mask above mug rim
        const mx = cx, my = cupY - unit * 0.16;
        const mrX = cupW * 0.58, mrY = unit * 0.18;

        g.save();
        g.beginPath();
        g.ellipse(mx, my, mrX, mrY, 0, 0, Math.PI * 2);
        g.clip();

        // Seamless looping rising steam wisps
        for (let i = 0; i < 4; i++) {
          const ox = (i - 1.5) * cupW * 0.18;
          const phase = cyc + i * 1.57;
          const rise = ((t / 2.5 + i * 0.25) % 1);
          const alpha = Math.sin(rise * Math.PI) * 0.48;
          g.strokeStyle = `rgba(245,245,244,${alpha.toFixed(3)})`;
          g.lineWidth = Math.max(6, unit * 0.016);
          g.lineCap = "round";
          g.beginPath();
          for (let s = 0; s <= 24; s++) {
            const u = s / 24;
            const sy = cupY - rise * unit * 0.12 - u * unit * 0.26;
            const sx = cx + ox + Math.sin(u * 5.2 - phase) * unit * 0.025;
            if (s === 0) g.moveTo(sx, sy); else g.lineTo(sx, sy);
          }
          g.stroke();
        }
        g.restore();

        // Subtle dashed indicator showing the isolated live mask region
        g.save();
        g.setLineDash([6, 6]);
        g.strokeStyle = "rgba(56,189,248,0.45)";
        g.lineWidth = 1.5;
        g.beginPath(); g.ellipse(mx, my, mrX, mrY, 0, 0, Math.PI * 2); g.stroke();
        g.restore();

        const fs = Math.round(unit * 0.025);
        g.fillStyle = "#E7E5E4";
        g.font = `600 ${fs}px "Noto Sans SC", sans-serif`;
        g.textAlign = "left";
        g.fillText("时间冻结 92% 静照 · 仅虚线羽化窗内热气循环流动", w * 0.07, h * 0.09);
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", liveMaskRatio: 0.08 };
      }
    };
  }
});
