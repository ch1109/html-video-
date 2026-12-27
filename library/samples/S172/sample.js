/* S172 赛博都市跑酷：深紫黑夜色城市天际线上叠加霓虹品红、青蓝光边与横向细速度线，以侧视横移跟拍呈现疾速跃迁。 */
AVSLook.sample("S172", {
  duration: 8,
  create({ root, w, h, params = {} }) {
    const headline = String(params.headline ?? "赛博都市跑酷").trim();
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    return {
      facts: () => ({ id: "S172", palette: ["#EC4899", "#22D3EE"] }),
      seek(t) {
        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, "#0C0618");
        bg.addColorStop(1, "#1F0D36");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // 远景赛博高楼天际线
        for (let i = 0; i < 12; i++) {
          const bx = ((i * 220 * u - t * 90 * u) % (w + 260 * u) + (w + 260 * u)) % (w + 260 * u) - 130 * u;
          const bh = (220 + ((i * 73) % 240)) * u;
          ctx.fillStyle = "#140A26";
          ctx.fillRect(bx, h - bh, 170 * u, bh);
          ctx.strokeStyle = i % 2 === 0 ? "rgba(236, 72, 153, 0.55)" : "rgba(34, 211, 238, 0.55)";
          ctx.lineWidth = 2.5 * u;
          ctx.strokeRect(bx, h - bh, 170 * u, bh);
        }

        // 前景高空屋顶平台
        const roofY = h * 0.72;
        for (let i = 0; i < 6; i++) {
          const rx = ((i * 440 * u - t * 420 * u) % (w + 520 * u) + (w + 520 * u)) % (w + 520 * u) - 260 * u;
          ctx.fillStyle = "#0A0614";
          ctx.fillRect(rx, roofY, 320 * u, h - roofY);
          ctx.fillStyle = "#22D3EE";
          ctx.fillRect(rx, roofY, 320 * u, 6 * u);
        }

        // 横向细速度线
        for (let i = 0; i < 18; i++) {
          const ly = ((i * 61) % 88 + 6) / 100 * h;
          const lx = ((i * 190 * u - t * 960 * u) % (w + 300 * u) + (w + 300 * u)) % (w + 300 * u) - 150 * u;
          ctx.strokeStyle = i % 2 === 0 ? "rgba(236, 72, 153, 0.45)" : "rgba(34, 211, 238, 0.45)";
          ctx.lineWidth = 2 * u;
          ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + 120 * u, ly); ctx.stroke();
        }

        // 疾速跃迁跑酷剪影 + 霓虹残影
        const leap = Math.abs(Math.sin(t * 3.1)) * 135 * u;
        const px = w * 0.34, py = roofY - 58 * u - leap;
        for (let g = 3; g >= 1; g--) {
          ctx.fillStyle = g % 2 === 0 ? "rgba(236, 72, 153, 0.28)" : "rgba(34, 211, 238, 0.28)";
          ctx.beginPath(); ctx.roundRect(px - g * 28 * u - 16 * u, py, 34 * u, 54 * u, 10 * u); ctx.fill();
        }
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath(); ctx.arc(px + 6 * u, py - 18 * u, 14 * u, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.roundRect(px - 16 * u, py, 34 * u, 54 * u, 10 * u); ctx.fill();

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
          ctx.fillStyle = "rgba(12, 6, 24, 0.70)";
          ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, bh * 0.5); ctx.fill();
          ctx.strokeStyle = "rgba(34, 211, 238, 0.48)";
          ctx.lineWidth = Math.max(1, 1.5 * u);
          ctx.stroke();
          ctx.fillStyle = "#EC4899";
          ctx.beginPath(); ctx.roundRect(bx + padX, by + (bh - barH) * 0.5, barW, barH, barW * 0.5); ctx.fill();
          ctx.fillStyle = "#ECFEFF";
          ctx.textBaseline = "middle";
          ctx.textAlign = "left";
          ctx.fillText(headline, bx + padX + barW + gap, by + bh * 0.5 + 0.5 * u, maxTextW);
          ctx.restore();
        }
      },
    };
  },
});
