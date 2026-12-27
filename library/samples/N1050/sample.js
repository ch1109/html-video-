AVSLook.sample("N1050", {
  duration: 5.5,
  create({ root, w, h, wide, tall }) {
    const { el, clamp, lerp, ease, seg, rng } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");
    const rand = rng(1036);
    const pad = Math.round(Math.min(w, h) * 0.08);
    const fs = Math.max(13, Math.round(Math.min(w, h) * (tall ? 0.022 : 0.021)));
    const box = { x: pad, y: pad + Math.round(fs * 2.5), w: w - pad * 2, h: h - pad * 2 - Math.round(fs * 3.1) };

    function drawFrame(subtitle) {
      g.clearRect(0, 0, w, h);
      g.fillStyle = "#0D131D";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#F1F5F9";
      g.font = `700 ${Math.round(fs * 1.25)}px -apple-system, "Noto Sans SC", sans-serif`;
      g.fillText("瀑布增减拆解图", pad, pad + Math.round(fs * 0.9));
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

        drawFrame("期初期末落地基线 · 悬空增减柱虚线衔接守恒收口");
        const m = { l: box.x + 56, r: box.x + box.w - 36, t: box.y + 38, b: box.y + box.h - 48 };
        const pw = m.r - m.l, ph = m.b - m.t;
        const k = seg(t, 0.3, 4.1, ease.io);
        const items = [
          { lbl: "期初", start: 0, end: 50, kind: "total" },
          { lbl: "+新增", start: 50, end: 82, kind: "pos" },
          { lbl: "+复购", start: 82, end: 96, kind: "pos" },
          { lbl: "-流失", start: 96, end: 72, kind: "neg" },
          { lbl: "-成本", start: 72, end: 64, kind: "neg" },
          { lbl: "期末", start: 0, end: 64, kind: "total" }
        ];
        const stepW = pw / items.length;
        const mapY = (v) => m.b - (v / 110) * ph;
        g.strokeStyle = "#475569"; g.lineWidth = 2;
        g.beginPath(); g.moveTo(m.l, m.b); g.lineTo(m.r, m.b); g.stroke();
        items.forEach((it, i) => {
          const lk = clamp(k * 1.4 - (i / items.length) * 0.45, 0, 1);
          const x = m.l + i * stepW + stepW * 0.18;
          const bw = stepW * 0.64;
          const yTop = mapY(Math.max(it.start, it.end));
          const yBot = mapY(Math.min(it.start, it.end));
          const hCur = (yBot - yTop) * ease.out(lk);
          g.fillStyle = it.kind === "total" ? "#64748B" : it.kind === "pos" ? "#10B981" : "#F43F5E";
          g.fillRect(x, yBot - hCur, bw, hCur);
          g.fillStyle = "#CBD5E1"; g.font = `600 ${Math.round(fs * 0.74)}px sans-serif`;
          g.fillText(it.lbl, x + 2, m.b + 24);
          if (i < items.length - 1 && lk > 0.7) {
            const cy = mapY(it.end);
            g.save(); g.strokeStyle = "#64748B"; g.setLineDash([4, 4]); g.lineWidth = 1.5;
            g.beginPath(); g.moveTo(x + bw, cy); g.lineTo(x + stepW, cy); g.stroke(); g.restore();
          }
        });
    
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", id: "W1036", seed: rand() };
      }
    };
  }
});
