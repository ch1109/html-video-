AVSLook.sample("N1049", {
  duration: 5.5,
  create({ root, w, h, wide, tall }) {
    const { el, clamp, lerp, ease, seg, rng } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");
    const rand = rng(1035);
    const pad = Math.round(Math.min(w, h) * 0.08);
    const fs = Math.max(13, Math.round(Math.min(w, h) * (tall ? 0.022 : 0.021)));
    const box = { x: pad, y: pad + Math.round(fs * 2.5), w: w - pad * 2, h: h - pad * 2 - Math.round(fs * 3.1) };

    function drawFrame(subtitle) {
      g.clearRect(0, 0, w, h);
      g.fillStyle = "#0D131D";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#F1F5F9";
      g.font = `700 ${Math.round(fs * 1.25)}px -apple-system, "Noto Sans SC", sans-serif`;
      g.fillText("矩阵热力图", pad, pad + Math.round(fs * 0.9));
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

        drawFrame("单调感知色阶矩阵 · 热点与空谷一秒定位");
        const m = { l: box.x + 68, r: box.x + box.w - 36, t: box.y + 34, b: box.y + box.h - 54 };
        const pw = m.r - m.l, ph = m.b - m.t;
        const k = seg(t, 0.3, 3.8, ease.out);
        const rows = 5, cols = 8;
        const cw = pw / cols, ch = ph / rows;
        const rMat = rng(1035);
        const dayLbl = ["周一", "周二", "周三", "周四", "周五"];
        const palette = ["#162238", "#1E3A5F", "#1D4ED8", "#0EA5E9", "#38BDF8", "#F59E0B"];
        for (let r = 0; r < rows; r++) {
          g.fillStyle = "#94A3B8"; g.font = `600 ${Math.round(fs * 0.74)}px sans-serif`;
          g.fillText(dayLbl[r], box.x + 16, m.t + (r + 0.6) * ch);
          for (let c = 0; c < cols; c++) {
            const val = clamp(rMat() * 0.65 + (c >= 3 && c <= 5 && r >= 1 && r <= 3 ? 0.38 : 0), 0, 0.99);
            const lk = clamp(k * 1.4 - ((r * cols + c) / (rows * cols)) * 0.4, 0, 1);
            if (lk <= 0) continue;
            const ci = Math.min(palette.length - 1, Math.floor(val * palette.length));
            g.fillStyle = palette[ci];
            g.beginPath();
            g.roundRect(m.l + c * cw + 3, m.t + r * ch + 3, (cw - 6) * lk, (ch - 6) * lk, 6);
            g.fill();
          }
        }
        // Color scale legend
        const ly = m.b + 18;
        g.fillStyle = "#94A3B8"; g.font = `600 ${Math.round(fs * 0.72)}px sans-serif`;
        g.fillText("低 0", m.l, ly + 14);
        palette.forEach((col, i) => {
          g.fillStyle = col; g.fillRect(m.l + 44 + i * 28, ly + 2, 24, 14);
        });
        g.fillStyle = "#FCD34D"; g.fillText("高 100", m.l + 44 + palette.length * 28 + 8, ly + 14);
    
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", id: "W1035", seed: rand() };
      }
    };
  }
});
