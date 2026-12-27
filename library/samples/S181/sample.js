/* S181 活字印房：铅灰反字铺满字盘，中间一行亮面活字横移让出空格，红色“面”字从上方落入，拼成“见字如面旧”。 */
AVSLook.sample("S181", {
  duration: 7,
  create({ root, w, h, params = {} }) {
    const { ease, seg, lerp } = AVSLook;
    const headline = String(params.headline ?? "活字印房").trim();
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    const drawBadge = (text) => {
      if (!text) return;
      const pad = Math.round(Math.min(w, h) * 0.045);
      const maxTextW = w * 0.42;
      const minFs = Math.max(12, Math.round(16 * u));
      let fs = Math.max(18, Math.round(30 * u));
      ctx.save();
      ctx.font = `700 ${fs}px "Noto Sans SC", "PingFang SC", -apple-system, sans-serif`;
      let tw = ctx.measureText(text).width;
      if (tw > maxTextW && tw > 0) {
        fs = Math.max(minFs, Math.floor((fs * maxTextW) / tw));
        ctx.font = `700 ${fs}px "Noto Sans SC", "PingFang SC", -apple-system, sans-serif`;
        tw = Math.min(maxTextW, ctx.measureText(text).width);
      }
      const barW = Math.max(3, Math.round(4 * u));
      const gap = Math.round(fs * 0.42);
      const px = Math.round(fs * 0.56);
      const py = Math.round(fs * 0.32);
      const boxW = Math.ceil(px + barW + gap + tw + px);
      const boxH = Math.ceil(fs + py * 2);
      const by = h - pad - boxH;
      const r = Math.round(Math.min(boxH * 0.28, 10 * u));
      ctx.fillStyle = "rgba(28,29,34,0.82)";
      ctx.strokeStyle = "rgba(255,135,135,0.34)";
      ctx.lineWidth = Math.max(1, u * 1.2);
      ctx.beginPath(); ctx.roundRect(pad, by, boxW, boxH, r); ctx.fill(); ctx.stroke();
      const barH = Math.round(fs * 0.86);
      ctx.fillStyle = "#C92A2A";
      ctx.beginPath(); ctx.roundRect(pad + px, by + (boxH - barH) * 0.5, barW, barH, barW * 0.5); ctx.fill();
      ctx.fillStyle = "#F5F2EB";
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText(text, pad + px + barW + gap, by + boxH * 0.5 + fs * 0.03, maxTextW);
      ctx.restore();
    };

    const bgChars = "山水风云墨纸笔砚春秋月露霜雪松竹梅兰";

    return {
      facts: () => ({ id: "S181", phrase: "见字如面旧" }),
      seek(t) {
        ctx.fillStyle = "#1C1D22";
        ctx.fillRect(0, 0, w, h);

        const cols = 7, rows = 5;
        const size = Math.min((w * 0.86) / cols, (h * 0.80) / rows);
        const ox = (w - size * cols) * 0.5;
        const oy = (h - size * rows) * 0.5;

        const drawBlock = (x, y, ch, style) => {
          ctx.save();
          ctx.fillStyle = style === "red" ? "#C92A2A" : style === "bright" ? "#D6D3CD" : "#2D3038";
          ctx.strokeStyle = style === "red" ? "#FF8787" : "#444854";
          ctx.lineWidth = 2.5 * u;
          ctx.beginPath(); ctx.roundRect(x + 4 * u, y + 4 * u, size - 8 * u, size - 8 * u, 8 * u); ctx.fill(); ctx.stroke();

          ctx.translate(x + size * 0.5, y + size * 0.5);
          if (style === "bg") ctx.scale(-1, 1); // 铅灰反字
          ctx.fillStyle = style === "red" ? "#FFF5F5" : style === "bright" ? "#1C1D22" : "#5A5F6E";
          ctx.font = `900 ${Math.round(size * 0.52)}px "Songti SC", "STSong", -apple-system, "PingFang SC", serif`;
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText(ch, 0, 2 * u);
          ctx.restore();
        };

        // 铅灰反字铺满背景格
        for (let r = 0; r < rows; r++) {
          if (r === 2) continue;
          for (let c = 0; c < cols; c++) {
            drawBlock(ox + c * size, oy + r * size, bgChars[(r * cols + c) % bgChars.length], "bg");
          }
        }

        // 中间行亮面活字：横移让出第 4 格（c=4）
        const shiftK = seg(t, 0.8, 2.6, ease.io);
        const midY = oy + 2 * size;
        // 见(1) 字(2) 如(3) [空格4] 旧(5)
        drawBlock(ox + 1 * size, midY, "见", "bright");
        drawBlock(ox + 2 * size, midY, "字", "bright");
        drawBlock(ox + 3 * size, midY, "如", "bright");
        drawBlock(ox + lerp(4, 5, shiftK) * size, midY, "旧", "bright");
        drawBlock(ox + 0 * size, midY, "印", "bg");
        drawBlock(ox + 6 * size, midY, "版", "bg");

        // 红色“面”字从上方落入空格
        const dropK = seg(t, 2.8, 4.4, ease.out5);
        if (dropK > 0.01) {
          drawBlock(ox + 4 * size, lerp(-size, midY, dropK), "面", "red");
        }
        drawBadge(headline);
      },
    };
  },
});
