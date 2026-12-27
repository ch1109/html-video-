AVSLook.sample("N1172", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, seg, ease } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#0C1220";
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        // 4 independent blend-shape weights [0..1]
        const wSmile = seg(t, 0.3, 1.3, ease.io) * (1 - seg(t, 4.1, 4.8, ease.io));
        const wBrowL = seg(t, 1.4, 2.3, ease.io) * (1 - seg(t, 4.0, 4.7, ease.io));
        const wBrowR = seg(t, 1.6, 2.5, ease.io) * (1 - seg(t, 3.8, 4.6, ease.io)) * 0.72; // intentional asymmetry
        const wSquint = seg(t, 2.2, 3.2, ease.io) * (1 - seg(t, 4.1, 4.8, ease.io)) * 0.65;

        const hx = wide ? w * 0.34 : w * 0.50;
        const hy = wide ? h * 0.50 : h * 0.32;
        const hr = unit * (wide ? 0.24 : 0.19);

        // Face base
        g.fillStyle = "#1E293B";
        g.strokeStyle = "#475569";
        g.lineWidth = 3;
        g.beginPath(); g.ellipse(hx, hy, hr * 0.88, hr, 0, 0, Math.PI * 2); g.fill(); g.stroke();

        // Brows with independent left raise & right furrow
        g.strokeStyle = "#E2E8F0";
        g.lineWidth = Math.max(5, hr * 0.065);
        g.lineCap = "round";
        // Left brow raised
        g.beginPath();
        g.moveTo(hx - hr * 0.52, hy - hr * 0.36 - wBrowL * 14);
        g.quadraticCurveTo(hx - hr * 0.32, hy - hr * 0.44 - wBrowL * 24, hx - hr * 0.12, hy - hr * 0.36 - wBrowL * 10);
        g.stroke();
        // Right brow subtly furrowed inward
        g.beginPath();
        g.moveTo(hx + hr * 0.12, hy - hr * 0.36 + wBrowR * 16);
        g.quadraticCurveTo(hx + hr * 0.32, hy - hr * 0.42 + wBrowR * 4, hx + hr * 0.52, hy - hr * 0.36 - wBrowR * 6);
        g.stroke();

        // Eyes with lower cheek squint
        for (const dir of [-1, 1]) {
          const ex = hx + dir * hr * 0.32;
          const ey = hy - hr * 0.12;
          const eh = hr * 0.13 * (1 - wSquint * 0.48);
          g.fillStyle = "#F8FAFC";
          g.beginPath(); g.ellipse(ex, ey, hr * 0.15, eh, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = "#0F172A";
          g.beginPath(); g.arc(ex, ey, Math.min(eh * 0.72, hr * 0.08), 0, Math.PI * 2); g.fill();
        }

        // Asymmetric blend-shape mouth curve
        const my = hy + hr * 0.36;
        const cornerL = my - wSmile * 22;
        const cornerR = my - wSmile * 13 + wBrowR * 8; // subtle smirk asymmetry
        g.strokeStyle = "#FB7185";
        g.lineWidth = Math.max(5, hr * 0.06);
        g.beginPath();
        g.moveTo(hx - hr * 0.32, cornerL);
        g.quadraticCurveTo(hx, my + wSmile * 18, hx + hr * 0.32, cornerR);
        g.stroke();

        // Blend-shape sliders panel
        const px = wide ? w * 0.60 : w * 0.10;
        const py = wide ? h * 0.20 : h * 0.60;
        const pw = wide ? w * 0.33 : w * 0.80;
        const ph = wide ? h * 0.60 : h * 0.30;

        g.fillStyle = "rgba(255,255,255,0.03)";
        g.strokeStyle = "rgba(255,255,255,0.12)";
        g.lineWidth = 1.5;
        g.beginPath(); g.roundRect(px, py, pw, ph, 14); g.fill(); g.stroke();

        const fs = Math.round(unit * 0.024);
        g.fillStyle = "#E2E8F0";
        g.font = `600 ${fs}px "Noto Sans SC", sans-serif`;
        g.textAlign = "left";
        g.fillText("形态键权重混合（含非对称差）", px + 18, py + fs + 12);

        const sliders = [
          ["嘴角上扬 Smile", wSmile, "#FB7185"],
          ["左眉微挑 BrowL", wBrowL, "#38BDF8"],
          ["右眉轻蹙 BrowR", wBrowR, "#FBBF24"],
          ["眼颊微眯 Squint", wSquint, "#34D399"]
        ];
        const rowH = (ph - fs - 40) / sliders.length;
        sliders.forEach(([name, val, col], idx) => {
          const sy = py + fs + 30 + idx * rowH;
          g.fillStyle = "#CBD5E1";
          g.font = `500 ${Math.round(fs * 0.84)}px "Noto Sans SC", sans-serif`;
          g.fillText(`${name}  ${Math.round(val * 100)}%`, px + 18, sy + 12);
          const bx = px + 18, bw = pw - 36, by = sy + 22;
          g.fillStyle = "rgba(148,163,184,0.22)";
          g.beginPath(); g.roundRect(bx, by, bw, 10, 5); g.fill();
          g.fillStyle = col;
          g.beginPath(); g.roundRect(bx, by, Math.max(4, bw * val), 10, 5); g.fill();
        });
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", blendShapes: 4 };
      }
    };
  }
});
