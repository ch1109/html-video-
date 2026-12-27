AVSLook.sample("N1046", {
  duration: 5.5,
  create({ root, w, h, wide, tall }) {
    const { el, clamp, lerp, ease, seg, rng } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");
    const rand = rng(1032);
    const pad = Math.round(Math.min(w, h) * 0.08);
    const fs = Math.max(13, Math.round(Math.min(w, h) * (tall ? 0.022 : 0.021)));
    const box = { x: pad, y: pad + Math.round(fs * 2.5), w: w - pad * 2, h: h - pad * 2 - Math.round(fs * 3.1) };

    function drawFrame(subtitle) {
      g.clearRect(0, 0, w, h);
      g.fillStyle = "#0D131D";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#F1F5F9";
      g.font = `700 ${Math.round(fs * 1.25)}px -apple-system, "Noto Sans SC", sans-serif`;
      g.fillText("哑铃前后差值图", pad, pad + Math.round(fs * 0.9));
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

        drawFrame("同轴双点差值 · 删去粗柱直击净增减跨度");
        const m = { l: box.x + 120, r: box.x + box.w - 48, t: box.y + 42, b: box.y + box.h - 44 };
        const pw = m.r - m.l, ph = m.b - m.t;
        const k = seg(t, 0.3, 4.0, ease.io);
        const rows = [
          { name: "华东区", a: 32, b: 86 },
          { name: "华南区", a: 45, b: 79 },
          { name: "西南区", a: 28, b: 56 },
          { name: "华北区", a: 52, b: 64 },
          { name: "东北区", a: 49, b: 41 }
        ];
        const mapX = (v) => m.l + ((v - 20) / 80) * pw;
        [20, 40, 60, 80, 100].forEach(v => {
          const x = mapX(v);
          g.strokeStyle = "#1E293B"; g.lineWidth = 1;
          g.beginPath(); g.moveTo(x, m.t); g.lineTo(x, m.b); g.stroke();
          g.fillStyle = "#64748B"; g.font = `500 ${Math.round(fs * 0.72)}px monospace`;
          g.fillText(v + "%", x - 12, m.b + 24);
        });
        rows.forEach((r, i) => {
          const y = m.t + ((i + 0.5) * ph) / rows.length;
          const lk = clamp(k * 1.4 - i * 0.1, 0, 1);
          g.fillStyle = "#E2E8F0"; g.font = `600 ${Math.round(fs * 0.8)}px sans-serif`;
          g.fillText(r.name, box.x + 22, y + 5);
          const x1 = mapX(r.a);
          const x2 = lerp(x1, mapX(r.b), ease.out(lk));
          const pos = r.b >= r.a;
          g.strokeStyle = pos ? "#38BDF8" : "#F43F5E"; g.lineWidth = 4;
          g.beginPath(); g.moveTo(x1, y); g.lineTo(x2, y); g.stroke();
          g.fillStyle = "#94A3B8"; g.beginPath(); g.arc(x1, y, 7, 0, Math.PI * 2); g.fill();
          g.fillStyle = pos ? "#10B981" : "#F43F5E"; g.beginPath(); g.arc(x2, y, 8, 0, Math.PI * 2); g.fill();
          if (lk > 0.85) {
            const diff = r.b - r.a;
            g.fillStyle = pos ? "#6EE7B7" : "#FDA4AF"; g.font = `700 ${Math.round(fs * 0.74)}px monospace`;
            g.fillText((diff > 0 ? "+" : "") + diff, Math.max(x1, x2) + 12, y + 4);
          }
        });
    
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", id: "W1032", seed: rand() };
      }
    };
  }
});
