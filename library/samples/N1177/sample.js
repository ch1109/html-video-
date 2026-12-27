AVSLook.sample("N1177", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, rng } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    // Pre-generate 120-frame noisy LED flicker + 9-frame moving average deflicker
    const fps = 24, totalF = 122;
    const rand = rng(1008);
    const rawArr = Array.from({ length: totalF }, (_, i) => {
      const slowTrend = 0.56 + 0.08 * Math.sin((i / totalF) * Math.PI * 2);
      const flick = ((i % 2 === 0 ? 1 : -1) * 0.11 + (rand() - 0.5) * 0.14);
      return slowTrend + flick;
    });
    const smoothArr = rawArr.map((_, i) => {
      let s = 0, c = 0;
      for (let k = Math.max(0, i - 4); k <= Math.min(totalF - 1, i + 4); k++) {
        s += rawArr[k]; c++;
      }
      return s / c;
    });

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#0C1018";
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        const fi = Math.min(totalF - 1, Math.floor(t * fps));
        const rL = rawArr[fi], sL = smoothArr[fi];

        const boxes = wide
          ? [
              { x: w * 0.05, y: h * 0.12, w: w * 0.43, h: h * 0.56, luma: rL, title: "修复前：LED 高频逐帧频闪", col: "#F43F5E", bands: true },
              { x: w * 0.52, y: h * 0.12, w: w * 0.43, h: h * 0.56, luma: sL, title: "修复后：9 帧均值平滑去频闪", col: "#34D399", bands: false }
            ]
          : [
              { x: w * 0.08, y: h * 0.08, w: w * 0.84, h: h * 0.30, luma: rL, title: "修复前：LED 高频逐帧频闪", col: "#F43F5E", bands: true },
              { x: w * 0.08, y: h * 0.42, w: w * 0.84, h: h * 0.30, luma: sL, title: "修复后：9 帧均值平滑去频闪", col: "#34D399", bands: false }
            ];

        const fs = Math.round(unit * 0.023);
        for (const b of boxes) {
          g.save();
          g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, 12); g.clip();
          const v = Math.round(b.luma * 220);
          g.fillStyle = `rgb(${v},${Math.round(v * 0.98)},${Math.round(v * 0.94)})`;
          g.fillRect(b.x, b.y, b.w, b.h);

          // Studio wall shelf & lamp silhouette
          g.fillStyle = `rgba(30,41,59,0.72)`;
          g.fillRect(b.x + b.w * 0.16, b.y + b.h * 0.62, b.w * 0.68, 12);
          g.beginPath(); g.roundRect(b.x + b.w * 0.28, b.y + b.h * 0.38, b.w * 0.16, b.h * 0.24, 6); g.fill();
          g.beginPath(); g.arc(b.x + b.w * 0.66, b.y + b.h * 0.50, b.h * 0.12, 0, Math.PI * 2); g.fill();

          if (b.bands) {
            const bandY = b.y + ((fi * 37) % Math.max(10, Math.floor(b.h)));
            g.fillStyle = "rgba(0,0,0,0.16)";
            g.fillRect(b.x, bandY, b.w, b.h * 0.16);
          }
          g.restore();

          g.strokeStyle = b.col;
          g.lineWidth = 2;
          g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, 12); g.stroke();
          g.fillStyle = b.col;
          g.font = `600 ${fs}px "Noto Sans SC", sans-serif`;
          g.fillText(b.title, b.x + 12, b.y + fs + 8);
        }

        // Flicker vs Deflicker waveform plot
        const gx = w * 0.08, gy = h * 0.76, gw = w * 0.84, gh = h * 0.17;
        g.fillStyle = "rgba(255,255,255,0.03)";
        g.strokeStyle = "rgba(255,255,255,0.14)";
        g.strokeRect(gx, gy, gw, gh);
        g.fillRect(gx, gy, gw, gh);

        for (const [arr, col, lw] of [[rawArr, "rgba(244,63,94,0.68)", 1.8], [smoothArr, "#34D399", 3]]) {
          g.strokeStyle = col;
          g.lineWidth = lw;
          g.beginPath();
          arr.forEach((val, i) => {
            const x = gx + (i / (totalF - 1)) * gw;
            const y = gy + gh - ((val - 0.25) / 0.65) * gh;
            if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
          });
          g.stroke();
        }
        const curX = gx + (fi / (totalF - 1)) * gw;
        g.strokeStyle = "#FFFFFF";
        g.beginPath(); g.moveTo(curX, gy); g.lineTo(curX, gy + gh); g.stroke();
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", windowFrames: 9 };
      }
    };
  }
});
