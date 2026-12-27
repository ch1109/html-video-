/* S231 章节门户：左文右点呼吸扩张盖满全屏，经章节标题定格后门户开启露出完整新画面。 */
AVSLook.sample("S231", {
  duration: 4.0,
  async create({ root, w, h, params: p }) {
    const { el, lerp } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0, width: "100%", height: "100%" }, null, "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");

    const loadImg = async (src) => {
      if (!src || typeof Image === "undefined") return null;
      const img = new Image();
      img.src = src;
      await img.decode();
      return img;
    };
    const [imgFrom, imgTo] = await Promise.all([loadImg(p.from), loadImg(p.to)]);
    const fx = AVSLook.effects.S231.create({ seconds: p.seconds || 0.95 });
    const accent = p.accentColor || "#C8503F";
    const chNo = p.chapterNo || "第二章";
    const chTitle = p.chapterTitle || "海与光";
    const u = Math.min(w, h) / 1080;
    const FONT = '"Noto Sans SC", system-ui, sans-serif';

    function drawCover(img, fallback, zoom) {
      if (img && img.width && img.height) {
        const k = Math.max(w / img.width, h / img.height) * zoom;
        g.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k);
      } else {
        g.fillStyle = fallback;
        g.fillRect(0, 0, w, h);
      }
    }

    return {
      seek(t) {
        const s = fx.sample(t);
        g.setTransform(1, 0, 0, 1, 0, 0);

        // 底层：阶段 1 显示前场，扩圆完毕后切换到后场
        if (s.revealTo > 0.001) {
          drawCover(imgTo, "#2F5F6A", 1.04 - 0.04 * s.revealTo);
        } else {
          drawCover(imgFrom, "#F4E8D4", 1.02 + 0.03 * s.progress);
        }

        // 左文右点轻压暗条（前段引导读章节门户）
        const dotX = w * 0.72, dotY = h * 0.50;
        const maxR = Math.hypot(Math.max(dotX, w - dotX), Math.max(dotY, h - dotY)) + 24 * u;
        if (s.cardIn > 0.01 && s.revealTo < 0.01) {
          g.save();
          g.globalAlpha = s.cardIn * (1 - s.expand * 0.85);
          g.fillStyle = "rgba(244,232,212,0.82)";
          g.fillRect(0, 0, w, h);
          g.fillStyle = accent;
          g.textAlign = "left"; g.textBaseline = "middle";
          g.font = `400 ${32 * u}px ${FONT}`;
          g.fillText("CHAPTER · 01", w * 0.12, h * 0.40);
          g.fillStyle = "#2A211C";
          g.font = `900 ${92 * u}px ${FONT}`;
          g.fillText("序幕", w * 0.12, h * 0.53);
          g.restore();
        }

        // 门户色圆：呼吸 → 扩张盖满全屏 → 随后向内收开（反向圆孔）露出后场
        if (s.revealTo < 0.995) {
          g.save();
          if (s.revealTo <= 0.001) {
            const baseR = 46 * u * s.breath;
            const r = lerp(baseR, maxR, s.expand);
            g.globalAlpha = s.cardIn;
            g.fillStyle = accent;
            g.beginPath(); g.arc(dotX, dotY, r, 0, Math.PI * 2); g.fill();
          } else {
            // 用 evenodd 挖出不断扩大的清晰圆形窗，揭示后场画面
            const holeR = lerp(0, maxR, s.revealTo);
            g.beginPath();
            g.rect(0, 0, w, h);
            g.arc(w * 0.5, h * 0.5, holeR, 0, Math.PI * 2, true);
            g.fillStyle = accent;
            g.fill("evenodd");
          }
          g.restore();
        }

        // 新章节平色标题（随门户盖满显出，随后在揭开后场时平滑淡出）
        if (s.titleIn > 0.01 && s.revealTo < 0.72) {
          const alpha = s.titleIn * (1 - Math.min(1, s.revealTo / 0.55));
          g.save();
          g.globalAlpha = alpha;
          g.fillStyle = "#FFF7EC";
          g.textAlign = "left"; g.textBaseline = "middle";
          g.font = `400 ${36 * u}px ${FONT}`;
          g.fillText(chNo, w * 0.12, h * 0.40);
          g.font = `900 ${108 * u}px ${FONT}`;
          g.fillText(chTitle, w * 0.12, h * 0.54, w * 0.76);
          // 下一章预埋小白圆点
          g.beginPath(); g.arc(w * 0.78, h * 0.52, 22 * u, 0, Math.PI * 2); g.fill();
          g.restore();
        }
      },
    };
  },
});
