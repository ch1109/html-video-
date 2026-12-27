AVSLook.sample("N1044", {
  duration: 5.5,
  create({ root, w, h, wide, tall }) {
    const { el, clamp, lerp, ease, seg, rng } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");
    const rand = rng(978);
    const pad = Math.round(Math.min(w, h) * 0.08);
    const fs = Math.max(13, Math.round(Math.min(w, h) * (tall ? 0.022 : 0.021)));
    const box = { x: pad, y: pad + Math.round(fs * 2.5), w: w - pad * 2, h: h - pad * 2 - Math.round(fs * 3.1) };

    function drawFrame(subtitle) {
      g.clearRect(0, 0, w, h);
      g.fillStyle = "#0D131D";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#F1F5F9";
      g.font = `700 ${Math.round(fs * 1.25)}px -apple-system, "Noto Sans SC", sans-serif`;
      g.fillText("折线趋势图", pad, pad + Math.round(fs * 0.9));
      g.fillStyle = "#94A3B8";
      g.font = `500 ${Math.round(fs * 0.82)}px -apple-system, "Noto Sans SC", sans-serif`;
      g.fillText(subtitle, pad, pad + Math.round(fs * 1.95));
      g.fillStyle = "#131C2B";
      g.strokeStyle = "#243247";
      g.lineWidth = 1.5;
      g.beginPath();
      g.roundRect(box.x, box.y, box.w, box.h, 14);
      g.fill(); g.stroke();
    }

    return {
      duration: 5.5,
      seek(t) {

        drawFrame("真实时间跨度横轴 · 缺测自动断开 · 线尾直标");
        const m = { l: box.x + 62, r: box.x + box.w - 92, t: box.y + 38, b: box.y + box.h - 48 };
        const pw = m.r - m.l, ph = m.b - m.t;
        const k = seg(t, 0.3, 4.2, ease.io);
        // Grid
        g.strokeStyle = "#1E293B"; g.lineWidth = 1;
        for (let i = 0; i <= 4; i++) {
          const y = m.t + (ph * i) / 4;
          g.beginPath(); g.moveTo(m.l, y); g.lineTo(m.r, y); g.stroke();
          g.fillStyle = "#64748B"; g.font = `500 ${Math.round(fs * 0.72)}px monospace`;
          g.fillText(String(100 - i * 25), m.l - 38, y + 4);
        }
        // Non-uniform time x (months: 0, 1, 2, 4, 5, 8, 9, 10) with missing gap at 5->8
        const s1 = [[0, 28], [1, 42], [2, 39], [4, 66], [5, 71], null, [8, 62], [9, 82], [10, 91]];
        const s2 = [[0, 18], [1, 22], [2, 31], [4, 34], [5, 48], [8, 52], [9, 58], [10, 61]];
        const mapX = (xv) => m.l + (xv / 10) * pw;
        const mapY = (yv) => m.b - (yv / 100) * ph;
        [0, 2, 4, 6, 8, 10].forEach(xm => {
          const x = mapX(xm);
          g.fillStyle = "#64748B"; g.font = `500 ${Math.round(fs * 0.72)}px monospace`;
          g.fillText(`M${xm + 1}`, x - 10, m.b + 24);
        });
        // Missing gap zone highlight
        g.fillStyle = "rgba(245,158,11,0.08)";
        g.fillRect(mapX(5), m.t, mapX(8) - mapX(5), ph);
        g.fillStyle = "#F59E0B"; g.font = `600 ${Math.round(fs * 0.7)}px sans-serif`;
        g.fillText("缺测断开区", mapX(5.4), m.t + 20);

        const drawSeries = (pts, col, name) => {
          g.save();
          g.beginPath(); g.rect(m.l - 8, m.t - 12, (pw + 16) * k, ph + 24); g.clip();
          g.strokeStyle = col; g.lineWidth = 3.5; g.lineJoin = "round";
          g.beginPath();
          let started = false;
          for (const p of pts) {
            if (!p) { started = false; continue; }
            const px = mapX(p[0]), py = mapY(p[1]);
            if (!started) { g.moveTo(px, py); started = true; } else g.lineTo(px, py);
          }
          g.stroke();
          for (const p of pts) {
            if (!p) continue;
            g.fillStyle = col; g.beginPath(); g.arc(mapX(p[0]), mapY(p[1]), 5, 0, Math.PI * 2); g.fill();
          }
          g.restore();
          const last = pts[pts.length - 1];
          if (k > 0.9) {
            g.fillStyle = col; g.font = `700 ${Math.round(fs * 0.78)}px sans-serif`;
            g.fillText(name, mapX(last[0]) + 10, mapY(last[1]) + 5);
          }
        };
        drawSeries(s1, "#38BDF8", "核心指标");
        drawSeries(s2, "#10B981", "基线均值");
    
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", id: "W0978", seed: rand() };
      }
    };
  }
});
