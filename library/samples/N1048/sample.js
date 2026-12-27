AVSLook.sample("N1048", {
  duration: 5.5,
  create({ root, w, h, wide, tall }) {
    const { el, clamp, lerp, ease, seg, rng } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");
    const rand = rng(1034);
    const pad = Math.round(Math.min(w, h) * 0.08);
    const fs = Math.max(13, Math.round(Math.min(w, h) * (tall ? 0.022 : 0.021)));
    const box = { x: pad, y: pad + Math.round(fs * 2.5), w: w - pad * 2, h: h - pad * 2 - Math.round(fs * 3.1) };

    function drawFrame(subtitle) {
      g.clearRect(0, 0, w, h);
      g.fillStyle = "#0D131D";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#F1F5F9";
      g.font = `700 ${Math.round(fs * 1.25)}px -apple-system, "Noto Sans SC", sans-serif`;
      g.fillText("分布直方图", pad, pad + Math.round(fs * 0.9));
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

        drawFrame("连续数值等宽区间紧贴无缝 · 中位数竖线锚定偏态");
        const m = { l: box.x + 56, r: box.x + box.w - 36, t: box.y + 42, b: box.y + box.h - 46 };
        const pw = m.r - m.l, ph = m.b - m.t;
        const k = seg(t, 0.3, 3.8, ease.out);
        const bins = [4, 12, 28, 52, 74, 88, 66, 44, 29, 18, 11, 6];
        const bw = pw / bins.length;
        bins.forEach((val, i) => {
          const lk = clamp(k * 1.35 - (i / bins.length) * 0.35, 0, 1);
          const bh = (val / 100) * ph * ease.out(lk);
          const x = m.l + i * bw;
          g.fillStyle = i === 5 ? "#38BDF8" : "#1D4ED8";
          g.fillRect(x, m.b - bh, bw - 1, bh);
        });
        g.strokeStyle = "#94A3B8"; g.lineWidth = 2;
        g.beginPath(); g.moveTo(m.l, m.b); g.lineTo(m.r, m.b); g.stroke();
        // Median dashed line
        if (k > 0.6) {
          const mx = m.l + pw * 0.46;
          g.save(); g.strokeStyle = "#F59E0B"; g.lineWidth = 2.5; g.setLineDash([6, 5]);
          g.beginPath(); g.moveTo(mx, m.t); g.lineTo(mx, m.b); g.stroke(); g.restore();
          g.fillStyle = "#FCD34D"; g.font = `700 ${Math.round(fs * 0.76)}px sans-serif`;
          g.fillText("中位数 46", mx + 8, m.t + 18);
        }
        [0, 25, 50, 75, 100].forEach((v, idx) => {
          g.fillStyle = "#64748B"; g.font = `500 ${Math.round(fs * 0.72)}px monospace`;
          g.fillText(String(v), m.l + (pw * idx) / 4 - 8, m.b + 24);
        });
    
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", id: "W1034", seed: rand() };
      }
    };
  }
});
