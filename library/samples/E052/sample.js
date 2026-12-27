/* E052 图标扩幕：标题尾端小图标脱离放大至覆盖四角，收束露出完整后场。 */
AVSLook.sample("E052", {
  duration: 3.8,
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
    const fx = AVSLook.effects.E052.create({ seconds: p.seconds || 0.72 });
    const iconColor = p.iconColor || "#C8503F";
    const headline = p.headline || "下一幕";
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

        // 盖满之前展示前场，盖满后底层切换为后场
        if (s.reveal > 0.001) {
          drawCover(imgTo, "#2F5F6A", 1.05 - 0.05 * s.reveal);
        } else {
          drawCover(imgFrom, "#F4E8D4", 1.02 + 0.03 * s.progress);
        }

        // 前段轻压底条 + 标题 + 末尾小圆点
        if (s.intro > 0.01 && s.reveal < 0.01) {
          g.save();
          g.globalAlpha = s.intro * (1 - s.expand * 0.9);
          g.fillStyle = "rgba(24,20,18,0.42)";
          g.fillRect(0, 0, w, h);
          g.fillStyle = "#FFF9F0";
          g.font = `900 ${106 * u}px ${FONT}`;
          g.textAlign = "left"; g.textBaseline = "middle";
          g.fillText(headline, w * 0.14, h * 0.50);
          g.restore();
        }

        // 计算图标起点（标题末尾偏下）并向中心滑移后扩满四角
        const startX = w * 0.56, startY = h * 0.64;
        const cx = lerp(startX, w * 0.5, s.drift);
        const cy = lerp(startY, h * 0.5, s.drift);
        const diagR = Math.hypot(w, h) * 0.62;

        if (s.reveal <= 0.001) {
          const r = lerp(38 * u * s.breath, diagR, s.expand);
          g.save();
          g.globalAlpha = s.intro;
          g.fillStyle = iconColor;
          g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
          g.restore();
        } else if (s.reveal < 0.995) {
          // 盖满色幕向四周退开揭晓完整后场
          const holeR = lerp(0, diagR, s.reveal);
          g.save();
          g.beginPath();
          g.rect(0, 0, w, h);
          g.arc(w * 0.5, h * 0.5, holeR, 0, Math.PI * 2, true);
          g.fillStyle = iconColor;
          g.fill("evenodd");
          g.restore();
        }
      },
    };
  },
});
