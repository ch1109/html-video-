AVSLook.sample("N1168", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, rng, seg, ease } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    const rand = rng(1355);
    const cols = 5, rows = 3;
    const crowd = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const dist = Math.hypot(c * 0.9, (r - 1) * 0.65);
        crowd.push({
          r, c,
          delay: 0.85 + dist * 0.14 + rand() * 0.08,
          amp: 0.72 + rand() * 0.45,
          dur: 0.32 + rand() * 0.16,
          col: ["#38BDF8", "#818CF8", "#34D399", "#FBBF24", "#FB923C"][(r * cols + c) % 5]
        });
      }
    }

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#0B101C";
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        const srcX = w * 0.10, srcY = h * 0.50;

        // Expanding sound pulse from left at t=0.75s
        if (t >= 0.75) {
          const dt = t - 0.75;
          for (let k = 0; k < 3; k++) {
            const rad = (dt - k * 0.14) * w * 0.55;
            if (rad > 0 && rad < w * 1.1) {
              g.strokeStyle = `rgba(251,191,36,${Math.max(0, 0.55 - rad / (w * 1.1))})`;
              g.lineWidth = 2.5;
              g.beginPath(); g.arc(srcX, srcY, rad, 0, Math.PI * 2); g.stroke();
            }
          }
        }
        g.fillStyle = t >= 0.75 && t <= 1.25 ? "#FBBF24" : "#475569";
        g.beginPath(); g.arc(srcX, srcY, 12, 0, Math.PI * 2); g.fill();

        // 15 crowd figures turning & reacting with staggered distance delays
        const gx0 = w * 0.24, gw = w * 0.68;
        const gy0 = h * 0.26, gh = h * 0.56;
        const figS = unit * (wide ? 0.055 : 0.046);

        for (const p of crowd) {
          const x = gx0 + (p.c / (cols - 1)) * gw;
          const y = gy0 + (p.r / (rows - 1)) * gh;
          const react = seg(t, p.delay, p.delay + p.dur, ease.out);
          const settle = seg(t, p.delay + 1.9, p.delay + 2.5, ease.io);
          const k = react * (1 - settle * 0.65);

          // Body
          g.fillStyle = k > 0.1 ? p.col : "#334155";
          g.beginPath();
          g.roundRect(x - figS * 0.42, y - figS * 0.2, figS * 0.84, figS * 0.95, 10);
          g.fill();

          // Head turning left toward sound source + slight pop up
          const headX = x - k * figS * 0.18;
          const headY = y - figS * 0.55 - k * figS * 0.16 * p.amp;
          g.fillStyle = "#F8FAFC";
          g.beginPath(); g.arc(headX, headY, figS * 0.32, 0, Math.PI * 2); g.fill();
          // Eye looking left when triggered
          g.fillStyle = "#0F172A";
          g.beginPath(); g.arc(headX - k * figS * 0.14, headY, 3.2, 0, Math.PI * 2); g.fill();

          // Raised arm with individual amplitude
          g.strokeStyle = k > 0.1 ? p.col : "#475569";
          g.lineWidth = Math.max(4, figS * 0.16);
          g.lineCap = "round";
          const armAng = 1.2 - k * 2.1 * p.amp;
          g.beginPath();
          g.moveTo(x - figS * 0.36, y);
          g.lineTo(x - figS * 0.36 - Math.cos(armAng) * figS * 0.62, y + Math.sin(armAng) * figS * 0.62);
          g.stroke();

          // Delay ms badge
          g.fillStyle = "rgba(203,213,225,0.68)";
          g.font = `500 ${Math.round(unit * 0.017)}px monospace`;
          g.textAlign = "center";
          g.fillText(`+${Math.round((p.delay - 0.75) * 1000)}ms`, x, y + figS * 1.15);
        }

        const fs = Math.round(unit * 0.026);
        g.fillStyle = "#F8FAFC";
        g.font = `600 ${fs}px "Noto Sans SC", sans-serif`;
        g.textAlign = "left";
        g.fillText("群体波浪错峰响应 · 按距声源远近依次转头举手", w * 0.08, h * 0.10);
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", crowdCount: crowd.length };
      }
    };
  }
});
