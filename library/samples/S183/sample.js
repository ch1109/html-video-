/* S183 负形字窗：米白底板镂空特粗大字，字内透出独立流动的后场，加速穿字露出完整新场景。 */
AVSLook.sample("S183", {
  duration: 4.2,
  async create({ root, w, h, params: p }) {
    const { el, lerp } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0, width: "100%", height: "100%" }, null, "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");

    // 离屏遮罩画布，用 destination-out 精准镂空大字负形
    const maskCv = document.createElement("canvas");
    maskCv.width = w; maskCv.height = h;
    const mg = maskCv.getContext("2d");

    const loadImg = async (src) => {
      if (!src || typeof Image === "undefined") return null;
      const img = new Image();
      img.src = src;
      await img.decode();
      return img;
    };
    const [imgFrom, imgTo] = await Promise.all([loadImg(p.from), loadImg(p.to)]);
    const fx = AVSLook.effects.S183.create({ seconds: p.seconds || 1.65 });
    const glyph = (p.glyph || "回").slice(0, 2);
    const matteColor = p.matteColor || "#F3EFE6";
    const u = Math.min(w, h) / 1080;
    const FONT = '"Noto Sans SC", system-ui, sans-serif';

    function drawCover(ctx, img, fallback, zoom) {
      if (img && img.width && img.height) {
        const k = Math.max(w / img.width, h / img.height) * zoom;
        ctx.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k);
      } else {
        ctx.fillStyle = fallback;
        ctx.fillRect(0, 0, w, h);
      }
    }

    return {
      seek(t) {
        const s = fx.sample(t);
        g.setTransform(1, 0, 0, 1, 0, 0);

        // 首段 t <= 0.08 直接渲染纯净前场，杜绝任何后场闪烁穿帮
        if (t <= 0.08) {
          drawCover(g, imgFrom, "#D7C9B4", 1.02 + 0.04 * s.progress);
          return;
        }

        // 底层始终绘制独立缓慢退远的后场画面（不随字放大）
        drawCover(g, imgTo, "#4A3440", 1.07 - 0.05 * s.progress);

        const inK = Math.min(1, Math.max(0, (t - 0.08) / 0.34));
        if (s.matteAlpha > 0.005) {
          // 离屏先铺底板，再从中心挖空特粗单字
          mg.globalCompositeOperation = "source-over";
          mg.setTransform(1, 0, 0, 1, 0, 0);
          mg.clearRect(0, 0, w, h);
          mg.fillStyle = matteColor;
          mg.fillRect(0, 0, w, h);

          // 字层中心 (50%, 50%) 加速放大
          mg.save();
          mg.translate(w * 0.5, h * 0.5);
          mg.scale(s.scale, s.scale);
          mg.globalCompositeOperation = "destination-out";
          const fontSize = Math.round(Math.min(w, h) * 0.78);
          mg.font = `900 ${fontSize}px ${FONT}`;
          mg.textAlign = "center";
          mg.textBaseline = "middle";
          mg.fillStyle = "#000000";
          mg.fillText(glyph, 0, fontSize * 0.04);
          mg.restore();

          g.save();
          g.globalAlpha = s.zoomK > 0.01 ? s.matteAlpha : 1;
          g.drawImage(maskCv, 0, 0);
          g.restore();

          // 停读阶段在左上角给极轻印刷注脚
          if (s.zoomK < 0.15) {
            g.save();
            g.globalAlpha = (1 - s.zoomK / 0.15) * inK;
            g.fillStyle = "#2E2924";
            g.font = `400 ${24 * u}px ${FONT}`;
            g.textAlign = "left";
            g.textBaseline = "middle";
            g.fillText("负形字窗 · 穿过文字进入新景", 52 * u, 56 * u);
            g.restore();
          }
        }

        // 入场 0.08~0.42s 由纯净前场平滑淡入至字窗合成帧，确保零跳变
        if (inK < 0.999) {
          g.save();
          g.globalAlpha = 1 - inK;
          drawCover(g, imgFrom, "#D7C9B4", 1.02 + 0.04 * s.progress);
          g.restore();
        }
      },
    };
  },
});
