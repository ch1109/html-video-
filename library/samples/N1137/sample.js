AVSLook.sample("N1137", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, seg, ease, rng } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    const rand = rng(737);
    const groupMeta = [
      { name: "高频组 45%", count: 45, color: "#38BDF8" },
      { name: "中频组 35%", count: 35, color: "#34D399" },
      { name: "低频组 20%", count: 20, color: "#FB923C" }
    ];

    // Assign 100 shuffled indices to groups
    const assign = [];
    groupMeta.forEach((gm, gi) => {
      for (let k = 0; k < gm.count; k++) assign.push(gi);
    });
    for (let i = assign.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [assign[i], assign[j]] = [assign[j], assign[i]];
    }

    const groupCounters = [0, 0, 0];
    const dots = assign.map((gi, idx) => {
      const slot = groupCounters[gi]++;
      return {
        idx,
        gi,
        slot,
        r0: Math.floor(idx / 10),
        c0: idx % 10,
        arcSign: (rand() - 0.5) * 2,
        stagger: rand() * 0.32
      };
    });

    function lerpHex(c1, c2, k) {
      const p = (s, o) => parseInt(s.slice(o, o + 2), 16);
      const r = Math.round(p(c1, 1) + (p(c2, 1) - p(c1, 1)) * k);
      const gg = Math.round(p(c1, 3) + (p(c2, 3) - p(c1, 3)) * k);
      const b = Math.round(p(c1, 5) + (p(c2, 5) - p(c1, 5)) * k);
      return `rgb(${r},${gg},${b})`;
    }

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#0D1119";
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        const gap = unit * (wide ? 0.044 : 0.056);
        const radius = gap * 0.34;
        const startX0 = w * 0.5 - 4.5 * gap;
        const startY0 = h * 0.5 - 4.5 * gap;

        // Target group origins
        const centers = wide
          ? [
              { x: w * 0.22, y: h * 0.52, cols: 9 },
              { x: w * 0.53, y: h * 0.52, cols: 7 },
              { x: w * 0.80, y: h * 0.52, cols: 5 }
            ]
          : [
              { x: w * 0.50, y: h * 0.24, cols: 9 },
              { x: w * 0.50, y: h * 0.53, cols: 7 },
              { x: w * 0.50, y: h * 0.78, cols: 5 }
            ];

        const colorP = seg(t, 0.55, 1.05, ease.io);
        const labelP = seg(t, 2.75, 3.25, ease.out);

        for (const d of dots) {
          const x0 = startX0 + d.c0 * gap;
          const y0 = startY0 + d.r0 * gap;

          const gc = centers[d.gi];
          const rows = Math.ceil(groupMeta[d.gi].count / gc.cols);
          const gr = Math.floor(d.slot / gc.cols);
          const gcol = d.slot % gc.cols;
          const x1 = gc.x + (gcol - (gc.cols - 1) * 0.5) * gap * 0.9;
          const y1 = gc.y + (gr - (rows - 1) * 0.5) * gap * 0.9;

          const moveP = seg(t, 1.75 + d.stagger, 2.85 + d.stagger, ease.io);
          const backP = seg(t, 4.35, 4.95, ease.io);
          const k = moveP * (1 - backP);

          const mx = (x0 + x1) * 0.5;
          const my = (y0 + y1) * 0.5 - Math.sin(k * Math.PI) * unit * 0.08 * (0.4 + Math.abs(d.arcSign));
          const x = (1 - k) * (1 - k) * x0 + 2 * (1 - k) * k * mx + k * k * x1;
          const y = (1 - k) * (1 - k) * y0 + 2 * (1 - k) * k * my + k * k * y1;

          g.fillStyle = lerpHex("#64748B", groupMeta[d.gi].color, colorP * (1 - backP * 0.5));
          g.beginPath();
          g.arc(x, y, radius, 0, Math.PI * 2);
          g.fill();
        }

        // Group labels after regroup
        const fs = Math.round(unit * 0.028);
        g.font = `700 ${fs}px "Noto Sans SC", sans-serif`;
        g.textAlign = "center";
        if (labelP > 0.02) {
          const fadeOut = 1 - seg(t, 4.25, 4.6, ease.in);
          g.globalAlpha = labelP * fadeOut;
          centers.forEach((gc, gi) => {
            g.fillStyle = groupMeta[gi].color;
            g.fillText(groupMeta[gi].name, gc.x, gc.y - gap * 3.1);
          });
          g.globalAlpha = 1;
        }

        // Top phase caption
        const stageTxt = t < 0.55 ? "1. 总体样本（N = 100 守恒）" : t < 1.75 ? "2. 原位变色标记分类" : t < 4.3 ? "3. 弧线迁徙 · 定量分群" : "4. 回归总阵";
        g.fillStyle = "#E2E8F0";
        g.font = `600 ${fs}px "Noto Sans SC", sans-serif`;
        g.textAlign = "left";
        g.fillText(stageTxt, w * 0.06, h * 0.08);
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", totalDots: 100 };
      }
    };
  }
});
