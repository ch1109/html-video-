/* S143 音乐粒子山脉：近黑背景里粉紫金粒子堆成多层山脊，中央高峰随四拍节奏膨胀，顶部小条同步起伏。 */
AVSLook.sample("S143", {
  duration: 8,
  create({ root, w, h, params = {} }) {
    const headline = String(params.headline ?? "音乐粒子山脉").trim();
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    return {
      facts: () => ({ id: "S143", bpm: 120 }),
      seek(t) {
        ctx.fillStyle = "#08070E";
        ctx.fillRect(0, 0, w, h);

        // 四拍律动（2Hz = 120 BPM，每拍脉冲）
        const beatPos = (t * 2) % 1;
        const kick = Math.pow(1 - beatPos, 3);
        const barIdx = Math.floor(t * 2) % 4;
        const accent = barIdx === 0 ? 1.25 : 0.92;
        const pulse = kick * accent;

        // 顶部对称小条频谱
        const bars = 36;
        const bw = (w * 0.72) / bars;
        const bx0 = w * 0.14;
        const by0 = h * 0.14;
        for (let i = 0; i < bars; i++) {
          const dist = Math.abs(i - (bars - 1) / 2) / (bars / 2);
          const wave = 0.35 + 0.65 * Math.abs(Math.sin(t * 4.5 + i * 0.55));
          const bh = (18 + (1 - dist * 0.7) * (54 * wave + 46 * pulse)) * u;
          ctx.fillStyle = dist < 0.3 ? "#F7C948" : dist < 0.65 ? "#FF5EA8" : "#8B5CF6";
          ctx.beginPath();
          ctx.roundRect(bx0 + i * bw + bw * 0.2, by0 - bh * 0.5, bw * 0.6, bh, 3 * u);
          ctx.fill();
        }

        // 多层粉紫金粒子山脊
        const rows = 14;
        const cols = 64;
        const baseY = h * 0.86;
        const palette = ["#7C3AED", "#B94AE6", "#F45B9D", "#F8B84E"];
        for (let r = 0; r < rows; r++) {
          const depth = r / (rows - 1); // 0 = 远山, 1 = 前景
          const rowY = baseY - (1 - depth) * h * 0.32;
          const col = palette[Math.min(palette.length - 1, Math.floor(depth * palette.length))];
          for (let c = 0; c < cols; c++) {
            const nx = c / (cols - 1);
            const x = w * 0.05 + nx * w * 0.90;
            const centerBell = Math.exp(-Math.pow((nx - 0.5) / 0.24, 2));
            const sideHills = 0.35 * Math.sin(nx * Math.PI * 3 + r * 0.6) + 0.25 * Math.cos(nx * Math.PI * 7 - t * 1.4);
            const peak = (centerBell * (190 + 135 * pulse) + Math.max(0, sideHills) * 85) * (0.45 + 0.55 * (1 - depth)) * u;
            const y = rowY - peak;
            const pr = (2.1 + depth * 2.6 + centerBell * pulse * 1.8) * u;
            ctx.fillStyle = col;
            ctx.globalAlpha = 0.38 + depth * 0.58;
            ctx.beginPath();
            ctx.arc(x, y, pr, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;

        if (headline) {
          const pad = Math.round(Math.min(w, h) * 0.045);
          const maxTextW = w * 0.42;
          const fontFamily = '"Noto Sans SC", "PingFang SC", sans-serif';
          let fontSize = Math.round(Math.max(18, 28 * u));
          const minFont = Math.round(Math.max(12, 16 * u));
          ctx.save();
          ctx.font = `400 ${fontSize}px ${fontFamily}`;
          while (fontSize > minFont && ctx.measureText(headline).width > maxTextW) {
            fontSize -= 1;
            ctx.font = `400 ${fontSize}px ${fontFamily}`;
          }
          const tw = Math.min(ctx.measureText(headline).width, maxTextW);
          const padX = Math.round(18 * u), barW = Math.round(3.5 * u), gap = Math.round(10 * u);
          const bh = Math.round(fontSize * 1.72), bw = Math.round(padX + barW + gap + tw + padX);
          const bx = pad, by = h - pad - bh, barH = Math.round(fontSize * 0.78);
          ctx.fillStyle = "rgba(8, 7, 14, 0.72)";
          ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, bh * 0.5); ctx.fill();
          ctx.strokeStyle = "rgba(255, 94, 168, 0.40)";
          ctx.lineWidth = Math.max(1, 1.5 * u);
          ctx.stroke();
          ctx.fillStyle = "#F7C948";
          ctx.beginPath(); ctx.roundRect(bx + padX, by + (bh - barH) * 0.5, barW, barH, barW * 0.5); ctx.fill();
          ctx.fillStyle = "#F8FAFC";
          ctx.textBaseline = "middle";
          ctx.textAlign = "left";
          ctx.fillText(headline, bx + padX + barW + gap, by + bh * 0.5 + 0.5 * u, maxTextW);
          ctx.restore();
        }
      },
    };
  },
});
