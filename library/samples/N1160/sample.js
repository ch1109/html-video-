AVSLook.sample("N1160", {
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
        g.fillStyle = "#0F172A";
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        const period = 2.5;
        const phChest = (t / period) * Math.PI * 2;
        const phLag = ((t - 0.16) / period) * Math.PI * 2;
        const phTip = ((t - 0.28) / period) * Math.PI * 2;

        const chestRise = Math.sin(phChest) * unit * 0.014;
        const headRise = Math.sin(phLag) * unit * 0.015;
        const armSway = Math.sin(phLag) * 0.055;
        const scarfSway = Math.sin(phTip) * unit * 0.022;

        const cx = wide ? w * 0.36 : w * 0.50;
        const groundY = wide ? h * 0.82 : h * 0.62;
        const H = unit * (wide ? 0.56 : 0.44);

        // Ground line
        g.strokeStyle = "rgba(148,163,184,0.32)";
        g.lineWidth = 2;
        g.beginPath(); g.moveTo(cx - H * 0.45, groundY); g.lineTo(cx + H * 0.45, groundY); g.stroke();

        // Locked feet
        g.fillStyle = "#10B981";
        g.beginPath(); g.roundRect(cx - H * 0.16, groundY - 12, H * 0.11, 12, 4); g.fill();
        g.beginPath(); g.roundRect(cx + H * 0.05, groundY - 12, H * 0.11, 12, 4); g.fill();

        // Legs (anchored at feet, knees flex subtly)
        const hipY = groundY - H * 0.44 - chestRise * 0.25;
        g.strokeStyle = "#64748B";
        g.lineWidth = Math.max(10, H * 0.045);
        g.lineCap = "round";
        g.beginPath(); g.moveTo(cx - H * 0.10, groundY - 10); g.lineTo(cx - H * 0.08, hipY); g.stroke();
        g.beginPath(); g.moveTo(cx + H * 0.10, groundY - 10); g.lineTo(cx + H * 0.08, hipY); g.stroke();

        // Breathing chest torso
        const chestY = hipY - H * 0.30 - chestRise;
        const chestW = H * 0.24 + Math.sin(phChest) * 4;
        g.fillStyle = "#38BDF8";
        g.beginPath();
        g.roundRect(cx - chestW * 0.5, chestY, chestW, H * 0.32, 18);
        g.fill();

        // Lagging arms
        g.strokeStyle = "#7DD3FC";
        g.lineWidth = Math.max(8, H * 0.036);
        for (const dir of [-1, 1]) {
          const sx = cx + dir * (chestW * 0.52);
          const sy = chestY + H * 0.06;
          const ang = Math.PI / 2 + dir * (-0.12 - armSway);
          g.beginPath();
          g.moveTo(sx, sy);
          g.lineTo(sx + Math.cos(ang) * H * 0.28, sy + Math.sin(ang) * H * 0.28);
          g.stroke();
        }

        // Lagging scarf ribbon
        g.strokeStyle = "#FB923C";
        g.lineWidth = Math.max(6, H * 0.028);
        g.beginPath();
        g.moveTo(cx - H * 0.04, chestY + 8);
        g.quadraticCurveTo(cx - H * 0.18, chestY + H * 0.12, cx - H * 0.16 + scarfSway, chestY + H * 0.24);
        g.stroke();

        // Lagging head
        const headY = chestY - H * 0.11 - headRise * 0.6;
        g.fillStyle = "#F8FAFC";
        g.beginPath(); g.arc(cx, headY, H * 0.095, 0, Math.PI * 2); g.fill();

        // Right/Bottom breathing phase telemetry
        const px = wide ? w * 0.58 : w * 0.10;
        const py = wide ? h * 0.22 : h * 0.70;
        const pw = wide ? w * 0.34 : w * 0.80;
        const ph = wide ? h * 0.54 : h * 0.22;

        g.fillStyle = "rgba(255,255,255,0.03)";
        g.strokeStyle = "rgba(255,255,255,0.12)";
        g.lineWidth = 1.5;
        g.beginPath(); g.roundRect(px, py, pw, ph, 14); g.fill(); g.stroke();

        const fs = Math.round(unit * 0.025);
        g.fillStyle = "#E2E8F0";
        g.font = `600 ${fs}px "Noto Sans SC", sans-serif`;
        g.fillText("待机呼吸循环 · 双脚锁地 · 末梢滞后 0.16s", px + 16, py + fs + 12);

        const gx = px + 18, gy = py + fs + 30, gw = pw - 36, gh = ph - fs - 48;
        for (const [lag, col] of [[0, "#38BDF8"], [0.16, "#FB923C"]]) {
          g.strokeStyle = col;
          g.lineWidth = 2.5;
          g.beginPath();
          for (let i = 0; i <= 80; i++) {
            const u = i / 80;
            const v = Math.sin(((u * 5.0 - lag) / period) * Math.PI * 2);
            const x = gx + u * gw;
            const y = gy + gh * 0.5 - v * gh * 0.36;
            if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
          }
          g.stroke();
        }
        const curX = gx + (t / 5.0) * gw;
        g.strokeStyle = "#FFFFFF";
        g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(curX, gy); g.lineTo(curX, gy + gh); g.stroke();
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", periodSec: 2.5 };
      }
    };
  }
});
