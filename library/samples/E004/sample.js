/* E004 字腔穿越：旧画面承托特粗字腔窗口，镜头冲入中央空腔直达完整后场。 */
AVSLook.sample("E004", {
  duration: 4.0,
  async create({ root, w, h, params: p }) {
    const { el, lerp } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0, width: "100%", height: "100%" }, null, "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");

    const fgCv = document.createElement("canvas");
    fgCv.width = w; fgCv.height = h;
    const fg = fgCv.getContext("2d");

    const loadImg = async (src) => {
      if (!src || typeof Image === "undefined") return null;
      const img = new Image();
      img.src = src;
      await img.decode();
      return img;
    };
    const [imgFrom, imgTo] = await Promise.all([loadImg(p.from), loadImg(p.to)]);
    const fx = AVSLook.effects.E004.create({ seconds: p.seconds || 1.5 });
    const glyph = (p.glyph || "口").slice(0, 2);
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

        // 首段 t <= 0.08 直接渲染纯净前场，杜绝后场裸露穿帮
        if (t <= 0.08) {
          drawCover(g, imgFrom, "#334155", 1.02);
          return;
        }

        // 后层：独立保持平稳比例，不随字腔一起暴涨
        drawCover(g, imgTo, "#1E293B", 1.04 - 0.03 * s.progress);

        const inK = Math.min(1, Math.max(0, (t - 0.08) / 0.34));
        if (s.overlayAlpha > 0.005) {
          // 离屏绘制带前场质感的外框层，并用中央大字矩形空腔/字形挖孔
          fg.globalCompositeOperation = "source-over";
          fg.setTransform(1, 0, 0, 1, 0, 0);
          fg.clearRect(0, 0, w, h);
          drawCover(fg, imgFrom, "#334155", lerp(1.02, 1.38, s.zoomK));
          // 轻度压暗前场突出字腔入口层次
          fg.fillStyle = "rgba(18, 20, 26, 0.34)";
          fg.fillRect(0, 0, w, h);

          // 字腔挖空：实心外字面描白线 + 内部空腔完全穿透显影后场
          const baseSide = Math.min(w, h) * 0.34;
          fg.save();
          fg.translate(w * 0.5, h * 0.5);
          fg.scale(s.holeScale, s.holeScale);
          fg.globalCompositeOperation = "destination-out";
          const rw = baseSide, rh = baseSide * 1.08;
          fg.beginPath();
          fg.roundRect(-rw / 2, -rh / 2, rw, rh, baseSide * 0.08);
          fg.fill();
          fg.restore();

          // 为字腔四周绘制极粗特黑字形轮廓框（像穿透“口”字门框）
          fg.save();
          fg.translate(w * 0.5, h * 0.5);
          fg.scale(s.holeScale, s.holeScale);
          fg.globalCompositeOperation = "source-over";
          fg.strokeStyle = "#F5F2EA";
          fg.lineWidth = baseSide * 0.22;
          fg.beginPath();
          fg.roundRect(-rw / 2 - baseSide * 0.11, -rh / 2 - baseSide * 0.11, rw + baseSide * 0.22, rh + baseSide * 0.22, baseSide * 0.10);
          fg.stroke();
          // 角落印一枚小字标明穿行字元
          if (s.zoomK < 0.25) {
            fg.globalAlpha = 1 - s.zoomK / 0.25;
            fg.fillStyle = "#18181B";
            fg.font = `900 ${baseSide * 0.16}px ${FONT}`;
            fg.textAlign = "center"; fg.textBaseline = "middle";
            fg.fillText(glyph, 0, -rh / 2 - baseSide * 0.11);
          }
          fg.restore();

          g.save();
          g.globalAlpha = s.zoomK > 0.01 ? s.overlayAlpha : 1;
          g.drawImage(fgCv, 0, 0);
          g.restore();
        }

        // 入场 0.08~0.42s 由纯净前场平滑淡入字腔门框帧，零突跳
        if (inK < 0.999) {
          g.save();
          g.globalAlpha = 1 - inK;
          drawCover(g, imgFrom, "#334155", 1.02);
          g.restore();
        }
      },
    };
  },
});
