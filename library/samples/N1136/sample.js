AVSLook.sample("N1136", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, clamp } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    const wordA = "DEPART";
    const wordB = "ARRIVE";

    function drawHalf(x, y, cw, ch, chTxt, isTop, shade) {
      g.save();
      g.beginPath();
      if (isTop) g.rect(x, y, cw, ch * 0.5 - 1);
      else g.rect(x, y + ch * 0.5 + 1, cw, ch * 0.5 - 1);
      g.clip();

      g.fillStyle = isTop ? "#1F242D" : "#181C24";
      g.beginPath();
      g.roundRect(x, y, cw, ch, 10);
      g.fill();

      g.fillStyle = "#F8FAFC";
      g.font = `900 ${Math.round(ch * 0.66)}px monospace`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(chTxt, x + cw * 0.5, y + ch * 0.53);

      if (shade > 0.01) {
        g.fillStyle = `rgba(0,0,0,${clamp(shade, 0, 0.72)})`;
        g.fillRect(x, y, cw, ch);
      }
      g.restore();
    }

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#0B0D12";
        g.fillRect(0, 0, w, h);

        const count = 6;
        const gap = Math.round(Math.min(w, h) * 0.02);
        const maxBoardW = w * 0.86;
        const cw = Math.min((maxBoardW - gap * (count - 1)) / count, Math.min(w, h) * (wide ? 0.22 : 0.14));
        const ch = cw * 1.38;
        const totalW = count * cw + (count - 1) * gap;
        const sx = (w - totalW) * 0.5;
        const sy = (h - ch) * 0.5;

        const flipsPerSlot = 5;
        const flipDur = 0.22;

        for (let i = 0; i < count; i++) {
          const x = sx + i * (cw + gap);
          const startT = 0.45 + i * 0.14;
          const local = t - startT;
          let curChar = wordA[i];
          let nextChar = wordA[i];
          let frac = 0;

          if (local > 0) {
            const totalFlips = Math.min(flipsPerSlot, local / flipDur);
            const step = Math.floor(totalFlips);
            frac = step >= flipsPerSlot ? 0 : totalFlips - step;
            const seq = (k) => {
              if (k <= 0) return wordA[i];
              if (k >= flipsPerSlot) return wordB[i];
              const idx = (wordA.charCodeAt(i) + k * 7 + i * 3) % alphabet.length;
              return alphabet[idx];
            };
            curChar = seq(step);
            nextChar = seq(step + 1);
          }

          // Static top shows nextChar (revealed behind falling flap), static bottom shows curChar
          drawHalf(x, sy, cw, ch, frac > 0 ? nextChar : curChar, true, 0);
          drawHalf(x, sy, cw, ch, curChar, false, 0);

          // Animated flap
          if (frac > 0 && frac < 1) {
            const midY = sy + ch * 0.5;
            if (frac < 0.5) {
              const scY = Math.cos(frac * Math.PI);
              g.save();
              g.translate(0, midY);
              g.scale(1, Math.max(0.02, scY));
              g.translate(0, -midY);
              drawHalf(x, sy, cw, ch, curChar, true, frac * 0.9);
              g.restore();
            } else {
              const scY = Math.abs(Math.cos(frac * Math.PI));
              g.save();
              g.translate(0, midY);
              g.scale(1, Math.max(0.02, scY));
              g.translate(0, -midY);
              drawHalf(x, sy, cw, ch, nextChar, false, (1 - frac) * 0.9);
              g.restore();
            }
          }

          // Center mechanical hinge seam
          g.fillStyle = "#050608";
          g.fillRect(x, sy + ch * 0.5 - 2, cw, 4);
          g.strokeStyle = "rgba(255,255,255,0.12)";
          g.lineWidth = 1.5;
          g.beginPath(); g.roundRect(x, sy, cw, ch, 10); g.stroke();
        }

        const fs = Math.round(Math.min(w, h) * 0.026);
        g.fillStyle = "#94A3B8";
        g.font = `600 ${fs}px "Noto Sans SC", sans-serif`;
        g.textAlign = "center";
        g.fillText("机械翻牌 · 中轴折缝压影 · 逐格错峰落定", w * 0.5, sy - fs * 1.2);
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", slots: 6 };
      }
    };
  }
});
