AVSLook.sample("N1171", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    const visemes = [
      { code: "REST", label: "静止", w: 0.72, h: 0.05, round: 0, teeth: false },
      { code: "MBP", label: "双唇闭", w: 0.78, h: 0.02, round: 0, teeth: false },
      { code: "AA", label: "宽开 A", w: 0.76, h: 0.62, round: 0.3, teeth: true },
      { code: "OO", label: "圆唇 O", w: 0.38, h: 0.44, round: 1.0, teeth: false },
      { code: "EE", label: "展唇 E", w: 0.94, h: 0.28, round: 0.1, teeth: true },
      { code: "FV", label: "齿唇 F/V", w: 0.74, h: 0.18, round: 0.1, teeth: true },
      { code: "UU", label: "撮口 U", w: 0.28, h: 0.28, round: 1.0, teeth: false },
      { code: "LL", label: "舌抬 L", w: 0.68, h: 0.42, round: 0.2, teeth: true }
    ];

    // Dialogue phoneme sequence across 5.0s
    const script = [
      [0.0, 0], [0.35, 1], [0.55, 2], [0.95, 5], [1.20, 4], [1.60, 3],
      [2.05, 1], [2.25, 7], [2.65, 2], [3.05, 6], [3.45, 5], [3.75, 4],
      [4.15, 1], [4.40, 0]
    ];

    function activeViseme(t) {
      let cur = 0;
      for (const [ts, vi] of script) {
        if (t >= ts) cur = vi;
      }
      return cur;
    }

    function drawMouth(cx, cy, s, v) {
      const mw = s * v.w;
      const mh = Math.max(3, s * v.h);
      g.fillStyle = "#7F1D1D";
      g.strokeStyle = "#F43F5E";
      g.lineWidth = Math.max(3, s * 0.06);
      g.beginPath();
      if (v.round > 0.7) {
        g.ellipse(cx, cy, mw * 0.5, mh * 0.55, 0, 0, Math.PI * 2);
      } else {
        g.roundRect(cx - mw * 0.5, cy - mh * 0.5, mw, mh, mh * 0.45);
      }
      g.fill();
      g.stroke();
      if (v.teeth && mh > 8) {
        g.fillStyle = "#F8FAFC";
        g.fillRect(cx - mw * 0.36, cy - mh * 0.46, mw * 0.72, Math.min(8, mh * 0.32));
      }
    }

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#0F1420";
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        const vi = activeViseme(t);
        const v = visemes[vi];

        // Character head on left/top
        const hx = wide ? w * 0.28 : w * 0.50;
        const hy = wide ? h * 0.50 : h * 0.30;
        const hr = unit * (wide ? 0.24 : 0.18);
        const jawDrop = v.h * hr * 0.18;

        g.fillStyle = "#1E293B";
        g.strokeStyle = "#475569";
        g.lineWidth = 3;
        g.beginPath();
        g.ellipse(hx, hy + jawDrop * 0.4, hr * 0.88, hr + jawDrop * 0.4, 0, 0, Math.PI * 2);
        g.fill();
        g.stroke();

        // Eyes
        g.fillStyle = "#E2E8F0";
        g.beginPath(); g.arc(hx - hr * 0.32, hy - hr * 0.22, hr * 0.09, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.arc(hx + hr * 0.32, hy - hr * 0.22, hr * 0.09, 0, Math.PI * 2); g.fill();

        // Active mouth
        drawMouth(hx, hy + hr * 0.34 + jawDrop * 0.5, hr * 0.65, v);

        // 8-Viseme chart on right/bottom
        const gx = wide ? w * 0.54 : w * 0.08;
        const gy = wide ? h * 0.18 : h * 0.55;
        const gw = wide ? w * 0.40 : w * 0.84;
        const gh = wide ? h * 0.66 : h * 0.36;
        const cols = wide ? 2 : 4;
        const rows = wide ? 4 : 2;
        const gap = 12;
        const cw = (gw - gap * (cols - 1)) / cols;
        const ch = (gh - gap * (rows - 1)) / rows;

        visemes.forEach((item, idx) => {
          const r = Math.floor(idx / cols), c = idx % cols;
          const x = gx + c * (cw + gap), y = gy + r * (ch + gap);
          const on = idx === vi;
          g.fillStyle = on ? "rgba(56,189,248,0.16)" : "rgba(255,255,255,0.03)";
          g.strokeStyle = on ? "#38BDF8" : "rgba(148,163,184,0.22)";
          g.lineWidth = on ? 3 : 1.5;
          g.beginPath(); g.roundRect(x, y, cw, ch, 12); g.fill(); g.stroke();

          drawMouth(x + cw * 0.5, y + ch * 0.44, Math.min(cw, ch) * 0.55, item);

          g.fillStyle = on ? "#38BDF8" : "#94A3B8";
          g.font = `600 ${Math.round(unit * 0.020)}px monospace`;
          g.textAlign = "center";
          g.fillText(`${item.code} ${item.label}`, x + cw * 0.5, y + ch - 10);
        });

        const fs = Math.round(unit * 0.026);
        g.fillStyle = "#F8FAFC";
        g.font = `600 ${fs}px "Noto Sans SC", sans-serif`;
        g.textAlign = "left";
        g.fillText(`音素嘴形库映射 · 当前命中 [${v.code}] ${v.label}`, wide ? w * 0.08 : gx, h * 0.09);
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", visemeCount: visemes.length };
      }
    };
  }
});
