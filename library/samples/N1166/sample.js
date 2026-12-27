AVSLook.sample("N1166", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    const joints = 9;
    const widths = [0.22, 0.34, 0.36, 0.30, 0.22, 0.15, 0.10, 0.06, 0.26];

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#071824";
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        const ph = (t / 5.0) * Math.PI * 6; // 3 smooth wave cycles in 5s
        const segLen = unit * (wide ? 0.072 : 0.062);
        const headX = w * 0.5 + Math.cos((t / 5.0) * Math.PI * 2) * unit * 0.06;
        const headY = wide ? h * 0.50 : h * 0.46;

        // Subtle water rings drifting right
        g.strokeStyle = "rgba(56,189,248,0.12)";
        g.lineWidth = 1.5;
        for (let r = 0; r < 5; r++) {
          const rx = ((r * 0.22 + t * 0.14) % 1) * w;
          g.beginPath(); g.moveTo(rx, h * 0.18); g.lineTo(rx, h * 0.82); g.stroke();
        }

        // Compute 9 spine nodes with progressive phase lag & tail amplification
        const pts = [];
        for (let i = 0; i < joints; i++) {
          const u = i / (joints - 1);
          const lag = i * 0.55;
          const amp = unit * (0.018 + u * u * 0.115);
          const x = headX - (joints * 0.42 - i) * segLen;
          const y = headY + Math.sin(ph - lag) * amp;
          pts.push({ x, y, r: unit * 0.11 * widths[i] });
        }

        // Draw organic koi body envelope
        for (let i = 0; i < joints - 1; i++) {
          const a = pts[i], b = pts[i + 1];
          const dx = b.x - a.x, dy = b.y - a.y;
          const len = Math.hypot(dx, dy) || 1;
          const nx = -dy / len, ny = dx / len;
          g.fillStyle = i % 3 === 1 ? "#F97316" : i === joints - 2 ? "rgba(251,146,60,0.68)" : "#F8FAFC";
          g.beginPath();
          g.moveTo(a.x + nx * a.r, a.y + ny * a.r);
          g.lineTo(b.x + nx * b.r, b.y + ny * b.r);
          g.lineTo(b.x - nx * b.r, b.y - ny * b.r);
          g.lineTo(a.x - nx * a.r, a.y - ny * a.r);
          g.closePath();
          g.fill();
        }

        // Head cap
        g.fillStyle = "#F97316";
        g.beginPath(); g.arc(pts[0].x, pts[0].y, pts[0].r, 0, Math.PI * 2); g.fill();

        // Spine & phase-lag nodes overlay
        g.strokeStyle = "#38BDF8";
        g.lineWidth = 2.5;
        g.beginPath();
        pts.forEach((p, i) => { if (i === 0) g.moveTo(p.x, p.y); else g.lineTo(p.x, p.y); });
        g.stroke();

        pts.forEach((p, i) => {
          g.fillStyle = i === 0 ? "#FDE047" : "#38BDF8";
          g.beginPath(); g.arc(p.x, p.y, 4.5, 0, Math.PI * 2); g.fill();
        });

        const fs = Math.round(unit * 0.026);
        g.fillStyle = "#E2E8F0";
        g.font = `600 ${fs}px "Noto Sans SC", sans-serif`;
        g.textAlign = "left";
        g.fillText("错拍波浪拖尾 · 9 节点逐节滞后 0.55 rad · 连续 S 波", w * 0.07, h * 0.10);
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", chainNodes: joints };
      }
    };
  }
});
