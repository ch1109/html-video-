AVSLook.sample("N1131", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, clamp } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#121318";
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        const cycle = (t % 2.5) / 2.5;
        const stepsN = 8;
        const stepped = Math.floor(cycle * stepsN) / stepsN;
        const smooth = cycle;

        // Dial center
        const cx = wide ? w * 0.28 : w * 0.5;
        const cy = wide ? h * 0.52 : h * 0.30;
        const R = unit * (wide ? 0.28 : 0.22);

        // Dial ticks
        g.strokeStyle = "rgba(255,255,255,0.14)";
        g.lineWidth = 2;
        g.beginPath();
        g.arc(cx, cy, R, 0, Math.PI * 2);
        g.stroke();

        for (let i = 0; i < stepsN; i++) {
          const a = -Math.PI / 2 + (i / stepsN) * Math.PI * 2;
          const active = i === Math.floor(cycle * stepsN);
          g.strokeStyle = active ? "#FACC15" : "rgba(255,255,255,0.35)";
          g.lineWidth = active ? 5 : 2;
          g.beginPath();
          g.moveTo(cx + Math.cos(a) * R * 0.82, cy + Math.sin(a) * R * 0.82);
          g.lineTo(cx + Math.cos(a) * R * 0.98, cy + Math.sin(a) * R * 0.98);
          g.stroke();
        }

        // Smooth ghost hand
        const aSmooth = -Math.PI / 2 + smooth * Math.PI * 2;
        g.strokeStyle = "rgba(148,163,184,0.35)";
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(cx, cy);
        g.lineTo(cx + Math.cos(aSmooth) * R * 0.72, cy + Math.sin(aSmooth) * R * 0.72);
        g.stroke();

        // Stepped crisp hand
        const aStep = -Math.PI / 2 + stepped * Math.PI * 2;
        g.strokeStyle = "#FACC15";
        g.lineWidth = 6;
        g.lineCap = "square";
        g.beginPath();
        g.moveTo(cx, cy);
        g.lineTo(cx + Math.cos(aStep) * R * 0.78, cy + Math.sin(aStep) * R * 0.78);
        g.stroke();
        g.fillStyle = "#FACC15";
        g.beginPath(); g.arc(cx, cy, 8, 0, Math.PI * 2); g.fill();

        // Staircase graph
        const gx = wide ? w * 0.54 : w * 0.10;
        const gy = wide ? h * 0.22 : h * 0.58;
        const gw = wide ? w * 0.38 : w * 0.80;
        const gh = wide ? h * 0.56 : h * 0.30;

        g.fillStyle = "rgba(255,255,255,0.03)";
        g.strokeStyle = "rgba(255,255,255,0.14)";
        g.lineWidth = 1.5;
        g.strokeRect(gx, gy, gw, gh);
        g.fillRect(gx, gy, gw, gh);

        // Linear dashed reference
        g.save();
        g.setLineDash([6, 6]);
        g.strokeStyle = "rgba(148,163,184,0.45)";
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(gx, gy + gh);
        g.lineTo(gx + gw, gy);
        g.stroke();
        g.restore();

        // Right-angle staircase
        g.strokeStyle = "#FACC15";
        g.lineWidth = 3.5;
        g.beginPath();
        for (let i = 0; i < stepsN; i++) {
          const x0 = gx + (i / stepsN) * gw;
          const x1 = gx + ((i + 1) / stepsN) * gw;
          const yv = gy + gh - (i / stepsN) * gh;
          if (i === 0) g.moveTo(x0, yv); else g.lineTo(x0, yv);
          g.lineTo(x1, yv);
        }
        g.stroke();

        // Current markers
        const hx = gx + cycle * gw;
        const hy = gy + gh - stepped * gh;
        g.strokeStyle = "rgba(255,255,255,0.5)";
        g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(hx, gy); g.lineTo(hx, gy + gh); g.stroke();
        g.fillStyle = "#FACC15";
        g.fillRect(hx - 6, hy - 6, 12, 12);

        const fs = Math.round(unit * 0.028);
        g.fillStyle = "#F8FAFC";
        g.font = `600 ${fs}px "Noto Sans SC", sans-serif`;
        g.fillText(`阶跃步进：${Math.floor(cycle * stepsN) + 1} / ${stepsN} 格（无补间）`, gx, gy - 16);
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", steps: 8 };
      }
    };
  }
});
