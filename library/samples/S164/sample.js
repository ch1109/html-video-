/* S164 便利店或咖啡馆：斜看一间小咖啡馆，店员做饮料，两位顾客轮流进门点单、拿杯、走到另一边离开。 */
AVSLook.sample("S164", {
  duration: 8,
  create({ root, w, h, params = {} }) {
    const headline = String(params.headline ?? "便利店或咖啡馆").trim();
    const { lerp, clamp } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    const drawPerson = (x, y, shirt, hasCup) => {
      ctx.fillStyle = "#FDE6C4";
      ctx.beginPath(); ctx.arc(x, y - 62 * u, 18 * u, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = shirt;
      ctx.beginPath(); ctx.roundRect(x - 20 * u, y - 42 * u, 40 * u, 54 * u, 10 * u); ctx.fill();
      if (hasCup) {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(x + 22 * u, y - 34 * u, 12 * u, 18 * u);
      }
    };

    return {
      facts: () => ({ id: "S164", customers: 2 }),
      seek(t) {
        ctx.fillStyle = "#F3E8D8";
        ctx.fillRect(0, 0, w, h);

        // 斜视咖啡馆地板与墙面
        ctx.fillStyle = "#E5D3BA";
        ctx.fillRect(w * 0.08, h * 0.22, w * 0.84, h * 0.56);
        ctx.fillStyle = "#8C5A3C";
        ctx.fillRect(w * 0.24, h * 0.38, w * 0.52, 64 * u);
        // 咖啡机
        ctx.fillStyle = "#334155";
        ctx.beginPath(); ctx.roundRect(w * 0.44, h * 0.30, 86 * u, 56 * u, 8 * u); ctx.fill();

        // 柜台后店员（制作饮品左右微摆）
        const bx = w * 0.50 + Math.sin(t * 2.4) * 46 * u;
        drawPerson(bx, h * 0.38, "#1E7F5C", false);

        // 两位顾客轮流：进门(左) -> 柜台点单取杯(中) -> 另一侧离开(右)
        const customers = [
          { tStart: 0.0, shirt: "#E11D48" },
          { tStart: 3.6, shirt: "#2563EB" },
        ];
        customers.forEach((c) => {
          const lt = t - c.tStart;
          if (lt < 0 || lt > 4.4) return;
          let cx, cy = h * 0.62, hasCup = false;
          if (lt < 1.4) {
            cx = lerp(w * 0.12, w * 0.46, lt / 1.4);
          } else if (lt < 2.6) {
            cx = w * 0.46;
            hasCup = lt > 2.2;
          } else {
            cx = lerp(w * 0.46, w * 0.88, clamp((lt - 2.6) / 1.6));
            hasCup = true;
          }
          drawPerson(cx, cy, c.shirt, hasCup);
        });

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
          const bx = pad, by = pad, barH = Math.round(fontSize * 0.78);
          ctx.globalAlpha = 1;
          ctx.fillStyle = "rgba(255, 252, 247, 0.86)";
          ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, bh * 0.5); ctx.fill();
          ctx.strokeStyle = "rgba(140, 90, 60, 0.28)";
          ctx.lineWidth = Math.max(1, 1.5 * u);
          ctx.stroke();
          ctx.fillStyle = "#8C5A3C";
          ctx.beginPath(); ctx.roundRect(bx + padX, by + (bh - barH) * 0.5, barW, barH, barW * 0.5); ctx.fill();
          ctx.fillStyle = "#3B2314";
          ctx.textBaseline = "middle";
          ctx.textAlign = "left";
          ctx.fillText(headline, bx + padX + barW + gap, by + bh * 0.5 + 0.5 * u, maxTextW);
          ctx.restore();
        }
      },
    };
  },
});
