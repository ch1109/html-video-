/* S140 天灯升空：深蓝暮空中暖橙天灯由低到高飘起，大小不一、层层错落，四个剪影站在地平线仰望。 */
AVSLook.sample("S140", {
  duration: 8,
  create({ root, w, h, params = {} }) {
    const headline = String(params.headline ?? "天灯升空").trim();
    const { rng } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    const rd = rng(1407);
    const lanterns = Array.from({ length: 34 }, (_, i) => ({
      x: 0.08 + rd() * 0.84,
      y0: 0.2 + rd() * 0.95,
      depth: 0.35 + (i / 34) * 0.85,
      speed: 0.04 + (i / 34) * 0.055,
      ph: rd() * 6.28,
    }));

    return {
      facts: () => ({ id: "S140", lanterns: lanterns.length }),
      seek(t) {
        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, "#081229");
        bg.addColorStop(0.65, "#172554");
        bg.addColorStop(1, "#2A2444");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        lanterns.forEach((L) => {
          const ny = ((L.y0 - t * L.speed) % 1.15 + 1.15) % 1.15 - 0.1;
          const x = L.x * w + Math.sin(t * 0.9 + L.ph) * 18 * u * L.depth;
          const y = ny * h;
          const rw = 26 * u * L.depth;
          const rh = 36 * u * L.depth;

          const glow = ctx.createRadialGradient(x, y + rh * 0.2, 2, x, y, rh * 2.2);
          glow.addColorStop(0, "rgba(255, 200, 100, 0.55)");
          glow.addColorStop(1, "rgba(255, 130, 40, 0)");
          ctx.fillStyle = glow;
          ctx.beginPath(); ctx.arc(x, y, rh * 2.2, 0, Math.PI * 2); ctx.fill();

          ctx.fillStyle = "#F97316";
          ctx.beginPath(); ctx.roundRect(x - rw * 0.5, y - rh * 0.5, rw, rh, 8 * u * L.depth); ctx.fill();
          ctx.fillStyle = "#FEF08A";
          ctx.beginPath(); ctx.ellipse(x, y + rh * 0.34, rw * 0.32, rh * 0.16, 0, 0, Math.PI * 2); ctx.fill();
        });

        // 地平线山坡与四个仰望剪影
        const gY = h * 0.86;
        ctx.fillStyle = "#090B16";
        ctx.beginPath();
        ctx.moveTo(0, h); ctx.lineTo(0, gY + 14 * u);
        ctx.quadraticCurveTo(w * 0.5, gY - 26 * u, w, gY + 18 * u);
        ctx.lineTo(w, h); ctx.closePath(); ctx.fill();

        [0.34, 0.45, 0.56, 0.67].forEach((nx, i) => {
          const sx = w * nx;
          const sy = gY + (i === 1 || i === 2 ? -6 : 4) * u;
          const tall = (i % 2 === 0 ? 74 : 62) * u;
          ctx.fillStyle = "#070912";
          ctx.beginPath(); ctx.arc(sx, sy - tall - 14 * u, 13 * u, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.roundRect(sx - 15 * u, sy - tall, 30 * u, tall + 12 * u, 10 * u); ctx.fill();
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
          const bx = pad, by = h - pad - bh, barH = Math.round(fontSize * 0.78);
          ctx.globalAlpha = 1;
          ctx.fillStyle = "rgba(8, 18, 41, 0.62)";
          ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, bh * 0.5); ctx.fill();
          ctx.strokeStyle = "rgba(251, 191, 36, 0.34)";
          ctx.lineWidth = Math.max(1, 1.5 * u);
          ctx.stroke();
          ctx.fillStyle = "#F97316";
          ctx.beginPath(); ctx.roundRect(bx + padX, by + (bh - barH) * 0.5, barW, barH, barW * 0.5); ctx.fill();
          ctx.fillStyle = "#FEF3C7";
          ctx.textBaseline = "middle";
          ctx.textAlign = "left";
          ctx.fillText(headline, bx + padX + barW + gap, by + bh * 0.5 + 0.5 * u, maxTextW);
          ctx.restore();
        }
      },
    };
  },
});
