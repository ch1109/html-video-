AVSLook.sample("N1047", {
  duration: 5.5,
  create({ root, w, h, wide, tall }) {
    const { el, clamp, lerp, ease, seg, rng } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");
    const rand = rng(1033);
    const pad = Math.round(Math.min(w, h) * 0.08);
    const fs = Math.max(13, Math.round(Math.min(w, h) * (tall ? 0.022 : 0.021)));
    const box = { x: pad, y: pad + Math.round(fs * 2.5), w: w - pad * 2, h: h - pad * 2 - Math.round(fs * 3.1) };

    function drawFrame(subtitle) {
      g.clearRect(0, 0, w, h);
      g.fillStyle = "#0D131D";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#F1F5F9";
      g.font = `700 ${Math.round(fs * 1.25)}px -apple-system, "Noto Sans SC", sans-serif`;
      g.fillText("面积堆叠趋势图", pad, pad + Math.round(fs * 0.9));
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

        drawFrame("零基线起算 · 底层稳项贴零 · 顶缘即总量之和");
        const m = { l: box.x + 56, r: box.x + box.w - 92, t: box.y + 38, b: box.y + box.h - 44 };
        const pw = m.r - m.l, ph = m.b - m.t;
        const k = seg(t, 0.3, 4.0, ease.io);
        const layers = [
          { name: "订阅", col: "#2563EB", vals: [26, 28, 30, 32, 34, 36, 38] },
          { name: "授权", col: "#0EA5E9", vals: [14, 16, 18, 20, 22, 24, 25] },
          { name: "定制", col: "#10B981", vals: [10, 12, 11, 15, 18, 22, 26] }
        ];
        const n = 7;
        const cum = [];
        for (let l = 0; l < layers.length; l++) {
          cum.push(layers[l].vals.map((v, i) => v + (l > 0 ? cum[l - 1][i] : 0)));
        }
        const mapX = (i) => m.l + (i / (n - 1)) * pw;
        const mapY = (v) => m.b - (v / 100) * ph;
        g.save();
        g.beginPath(); g.rect(m.l, m.t, pw * k, ph); g.clip();
        for (let l = layers.length - 1; l >= 0; l--) {
          g.beginPath();
          for (let i = 0; i < n; i++) {
            const x = mapX(i), y = mapY(cum[l][i]);
            if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
          }
          for (let i = n - 1; i >= 0; i--) {
            const x = mapX(i), y = mapY(l > 0 ? cum[l - 1][i] : 0);
            g.lineTo(x, y);
          }
          g.closePath();
          g.fillStyle = layers[l].col;
          g.fill();
        }
        g.restore();
        // Zero baseline
        g.strokeStyle = "#94A3B8"; g.lineWidth = 2;
        g.beginPath(); g.moveTo(m.l, m.b); g.lineTo(m.r, m.b); g.stroke();
        g.fillStyle = "#94A3B8"; g.font = `600 ${Math.round(fs * 0.72)}px monospace`;
        g.fillText("0", m.l - 22, m.b + 4);
        if (k > 0.85) {
          layers.forEach((ly, l) => {
            const top = cum[l][n - 1], bot = l > 0 ? cum[l - 1][n - 1] : 0;
            g.fillStyle = ly.col; g.font = `700 ${Math.round(fs * 0.78)}px sans-serif`;
            g.fillText(ly.name, m.r + 10, mapY((top + bot) * 0.5) + 5);
          });
        }
    
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", id: "W1033", seed: rand() };
      }
    };
  }
});
