AVSLook.sample("N1051", {
  duration: 5.5,
  create({ root, w, h, wide, tall }) {
    const { el, clamp, lerp, ease, seg, rng } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");
    const rand = rng(1038);
    const pad = Math.round(Math.min(w, h) * 0.08);
    const fs = Math.max(13, Math.round(Math.min(w, h) * (tall ? 0.022 : 0.021)));
    const box = { x: pad, y: pad + Math.round(fs * 2.5), w: w - pad * 2, h: h - pad * 2 - Math.round(fs * 3.1) };

    function drawFrame(subtitle) {
      g.clearRect(0, 0, w, h);
      g.fillStyle = "#0D131D";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#F1F5F9";
      g.font = `700 ${Math.round(fs * 1.25)}px -apple-system, "Noto Sans SC", sans-serif`;
      g.fillText("比例刻度时间轴", pad, pad + Math.round(fs * 0.9));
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

        drawFrame("按真实年代比例排布 · 密集区自然扎堆 · 长空白画折断符号");
        const m = { l: box.x + 42, r: box.x + box.w - 42, t: box.y + 42, b: box.y + box.h - 42 };
        const pw = m.r - m.l, cy = (m.t + m.b) * 0.56;
        const k = seg(t, 0.3, 4.0, ease.io);
        // Era bands
        g.fillStyle = "rgba(37,99,235,0.14)"; g.fillRect(m.l, cy - 16, pw * 0.25, 32);
        g.fillStyle = "rgba(16,185,129,0.14)"; g.fillRect(m.l + pw * 0.36, cy - 16, pw * 0.64, 32);
        // Main axis with break symbol at 0.30
        g.strokeStyle = "#94A3B8"; g.lineWidth = 3;
        g.beginPath(); g.moveTo(m.l, cy); g.lineTo(m.l + pw * 0.28, cy); g.stroke();
        g.beginPath(); g.moveTo(m.l + pw * 0.33, cy); g.lineTo(m.l + pw * k, cy); g.stroke();
        // Double slash break
        g.strokeStyle = "#F59E0B"; g.lineWidth = 2.5;
        [0.295, 0.315].forEach(p => {
          const bx = m.l + pw * p;
          g.beginPath(); g.moveTo(bx - 6, cy + 12); g.lineTo(bx + 6, cy - 12); g.stroke();
        });
        const events = [
          { p: 0.06, yr: "1972", lbl: "原型构想", up: true },
          { p: 0.16, yr: "1979", lbl: "首版发布", up: false },
          { p: 0.44, yr: "2012", lbl: "移动爆发", up: true },
          { p: 0.54, yr: "2015", lbl: "云端协同", up: false },
          { p: 0.62, yr: "2017", lbl: "实时渲染", up: true },
          { p: 0.88, yr: "2025", lbl: "全栈融合", up: false }
        ];
        events.forEach((ev, i) => {
          if (ev.p > k + 0.05) return;
          const x = m.l + pw * ev.p;
          const dir = ev.up ? -1 : 1;
          const off = dir * (44 + (i % 2) * 26);
          g.strokeStyle = "#38BDF8"; g.lineWidth = 2;
          g.beginPath(); g.moveTo(x, cy); g.lineTo(x, cy + off); g.stroke();
          g.fillStyle = "#38BDF8"; g.beginPath(); g.arc(x, cy, 6, 0, Math.PI * 2); g.fill();
          g.fillStyle = "#F8FAFC"; g.font = `700 ${Math.round(fs * 0.76)}px monospace`;
          g.fillText(ev.yr, x - 16, cy + off + (dir < 0 ? -20 : 18));
          g.fillStyle = "#CBD5E1"; g.font = `500 ${Math.round(fs * 0.74)}px sans-serif`;
          g.fillText(ev.lbl, x - 24, cy + off + (dir < 0 ? -4 : 36));
        });
    
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", id: "W1038", seed: rand() };
      }
    };
  }
});
