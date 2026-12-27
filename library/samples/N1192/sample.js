AVSLook.sample("N1192", {
  duration: 5.0,
  create(ctx) {
    const { root, w, h, params } = ctx;
    const cv = AVSLook.el(root, { width: "100%", height: "100%", display: "block" }, "", "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");
    const stressTimes = [1.1, 2.3, 3.6];
    return {
      seek(t) {
        const sh = h * 0.76;
        const seg = t < 1.1 ? 0 : (t < 2.3 ? 1 : (t < 3.6 ? 2 : 3));
        const palettes = [["#141b29", "#94a3b8", "准备就绪"], ["#1e293b", "#38bdf8", "第一步 · 轻"], ["#261d14", "#f59e0b", "第二步 · 快"], ["#122620", "#34d399", "第三步 · 稳"]];
        const [bg, fg, label] = palettes[seg];
        g.fillStyle = bg; g.fillRect(0, 0, w, sh);

        // Punch scale right on vocal stress cut!
        const tSince = seg === 0 ? t : (t - stressTimes[seg - 1]);
        const punch = 1 + 0.16 * Math.exp(-tSince * 10);
        g.save();
        g.translate(w * 0.5, sh * 0.5);
        g.scale(punch, punch);
        g.fillStyle = fg;
        g.font = "bold " + Math.round(Math.min(w, sh) * 0.13) + "px sans-serif";
        g.textAlign = "center";
        g.fillText(label, 0, 14);
        g.restore();
        g.textAlign = "left";

        // Bottom Vocal Stress Waveform Track (no music, pure speech envelope!)
        const wy = sh, wh = h - sh;
        const pad = Math.max(18, w * 0.04), tw = w - pad * 2;
        g.fillStyle = "#090d16"; g.fillRect(0, wy, w, wh);
        g.strokeStyle = "rgba(148,163,184,0.28)"; g.beginPath(); g.moveTo(0, wy); g.lineTo(w, wy); g.stroke();
        const bars = 90;
        for (let i = 0; i < bars; i++) {
          const bt = (i / bars) * 5.0;
          let amp = 0.18 + 0.12 * Math.abs(Math.sin(bt * 9));
          stressTimes.forEach((st) => {
            const d = Math.abs(bt - st);
            if (d < 0.2) amp = Math.max(amp, 0.92 * Math.exp(-d * 14));
          });
          const bx = pad + (i / bars) * tw;
          const bh = amp * (wh - 24);
          g.fillStyle = amp > 0.55 ? "#f59e0b" : "#38bdf8";
          g.fillRect(bx, wy + (wh - bh) * 0.5, Math.max(2, tw / bars - 2), bh);
        }
        stressTimes.forEach((st) => {
          const cx = pad + (st / 5.0) * tw;
          g.strokeStyle = "#f43f5e"; g.lineWidth = 2;
          g.beginPath(); g.moveTo(cx, wy + 4); g.lineTo(cx, h - 4); g.stroke();
        });
        const px = pad + (t / 5.0) * tw;
        g.strokeStyle = "#facc15"; g.lineWidth = 2.5;
        g.beginPath(); g.moveTo(px, wy + 2); g.lineTo(px, h - 2); g.stroke();
      }
    };
  }
});
