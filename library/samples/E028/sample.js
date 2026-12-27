/* E028 门框接景：双图透视穿门转场，门洞内直接呈现后场，四边同步擦出画幅。 */
AVSLook.sample("E028", {
  duration: 3.8,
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
    const fx = AVSLook.effects.E028.create({ seconds: p.seconds || 1.45 });
    const frameColor = p.frameColor || "#EFEAE0";
    const u = Math.min(w, h) / 1080;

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
          drawCover(g, imgFrom, "#5A5147", 1.02);
          return;
        }

        // 底层后场：随推轨自然缓慢略近，保持地面与视平线稳固
        drawCover(g, imgTo, "#1E293B", lerp(1.12, 1.0, s.pushK));

        const inK = Math.min(1, Math.max(0, (t - 0.08) / 0.37));
        if (s.wallAlpha > 0.005) {
          const dw = w * s.doorFracW;
          const dh = h * s.doorFracH;
          const dx = (w - dw) * 0.5;
          const dy = lerp(h * 0.25, (h - dh) * 0.5, s.pushK);
          const thick = lerp(18, 54, s.pushK) * u;

          // 离屏前墙：带前场画面且同步随相机微微放大推进
          fg.globalCompositeOperation = "source-over";
          fg.setTransform(1, 0, 0, 1, 0, 0);
          fg.clearRect(0, 0, w, h);
          drawCover(fg, imgFrom, "#5A5147", lerp(1.02, 1.48, s.pushK));
          // 轻微展墙氛围遮罩突出门框立体感
          fg.fillStyle = "rgba(28,24,20,0.22)";
          fg.fillRect(0, 0, w, h);

          // 门洞挖穿显示门后空间
          fg.globalCompositeOperation = "destination-out";
          fg.fillRect(dx, dy, dw, dh);

          // 门框立体厚边（两侧与门楣）
          fg.globalCompositeOperation = "source-over";
          fg.strokeStyle = frameColor;
          fg.lineWidth = thick;
          fg.strokeRect(dx - thick * 0.5, dy - thick * 0.5, dw + thick, dh + thick);

          // 内沿暗线营造门洞进深
          fg.strokeStyle = "rgba(18,16,14,0.42)";
          fg.lineWidth = Math.max(2, 5 * u);
          fg.strokeRect(dx, dy, dw, dh);

          g.save();
          g.globalAlpha = s.pushK > 0.01 ? s.wallAlpha : 1;
          g.drawImage(fgCv, 0, 0);
          g.restore();
        }

        // 入场 0.08~0.45s 由纯净前场平滑淡入门框穿景帧，零突跳
        if (inK < 0.999) {
          g.save();
          g.globalAlpha = 1 - inK;
          drawCover(g, imgFrom, "#5A5147", 1.02);
          g.restore();
        }
      },
    };
  },
});
