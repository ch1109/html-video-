AVSLook.sample("N1053", {
  duration: 5.5,
  create({ root, w, h, wide, tall }) {
    const { el, clamp, lerp, ease, seg, rng } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");
    const rand = rng(1041);
    const pad = Math.round(Math.min(w, h) * 0.08);
    const fs = Math.max(13, Math.round(Math.min(w, h) * (tall ? 0.022 : 0.021)));
    const box = { x: pad, y: pad + Math.round(fs * 2.5), w: w - pad * 2, h: h - pad * 2 - Math.round(fs * 3.1) };

    function drawFrame(subtitle) {
      g.clearRect(0, 0, w, h);
      g.fillStyle = "#0D131D";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#F1F5F9";
      g.font = `700 ${Math.round(fs * 1.25)}px -apple-system, "Noto Sans SC", sans-serif`;
      g.fillText("系统因果环路图", pad, pad + Math.round(fs * 0.9));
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

        drawFrame("系统模块框 · 极性箭线闭环 · 增强回路 R 标识");
        const cx = box.x + box.w * 0.5, cy = box.y + box.h * 0.5;
        const rx = box.w * 0.30, ry = box.h * 0.30;
        const k = seg(t, 0.3, 4.2, ease.io);
        // Dashed grouping box
        g.save(); g.strokeStyle = "#334155"; g.setLineDash([6, 6]); g.lineWidth = 1.5;
        g.strokeRect(box.x + 28, box.y + 24, box.w - 56, box.h - 48); g.restore();
        const nodes = [
          { lbl: "内容质量", a: -Math.PI / 2, pol: "+" },
          { lbl: "用户留存", a: 0, pol: "+" },
          { lbl: "口碑分享", a: Math.PI / 2, pol: "+" },
          { lbl: "研发投入", a: Math.PI, pol: "+" }
        ];
        // Center R loop badge
        g.strokeStyle = "#38BDF8"; g.lineWidth = 3;
        g.beginPath(); g.arc(cx, cy, 34, -Math.PI * 0.8, -Math.PI * 0.8 + Math.PI * 1.65 * k); g.stroke();
        g.fillStyle = "#38BDF8"; g.font = `700 ${Math.round(fs * 0.9)}px sans-serif`; g.textAlign = "center";
        g.fillText("R 增强", cx, cy + 5); g.textAlign = "start";

        const bw = Math.min(150, box.w * 0.24), bh = 44;
        nodes.forEach((nd, i) => {
          const nx = cx + Math.cos(nd.a) * rx;
          const ny = cy + Math.sin(nd.a) * ry;
          const next = nodes[(i + 1) % nodes.length];
          const tx = cx + Math.cos(next.a) * rx;
          const ty = cy + Math.sin(next.a) * ry;
          if (k > i * 0.2) {
            g.strokeStyle = "#10B981"; g.lineWidth = 2.5;
            g.beginPath(); g.moveTo(nx, ny); g.quadraticCurveTo((nx + tx) * 0.5 + (cx - (nx + tx) * 0.5) * -0.25, (ny + ty) * 0.5 + (cy - (ny + ty) * 0.5) * -0.25, tx, ty); g.stroke();
            g.fillStyle = "#6EE7B7"; g.font = `700 ${Math.round(fs * 0.85)}px monospace`;
            g.fillText(nd.pol, (nx + tx) * 0.5 + 8, (ny + ty) * 0.5);
          }
          g.fillStyle = "#1E293B"; g.strokeStyle = "#38BDF8"; g.lineWidth = 2;
          g.beginPath(); g.roundRect(nx - bw / 2, ny - bh / 2, bw, bh, 10); g.fill(); g.stroke();
          g.fillStyle = "#F8FAFC"; g.font = `700 ${Math.round(fs * 0.8)}px sans-serif`; g.textAlign = "center";
          g.fillText(nd.lbl, nx, ny + 5); g.textAlign = "start";
        });
    
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", id: "W1041", seed: rand() };
      }
    };
  }
});
