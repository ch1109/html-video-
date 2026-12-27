AVSLook.sample("N1045", {
  duration: 5.5,
  create({ root, w, h, wide, tall }) {
    const { el, clamp, lerp, ease, seg, rng } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");
    const rand = rng(980);
    const pad = Math.round(Math.min(w, h) * 0.08);
    const fs = Math.max(13, Math.round(Math.min(w, h) * (tall ? 0.022 : 0.021)));
    const box = { x: pad, y: pad + Math.round(fs * 2.5), w: w - pad * 2, h: h - pad * 2 - Math.round(fs * 3.1) };

    function drawFrame(subtitle) {
      g.clearRect(0, 0, w, h);
      g.fillStyle = "#0D131D";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#F1F5F9";
      g.font = `700 ${Math.round(fs * 1.25)}px -apple-system, "Noto Sans SC", sans-serif`;
      g.fillText("散点关联图", pad, pad + Math.round(fs * 0.9));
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

        drawFrame("双连续数值轴 · 聚类与离群点高亮 · 相关非因果标注");
        const m = { l: box.x + 64, r: box.x + box.w - 40, t: box.y + 36, b: box.y + box.h - 48 };
        const pw = m.r - m.l, ph = m.b - m.t;
        const k = seg(t, 0.3, 3.8, ease.out);
        g.strokeStyle = "#1E293B"; g.lineWidth = 1;
        for (let i = 0; i <= 4; i++) {
          const y = m.t + (ph * i) / 4;
          g.beginPath(); g.moveTo(m.l, y); g.lineTo(m.r, y); g.stroke();
          const x = m.l + (pw * i) / 4;
          g.beginPath(); g.moveTo(x, m.t); g.lineTo(x, m.b); g.stroke();
        }
        const rLocal = rng(980);
        const pts = [];
        for (let i = 0; i < 36; i++) {
          const x = 0.08 + rLocal() * 0.82;
          const y = clamp(0.12 + x * 0.72 + (rLocal() - 0.5) * 0.24, 0.06, 0.94);
          pts.push({ x, y, out: false });
        }
        pts.push({ x: 0.22, y: 0.88, out: true });
        pts.push({ x: 0.86, y: 0.20, out: true });

        // Regression reference dashed line
        if (k > 0.4) {
          g.save();
          g.strokeStyle = "rgba(148,163,184,0.45)"; g.setLineDash([6, 6]); g.lineWidth = 2;
          g.beginPath();
          g.moveTo(m.l + pw * 0.06, m.b - ph * 0.16);
          g.lineTo(m.l + pw * 0.92, m.b - ph * 0.78);
          g.stroke();
          g.restore();
        }
        pts.forEach((p, idx) => {
          const lk = clamp(k * 1.4 - (idx / pts.length) * 0.4, 0, 1);
          if (lk <= 0) return;
          const px = m.l + p.x * pw, py = m.b - p.y * ph;
          g.fillStyle = p.out ? "#F43F5E" : "#38BDF8";
          g.beginPath();
          g.arc(px, py, (p.out ? 9 : 6) * ease.out(lk), 0, Math.PI * 2);
          g.fill();
          if (p.out && lk > 0.7) {
            g.strokeStyle = "#FDA4AF"; g.lineWidth = 2;
            g.beginPath(); g.arc(px, py, 14, 0, Math.PI * 2); g.stroke();
          }
        });
        g.fillStyle = "#94A3B8"; g.font = `600 ${Math.round(fs * 0.74)}px sans-serif`;
        g.fillText("提示：点群呈正相关，相关不等同因果", m.l + 12, m.t + 22);
    
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", id: "W0980", seed: rand() };
      }
    };
  }
});
