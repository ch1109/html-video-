/* S100 浪漫告白：柔焦桃粉光斑背景上居中放置律动红心与轻飘深浅花瓣，以洁白纤细楷体缓慢托出真挚短句。 */
AVSLook.sample("S100", {
  duration: 8,
  create({ root, w, h, params = {} }) {
    const { ease, seg, lerp } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;
    const headline = String(params.headline || "与你有关的每一天都发光");

    const drawHeart = (cx, cy, s) => {
      ctx.beginPath();
      ctx.moveTo(cx, cy + s * 0.32);
      ctx.bezierCurveTo(cx - s * 0.9, cy - s * 0.25, cx - s * 0.65, cy - s * 0.95, cx, cy - s * 0.42);
      ctx.bezierCurveTo(cx + s * 0.65, cy - s * 0.95, cx + s * 0.9, cy - s * 0.25, cx, cy + s * 0.32);
      ctx.closePath();
    };

    return {
      facts: () => ({ id: "S100", motif: "heart-bokeh" }),
      seek(t) {
        const bg = ctx.createLinearGradient(0, 0, w, h);
        bg.addColorStop(0, "#F9C6D0");
        bg.addColorStop(0.55, "#F299B0");
        bg.addColorStop(1, "#D66586");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // 柔焦桃粉光斑
        for (let i = 0; i < 14; i++) {
          const bx = ((i * 89) % 100) / 100 * w;
          const by = ((i * 53) % 100) / 100 * h + Math.sin(t + i) * 14 * u;
          const br = (55 + (i % 4) * 32) * u;
          const g = ctx.createRadialGradient(bx, by, 2, bx, by, br);
          g.addColorStop(0, "rgba(255, 240, 245, 0.36)");
          g.addColorStop(1, "rgba(255, 240, 245, 0)");
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
        }

        // 轻飘深浅花瓣
        for (let i = 0; i < 16; i++) {
          const px = ((i * 67 + t * 22) % 110 - 5) / 100 * w;
          const py = ((i * 43 + t * 14) % 115 - 8) / 100 * h;
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(t * 0.8 + i);
          ctx.fillStyle = i % 2 === 0 ? "rgba(255,220,232,0.75)" : "rgba(218,68,108,0.45)";
          ctx.beginPath(); ctx.ellipse(0, 0, 14 * u, 7 * u, 0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }

        // 居中律动红心
        const beat = 1 + 0.08 * Math.pow(Math.max(0, Math.sin(t * Math.PI * 1.5)), 4);
        const hs = 145 * u * beat;
        ctx.save();
        ctx.shadowColor = "rgba(180, 30, 70, 0.35)";
        ctx.shadowBlur = 32 * u;
        ctx.fillStyle = "#E63960";
        drawHeart(w * 0.5, h * 0.44, hs);
        ctx.fill();
        ctx.restore();

        // 洁白纤细楷体缓慢托出短句
        const tk = seg(t, 1.0, 2.8, ease.out);
        ctx.save();
        ctx.globalAlpha = tk;
        ctx.fillStyle = "#FFFFFF";
        ctx.font = `400 ${Math.round(46 * u)}px "Kaiti SC", "STKaiti", -apple-system, "PingFang SC", serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(headline, w * 0.5, lerp(h * 0.72, h * 0.67, tk));
        ctx.restore();
      },
    };
  },
});
