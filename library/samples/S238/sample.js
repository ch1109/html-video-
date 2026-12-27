/* S238 节拍印章：每到一拍就落下一枚红叶或蓝色点阵印记，七拍后拼成八向花形，再缩进红色双环成为完整徽章。 */
AVSLook.sample("S238", {
  duration: 8,
  create({ root, w, h, params = {} }) {
    const headline = String(params.headline ?? "节拍印章").trim();
    const { ease, seg, lerp } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    const drawRedLeaf = (r) => {
      ctx.fillStyle = "#D63638";
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.25);
      ctx.quadraticCurveTo(r * 0.34, -r * 0.62, 0, -r);
      ctx.quadraticCurveTo(-r * 0.34, -r * 0.62, 0, -r * 0.25);
      ctx.closePath();
      ctx.fill();
    };

    const drawBlueDots = (r) => {
      ctx.fillStyle = "#2563EB";
      const pts = [[0, -0.45], [-0.14, -0.62], [0.14, -0.62], [0, -0.78], [-0.1, -0.92], [0.1, -0.92]];
      pts.forEach(([dx, dy]) => {
        ctx.beginPath();
        ctx.arc(dx * r, dy * r, 8.5 * u, 0, Math.PI * 2);
        ctx.fill();
      });
    };

    return {
      facts: () => ({ id: "S238", beats: 8 }),
      seek(t) {
        ctx.fillStyle = "#FBF7F0";
        ctx.fillRect(0, 0, w, h);

        const cx = w * 0.5, cy = h * 0.5;
        const shrinkK = seg(t, 5.2, 6.6, ease.io);
        const badgeScale = lerp(1.0, 0.72, shrinkK);
        const ringAlpha = seg(t, 5.4, 6.8, ease.out);
        const baseR = Math.min(w, h) * 0.34;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(badgeScale, badgeScale);

        // 前 7 拍落下 8 枚交替印记（第 7 拍补齐对称尾瓣形成八向花形）
        const beatStep = 0.68;
        for (let i = 0; i < 8; i++) {
          const beatIdx = Math.min(6, i);
          const t0 = 0.35 + beatIdx * beatStep + (i === 7 ? 0.16 : 0);
          const k = seg(t, t0, t0 + 0.36, ease.back);
          if (k <= 0.01) continue;
          ctx.save();
          ctx.rotate((i / 8) * Math.PI * 2);
          ctx.scale(k, k);
          if (i % 2 === 0) drawRedLeaf(baseR);
          else drawBlueDots(baseR);
          ctx.restore();
        }
        // 中心印芯
        const coreK = Math.max(0, seg(t, 0.2, 0.6, ease.back));
        if (coreK > 0.01) {
          ctx.fillStyle = "#D63638";
          ctx.beginPath(); ctx.arc(0, 0, 26 * u * coreK, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();

        // 缩进后的红色双环徽章外框
        if (ringAlpha > 0.01) {
          ctx.save();
          ctx.globalAlpha = ringAlpha;
          ctx.strokeStyle = "#C92A2A";
          ctx.lineWidth = 10 * u;
          ctx.beginPath(); ctx.arc(cx, cy, baseR * 0.86, 0, Math.PI * 2); ctx.stroke();
          ctx.lineWidth = 3.5 * u;
          ctx.beginPath(); ctx.arc(cx, cy, baseR * 0.96, 0, Math.PI * 2); ctx.stroke();
          ctx.restore();
        }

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
          ctx.fillStyle = "rgba(251, 247, 240, 0.90)";
          ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, bh * 0.5); ctx.fill();
          ctx.strokeStyle = "rgba(201, 42, 42, 0.30)";
          ctx.lineWidth = Math.max(1, 1.5 * u);
          ctx.stroke();
          ctx.fillStyle = "#C92A2A";
          ctx.beginPath(); ctx.roundRect(bx + padX, by + (bh - barH) * 0.5, barW, barH, barW * 0.5); ctx.fill();
          ctx.fillStyle = "#2B1B17";
          ctx.textBaseline = "middle";
          ctx.textAlign = "left";
          ctx.fillText(headline, bx + padX + barW + gap, by + bh * 0.5 + 0.5 * u, maxTextW);
          ctx.restore();
        }
      },
    };
  },
});
