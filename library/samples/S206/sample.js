/* S206 街区年轮：等距街区从空白地块开始，楼房由中心向外一栋栋长起，颜色越新越深，左上年份同步走到 2020。 */
AVSLook.sample("S206", {
  duration: 8,
  create({ root, w, h, params = {} }) {
    const { ease, seg, lerp } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;
    const headline = String(params.headline ?? "街区年轮").trim();

    // 5x5 等距地块按距中心远近排序
    const lots = [];
    for (let gx = -2; gx <= 2; gx++) {
      for (let gy = -2; gy <= 2; gy++) {
        const ring = Math.hypot(gx, gy);
        lots.push({ gx, gy, ring, hMax: 60 + ((gx * 7 + gy * 13 + 50) % 5) * 28 });
      }
    }
    // painter 顺序：gx + gy 从小到大
    lots.sort((a, b) => (a.gx + a.gy) - (b.gx + b.gy));

    const drawIsoBox = (x, y, bw, bh, tall, topCol, leftCol, rightCol) => {
      ctx.fillStyle = leftCol;
      ctx.beginPath();
      ctx.moveTo(x - bw, y); ctx.lineTo(x, y + bh); ctx.lineTo(x, y + bh - tall); ctx.lineTo(x - bw, y - tall);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = rightCol;
      ctx.beginPath();
      ctx.moveTo(x + bw, y); ctx.lineTo(x, y + bh); ctx.lineTo(x, y + bh - tall); ctx.lineTo(x + bw, y - tall);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = topCol;
      ctx.beginPath();
      ctx.moveTo(x, y - bh - tall); ctx.lineTo(x + bw, y - tall); ctx.lineTo(x, y + bh - tall); ctx.lineTo(x - bw, y - tall);
      ctx.closePath(); ctx.fill();
    };

    return {
      facts: () => ({ id: "S206", buildings: lots.length }),
      seek(t) {
        ctx.fillStyle = "#F4F1EA";
        ctx.fillRect(0, 0, w, h);

        const cx = w * 0.5, cy = h * 0.58;
        const stepX = 72 * u, stepY = 40 * u;
        const year = Math.round(lerp(1990, 2020, seg(t, 0.3, 6.8, ease.lin)));

        // 左上年份显示
        ctx.fillStyle = "#1E293B";
        ctx.font = `900 ${Math.round(72 * u)}px ui-monospace, monospace`;
        ctx.textAlign = "left"; ctx.textBaseline = "top";
        ctx.fillText(`${year}`, 56 * u, 48 * u);
        if (headline) {
          const maxW = w * 0.54;
          let hfs = Math.round(28 * u);
          ctx.fillStyle = "#475569";
          ctx.font = `700 ${hfs}px -apple-system, "PingFang SC", "Noto Sans SC", sans-serif`;
          const hw = ctx.measureText(headline).width;
          if (hw > maxW && hw > 0) {
            hfs = Math.max(14, Math.floor(hfs * (maxW / hw)));
            ctx.font = `700 ${hfs}px -apple-system, "PingFang SC", "Noto Sans SC", sans-serif`;
          }
          ctx.fillText(headline, 56 * u, 128 * u, maxW);
        }

        lots.forEach((b) => {
          const sx = cx + (b.gx - b.gy) * stepX;
          const sy = cy + (b.gx + b.gy) * stepY;
          const t0 = 0.4 + (b.ring / 2.9) * 5.2;
          const grow = seg(t, t0, t0 + 0.9, ease.out5);
          // 空白地块基座
          drawIsoBox(sx, sy, 48 * u, 26 * u, 4 * u, "#E2DDD2", "#D4CEC2", "#C9C2B4");
          if (grow > 0.01) {
            const age = Math.min(1, b.ring / 2.85); // 越外圈越新越深
            const light = Math.round(lerp(72, 28, age));
            drawIsoBox(
              sx, sy - 4 * u, 40 * u, 22 * u, b.hMax * u * grow,
              `hsl(214, 42%, ${light + 10}%)`,
              `hsl(214, 42%, ${light}%)`,
              `hsl(214, 42%, ${Math.max(12, light - 10)}%)`
            );
          }
        });
      },
    };
  },
});
