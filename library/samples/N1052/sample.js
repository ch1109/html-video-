AVSLook.sample("N1052", {
  duration: 5.5,
  create({ root, w, h, wide, tall }) {
    const { el, clamp, lerp, ease, seg, rng } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");
    const rand = rng(1039);
    const pad = Math.round(Math.min(w, h) * 0.08);
    const fs = Math.max(13, Math.round(Math.min(w, h) * (tall ? 0.022 : 0.021)));
    const box = { x: pad, y: pad + Math.round(fs * 2.5), w: w - pad * 2, h: h - pad * 2 - Math.round(fs * 3.1) };

    function drawFrame(subtitle) {
      g.clearRect(0, 0, w, h);
      g.fillStyle = "#0D131D";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#F1F5F9";
      g.font = `700 ${Math.round(fs * 1.25)}px -apple-system, "Noto Sans SC", sans-serif`;
      g.fillText("简化拓扑路线图", pad, pad + Math.round(fs * 0.9));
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

        drawFrame("横竖与 45° 简化折线 · 专色区分 · 双环换乘枢纽");
        const m = { l: box.x + 36, r: box.x + box.w - 36, t: box.y + 36, b: box.y + box.h - 36 };
        const pw = m.r - m.l, ph = m.b - m.t;
        const k = seg(t, 0.3, 4.0, ease.io);
        const P = (rx, ry) => [m.l + pw * rx, m.t + ph * ry];
        const line1 = [P(0.08, 0.25), P(0.45, 0.25), P(0.62, 0.48), P(0.90, 0.48)];
        const line2 = [P(0.12, 0.78), P(0.38, 0.78), P(0.62, 0.48), P(0.78, 0.22)];
        const drawLine = (pts, col) => {
          g.save();
          g.beginPath(); g.rect(m.l, m.t, pw * k, ph); g.clip();
          g.strokeStyle = col; g.lineWidth = 8; g.lineCap = "round"; g.lineJoin = "round";
          g.beginPath();
          pts.forEach((p, i) => i === 0 ? g.moveTo(p[0], p[1]) : g.lineTo(p[0], p[1]));
          g.stroke();
          g.restore();
        };
        drawLine(line1, "#3B82F6");
        drawLine(line2, "#10B981");
        const stations = [
          { p: P(0.08, 0.25), name: "西站", hub: false },
          { p: P(0.45, 0.25), name: "公园北", hub: false },
          { p: P(0.62, 0.48), name: "中心枢纽", hub: true },
          { p: P(0.90, 0.48), name: "科技园", hub: false },
          { p: P(0.12, 0.78), name: "南门", hub: false },
          { p: P(0.78, 0.22), name: "东港", hub: false }
        ];
        stations.forEach((st) => {
          if (st.p[0] > m.l + pw * k + 12) return;
          g.fillStyle = "#0D131D";
          g.strokeStyle = st.hub ? "#F59E0B" : "#F8FAFC";
          g.lineWidth = st.hub ? 4 : 3;
          g.beginPath(); g.arc(st.p[0], st.p[1], st.hub ? 11 : 6, 0, Math.PI * 2);
          g.fill(); g.stroke();
          g.fillStyle = "#F1F5F9"; g.font = `600 ${Math.round(fs * 0.76)}px sans-serif`;
          g.fillText(st.name, st.p[0] - 18, st.p[1] - 16);
        });
    
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", id: "W1039", seed: rand() };
      }
    };
  }
});
