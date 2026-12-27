/* S181 活字印房：铅灰反字铺满字盘，中间一行亮面活字横移让出空格，红色“面”字从上方落入，拼成“见字如面旧”。 */
AVSLook.sample("S181", {
  duration: 7,
  create({ root, w, h }) {
    const { ease, seg, lerp } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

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
      },
    };
  },
});
