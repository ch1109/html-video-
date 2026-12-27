AVSLook.sample("N1162", {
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
        g.fillStyle = "#0D121D";
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        const cyc = (t % 2.5) / 2.5;
        const ping = cyc < 0.5 ? cyc * 2 : (1 - cyc) * 2;
        const u = 0.5 - 0.5 * Math.cos(ping * Math.PI);

        // Panel A (Arc) vs Panel B (Mechanical Linear)
        const arcBox = wide
          ? { x: w * 0.06, y: h * 0.16, w: w * 0.42, h: h * 0.70 }
          : { x: w * 0.08, y: h * 0.10, w: w * 0.84, h: h * 0.38 };
        const linBox = wide
          ? { x: w * 0.52, y: h * 0.16, w: w * 0.42, h: h * 0.70 }
          : { x: w * 0.08, y: h * 0.54, w: w * 0.84, h: h * 0.38 };

        const fs = Math.round(unit * 0.026);
        for (const [box, title, col] of [[arcBox, "自然弧线轨迹（抛物线与关节圆弧）", "#34D399"], [linBox, "僵硬折线对比（机械直线插值）", "#F43F5E"]]) {
          g.fillStyle = "rgba(255,255,255,0.03)";
          g.strokeStyle = "rgba(255,255,255,0.12)";
          g.lineWidth = 1.5;
          g.beginPath(); g.roundRect(box.x, box.y, box.w, box.h, 14); g.fill(); g.stroke();
          g.fillStyle = col;
          g.font = `600 ${fs}px "Noto Sans SC", sans-serif`;
          g.textAlign = "left";
          g.fillText(title, box.x + 18, box.y + fs + 12);
        }

        // Left/Top: Smooth Parabolic Arc + onion skin dots
        const ax0 = arcBox.x + arcBox.w * 0.14, ax1 = arcBox.x + arcBox.w * 0.86;
        const ayBase = arcBox.y + arcBox.h * 0.78;
        const arcH = arcBox.h * 0.46;

        g.save();
        g.setLineDash([6, 6]);
        g.strokeStyle = "rgba(52,211,153,0.45)";
        g.lineWidth = 2;
        g.beginPath();
        for (let i = 0; i <= 40; i++) {
          const k = i / 40;
          const x = ax0 + (ax1 - ax0) * k;
          const y = ayBase - 4 * k * (1 - k) * arcH;
          if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
        g.restore();

        // Onion-skin trail points along arc
        for (let i = 0; i <= 10; i++) {
          const k = i / 10;
          const x = ax0 + (ax1 - ax0) * k;
          const y = ayBase - 4 * k * (1 - k) * arcH;
          g.fillStyle = "rgba(52,211,153,0.28)";
          g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill();
        }

        const bxA = ax0 + (ax1 - ax0) * u;
        const byA = ayBase - 4 * u * (1 - u) * arcH;
        g.fillStyle = "#34D399";
        g.beginPath(); g.arc(bxA, byA, Math.max(12, unit * 0.026), 0, Math.PI * 2); g.fill();

        // Right/Bottom: Sharp triangular V-path mechanical contrast
        const lx0 = linBox.x + linBox.w * 0.14, lx1 = linBox.x + linBox.w * 0.86;
        const lyBase = linBox.y + linBox.h * 0.78;
        const lH = linBox.h * 0.46;

        g.save();
        g.setLineDash([6, 6]);
        g.strokeStyle = "rgba(244,63,94,0.45)";
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(lx0, lyBase);
        g.lineTo((lx0 + lx1) * 0.5, lyBase - lH);
        g.lineTo(lx1, lyBase);
        g.stroke();
        g.restore();

        const bxL = lx0 + (lx1 - lx0) * ping;
        const byL = lyBase - (1 - Math.abs(ping * 2 - 1)) * lH;
        g.fillStyle = "#F43F5E";
        g.fillRect(bxL - 13, byL - 13, 26, 26);
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", comparison: "arc-vs-linear" };
      }
    };
  }
});
