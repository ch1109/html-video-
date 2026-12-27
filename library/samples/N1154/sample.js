AVSLook.sample("N1154", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, clamp, ease } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    // Structured yearly dataset (2020..2026) driving bar length, scale & overtaking rank
    const years = [2020, 2021, 2022, 2023, 2024, 2025, 2026];
    const series = [
      { name: "模型推理", color: "#38BDF8", vals: [28, 42, 68, 118, 195, 290, 385] },
      { name: "图形渲染", color: "#818CF8", vals: [95, 115, 138, 162, 188, 215, 240] },
      { name: "云端算力", color: "#34D399", vals: [74, 96, 132, 174, 224, 276, 330] },
      { name: "边缘部署", color: "#FBBF24", vals: [44, 58, 76, 102, 145, 204, 272] },
      { name: "数据管线", color: "#FB923C", vals: [62, 74, 88, 106, 128, 152, 178] },
      { name: "合成音频", color: "#F472B6", vals: [22, 34, 52, 78, 112, 156, 206] }
    ];

    function valAt(s, pos) {
      const i0 = Math.min(years.length - 2, Math.floor(pos));
      const f = pos - i0;
      return s.vals[i0] + (s.vals[i0 + 1] - s.vals[i0]) * f;
    }

    // Precompute smooth damped rank positions over 300 frames for butter-smooth overtaking
    const fps = 60, totalF = 300;
    const rankFrames = [];
    const curRank = series.map((_, i) => i);
    for (let f = 0; f <= totalF; f++) {
      const k = clamp((f / totalF) / 0.86, 0, 1);
      const pos = ease.sine(k) * (years.length - 1);
      const order = series
        .map((s, i) => ({ i, v: valAt(s, pos) }))
        .sort((a, b) => b.v - a.v);
      const targetRank = new Array(series.length);
      order.forEach((o, r) => { targetRank[o.i] = r; });
      for (let i = 0; i < series.length; i++) {
        curRank[i] += (targetRank[i] - curRank[i]) * 0.18;
      }
      rankFrames.push(curRank.slice());
    }

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#0B101A";
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        const k = clamp((t / 5.0) / 0.86, 0, 1);
        const pos = ease.sine(k) * (years.length - 1);
        const fi = clamp(Math.floor(t * fps), 0, totalF);
        const ranks = rankFrames[fi];

        const curVals = series.map((s) => valAt(s, pos));
        const maxV = Math.max(...curVals) * 1.12;

        const padL = wide ? w * 0.16 : w * 0.24;
        const padR = w * 0.11;
        const padT = h * 0.16;
        const padB = h * 0.14;
        const chartW = w - padL - padR;
        const chartH = h - padT - padB;
        const rowH = chartH / series.length;

        // Adaptive scale gridlines
        const tickStep = maxV > 260 ? 100 : 50;
        const fsSmall = Math.round(unit * 0.022);
        g.font = `500 ${fsSmall}px monospace`;
        g.textAlign = "center";
        for (let tv = 0; tv <= maxV; tv += tickStep) {
          const tx = padL + (tv / maxV) * chartW;
          g.strokeStyle = "rgba(148,163,184,0.16)";
          g.lineWidth = 1;
          g.beginPath(); g.moveTo(tx, padT - 8); g.lineTo(tx, padT + chartH); g.stroke();
          g.fillStyle = "#64748B";
          g.fillText(String(tv), tx, padT - 16);
        }

        // Dynamic bars
        const fsLabel = Math.round(unit * 0.026);
        series.forEach((s, i) => {
          const v = curVals[i];
          const y = padT + ranks[i] * rowH + rowH * 0.18;
          const bh = rowH * 0.64;
          const bw = Math.max(8, (v / maxV) * chartW);

          g.fillStyle = s.color;
          g.beginPath();
          g.roundRect(padL, y, bw, bh, 8);
          g.fill();

          // Name left
          g.fillStyle = "#E2E8F0";
          g.font = `600 ${fsLabel}px "Noto Sans SC", sans-serif`;
          g.textAlign = "right";
          g.textBaseline = "middle";
          g.fillText(s.name, padL - 14, y + bh * 0.5);

          // Live value right
          g.fillStyle = s.color;
          g.font = `700 ${fsLabel}px monospace`;
          g.textAlign = "left";
          g.fillText(Math.round(v).toString(), padL + bw + 10, y + bh * 0.5);
        });

        // Year watermark
        const yearNow = Math.round(2020 + pos);
        g.fillStyle = "rgba(248,250,252,0.14)";
        g.font = `900 ${Math.round(unit * 0.14)}px monospace`;
        g.textAlign = "right";
        g.textBaseline = "bottom";
        g.fillText(String(yearNow), w - padR * 0.5, h - padB * 0.35);

        g.fillStyle = "#F8FAFC";
        g.font = `600 ${Math.round(unit * 0.028)}px "Noto Sans SC", sans-serif`;
        g.textAlign = "left";
        g.textBaseline = "top";
        g.fillText("数据绑定动态排榜 · 自适应比例尺与超车插值", padL, h * 0.05);
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", seriesCount: series.length };
      }
    };
  }
});
