/* S162 低多边形开放世界：采用低多边形切面建模与清晰三角阴影，以第三人称越肩跟拍视角穿行于明朗开阔的晴空山谷。 */
AVSLook.sample("S162", {
  duration: 8,
  create({ root, w, h, params = {} }) {
    const headline = String(params.headline ?? "低多边形开放世界").trim();
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    const tri = (x1, y1, x2, y2, x3, y3, col) => {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.closePath(); ctx.fill();
    };

    return {
      facts: () => ({ id: "S162", style: "lowpoly-valley" }),
      seek(t) {
        const horiz = h * 0.46;
        // 晴空渐变
        const sky = ctx.createLinearGradient(0, 0, 0, horiz);
        sky.addColorStop(0, "#38BDF8");
        sky.addColorStop(1, "#BAE6FD");
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, horiz);

        // 远景低多边形雪峰（双面明暗切分）
        const peaks = [[0.18, 0.20, 0.24], [0.50, 0.14, 0.28], [0.82, 0.22, 0.24]];
        peaks.forEach(([px, py, pw]) => {
          tri((px - pw) * w, horiz, px * w, py * h, px * w, horiz, "#64748B");
          tri(px * w, py * h, (px + pw) * w, horiz, px * w, horiz, "#94A3B8");
          tri((px - pw * 0.28) * w, (py + (0.46 - py) * 0.28) * h, px * w, py * h, px * w, (py + (0.46 - py) * 0.28) * h, "#F8FAFC");
        });

        // 开阔草地山谷地面
        ctx.fillStyle = "#4ADE80";
        ctx.fillRect(0, horiz, w, h - horiz);

        // 透视小路
        const sway = Math.sin(t * 0.9) * w * 0.04;
        ctx.fillStyle = "#E7D5B4";
        ctx.beginPath();
        ctx.moveTo(w * 0.48 + sway * 0.3, horiz);
        ctx.lineTo(w * 0.52 + sway * 0.3, horiz);
        ctx.lineTo(w * 0.68, h);
        ctx.lineTo(w * 0.32, h);
        ctx.closePath(); ctx.fill();

        // 沿纵深迎面飞掠的低多边形松树
        for (let i = 0; i < 12; i++) {
          const z = ((i / 12 - t * 0.22) % 1 + 1) % 1; // 0=近, 1=远
          const persp = Math.pow(1 - z, 1.7);
          const side = i % 2 === 0 ? -1 : 1;
          const tx = w * 0.5 + side * (0.10 + persp * 0.38) * w;
          const ty = horiz + persp * (h - horiz) * 0.96;
          const s = (18 + persp * 115) * u;
          // 清晰三角地面阴影
          tri(tx, ty, tx + s * 0.85, ty + s * 0.14, tx, ty + s * 0.24, "rgba(21, 128, 61, 0.35)");
          // 双色低多边形树冠
          tri(tx - s * 0.42, ty, tx, ty - s * 1.25, tx, ty, "#15803D");
          tri(tx, ty - s * 1.25, tx + s * 0.42, ty, tx, ty, "#22C55E");
        }

        // 第三人称越肩探索者背影（居中偏左下）
        const bob = Math.abs(Math.sin(t * 6.5)) * 10 * u;
        const px = w * 0.46, py = h * 0.84 - bob;
        tri(px - 44 * u, py + 70 * u, px + 44 * u, py + 70 * u, px, py - 24 * u, "#DC2626");
        ctx.fillStyle = "#1E293B";
        ctx.beginPath(); ctx.arc(px, py - 44 * u, 24 * u, 0, Math.PI * 2); ctx.fill();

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
          ctx.fillStyle = "rgba(255, 255, 255, 0.80)";
          ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, bh * 0.5); ctx.fill();
          ctx.strokeStyle = "rgba(15, 23, 42, 0.14)";
          ctx.lineWidth = Math.max(1, 1.5 * u);
          ctx.stroke();
          ctx.fillStyle = "#15803D";
          ctx.beginPath(); ctx.roundRect(bx + padX, by + (bh - barH) * 0.5, barW, barH, barW * 0.5); ctx.fill();
          ctx.fillStyle = "#0F172A";
          ctx.textBaseline = "middle";
          ctx.textAlign = "left";
          ctx.fillText(headline, bx + padX + barW + gap, by + bh * 0.5 + 0.5 * u, maxTextW);
          ctx.restore();
        }
      },
    };
  },
});
