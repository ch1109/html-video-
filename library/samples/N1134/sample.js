AVSLook.sample("N1134", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, seg, ease } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    const lines = [
      { text: "CHAPTER 04", sizeK: 0.032, weight: 600, color: "#38BDF8", delay: 0.15 },
      { text: "锐利基线裁切揭字", sizeK: 0.088, weight: 900, color: "#F8FAFC", delay: 0.32 },
      { text: "零羽化 · 零淡入 · 沿行高精准停稳", sizeK: 0.038, weight: 500, color: "#94A3B8", delay: 0.50 }
    ];

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#0B0F17";
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        const startX = wide ? w * 0.12 : w * 0.09;
        let curY = wide ? h * 0.28 : h * 0.34;

        lines.forEach((ln, idx) => {
          const fs = Math.round(unit * ln.sizeK * (wide ? 1.0 : 0.86));
          const boxH = Math.round(fs * 1.28);
          const enter = seg(t, ln.delay, ln.delay + 0.62, ease.out5);
          const exit = seg(t, 3.85 + idx * 0.08, 4.45 + idx * 0.08, ease.in);
          const p = enter * (1 - exit);

          // Subtle baseline clip indicator
          g.strokeStyle = "rgba(56,189,248,0.32)";
          g.lineWidth = 1.5;
          g.beginPath();
          g.moveTo(startX, curY + boxH);
          g.lineTo(startX + (w - startX * 2) * (0.35 + 0.65 * p), curY + boxH);
          g.stroke();

          // Hard rectangular clip box
          g.save();
          g.beginPath();
          g.rect(startX - 4, curY, w - startX * 2 + 8, boxH);
          g.clip();

          g.fillStyle = ln.color;
          g.font = `${ln.weight} ${fs}px "Noto Sans SC", sans-serif`;
          g.textBaseline = "top";
          const yOff = (1 - p) * boxH * 1.08;
          g.fillText(ln.text, startX, curY + fs * 0.14 + yOff);
          g.restore();

          curY += boxH + Math.round(unit * 0.035);
        });
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", lines: lines.length };
      }
    };
  }
});
