/* N236 先给轮廓再给内容预览样片：纯 Canvas 2D 确定性渲染，左右（竖屏上下）等时对比。 */
AVSLook.sample("N236", {
  duration: 5.6,
  create({ root, w, h, params: p, tall }) {
    const { el } = AVSLook;
    const bg = p.paper || "#EFEAE0";
    root.style.background = bg;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    const g = cv.getContext("2d");
    cv.width = w; cv.height = h;
    const u = Math.min(w, h) / 1080;
    const fx = AVSLook.effects.N236.create();
    const FONT = '"Noto Sans SC", system-ui, -apple-system, sans-serif';
    const dish = p.dish || "番茄鸡蛋面";
    const padX = 56 * u;

    function drawShimmerBox(x, y, bw, bh, r, shimmer) {
      g.save();
      g.beginPath(); g.roundRect(x, y, bw, bh, r); g.clip();
      g.fillStyle = "#E3DED3";
      g.fillRect(x, y, bw, bh);
      const gx = x - bw * 0.4 + shimmer * bw * 1.8;
      const grad = g.createLinearGradient(gx - bw * 0.25, 0, gx + bw * 0.25, 0);
      grad.addColorStop(0, "rgba(255,255,255,0)");
      grad.addColorStop(0.5, "rgba(255,255,255,0.58)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = grad;
      g.fillRect(x, y, bw, bh);
      g.restore();
    }

    function drawRecipeContent(x, y, cw, ch, aT, aI, aS12, aS3) {
      const p0 = 28 * u;
      const iw = cw - p0 * 2;
      const imgH = ch * 0.42;
      // 图片
      if (aI > 0.01) {
        g.save(); g.globalAlpha = aI;
        g.beginPath(); g.roundRect(x + p0, y + p0, iw, imgH, 16 * u); g.clip();
        g.fillStyle = "#F5E6D3"; g.fillRect(x + p0, y + p0, iw, imgH);
        const mx = x + cw / 2, my = y + p0 + imgH * 0.56;
        g.fillStyle = "#FFFFFF"; g.beginPath(); g.arc(mx, my, Math.min(iw, imgH) * 0.36, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#E68A3E"; g.beginPath(); g.arc(mx, my, Math.min(iw, imgH) * 0.29, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#DC2626";
        g.beginPath(); g.arc(mx - 24 * u, my - 10 * u, 16 * u, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.arc(mx + 22 * u, my + 12 * u, 14 * u, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#FDE047";
        g.beginPath(); g.ellipse(mx + 14 * u, my - 16 * u, 22 * u, 14 * u, 0.4, 0, Math.PI * 2); g.fill();
        g.restore();
      }
      // 标题两行
      const ty = y + p0 + imgH + 34 * u;
      if (aT > 0.01) {
        g.save(); g.globalAlpha = aT;
        g.fillStyle = "#1C1917"; g.textAlign = "left"; g.textBaseline = "middle";
        g.font = `900 ${34 * u}px ${FONT}`;
        g.fillText(dish, x + p0, ty + 16 * u, iw);
        g.fillStyle = "#78716C"; g.font = `400 ${20 * u}px ${FONT}`;
        g.fillText("15 分钟家常快手 · 暖胃鲜汤", x + p0, ty + 56 * u, iw);
        g.restore();
      }
      // 三行步骤
      const sy = ty + 96 * u;
      const rowH = (y + ch - p0 - sy) / 3;
      const steps = ["1. 番茄切块炒出红汤", "2. 倒入清水煮沸下挂面", "3. 淋蛋液撒葱花出锅"];
      steps.forEach((txt, i) => {
        const a = i < 2 ? aS12 : aS3;
        if (a <= 0.01) return;
        g.save(); g.globalAlpha = a;
        g.fillStyle = "#44403C"; g.textAlign = "left"; g.textBaseline = "middle";
        g.font = `400 ${22 * u}px ${FONT}`;
        g.fillText(txt, x + p0, sy + i * rowH + rowH * 0.45, iw);
        g.restore();
      });
    }

    return {
      facts: () => ({ interactive: true, states: 6 }),
      seek(t) {
        const s = fx.sample(t);
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.fillStyle = bg;
        g.fillRect(0, 0, w, h);

        // 顶部标题与状态徽标
        g.fillStyle = "#1C1917";
        g.font = `900 ${40 * u}px ${FONT}`; g.textAlign = "left"; g.textBaseline = "middle";
        g.fillText("先给轮廓再给内容", padX, (tall ? 104 : 84) * u);
        const bCol = s.state === "error" ? "#D97706" : s.leftReady > 0.5 ? "#15803D" : "#57534E";
        g.font = `900 ${22 * u}px ${FONT}`;
        const bw = g.measureText(s.badge).width + 40 * u;
        const bh = 44 * u;
        const by = (tall ? 104 : 84) * u;
        g.beginPath(); g.roundRect(w - padX - bw, by - bh / 2, bw, bh, bh / 2);
        g.fillStyle = `${bCol}18`; g.fill();
        g.strokeStyle = `${bCol}66`; g.lineWidth = 2 * u; g.stroke();
        g.fillStyle = bCol; g.textAlign = "center";
        g.fillText(s.badge, w - padX - bw / 2, by + 1 * u);

        // 中线
        g.strokeStyle = "#D8D2C6"; g.lineWidth = 2 * u;
        g.beginPath();
        if (tall) { g.moveTo(padX, h * 0.525); g.lineTo(w - padX, h * 0.525); }
        else { g.moveTo(w / 2, 134 * u); g.lineTo(w / 2, h - 42 * u); }
        g.stroke();

        const cW = tall ? w - padX * 2 : (w - padX * 3) / 2;
        const cH = tall ? h * 0.36 : h - 220 * u;
        const lX = padX, lY = tall ? 156 * u : 176 * u;
        const rX = tall ? padX : w / 2 + padX / 2, rY = tall ? h * 0.555 : 176 * u;

        // 卡片小标签
        g.fillStyle = "#57534E"; g.textAlign = "left";
        g.font = `900 ${22 * u}px ${FONT}`;
        g.fillText("传统转圈加载（白屏干等）", lX, lY - 18 * u);
        g.fillStyle = "#15803D";
        g.fillText("同位骨架屏（零位移分步填入）", rX, rY - 18 * u);

        // 左卡（白屏转圈 -> 结尾一次性冒出）
        g.beginPath(); g.roundRect(lX, lY, cW, cH, 22 * u);
        g.fillStyle = "#FFFFFF"; g.fill();
        g.strokeStyle = "#DDD6C8"; g.lineWidth = 2 * u; g.stroke();
        if (s.leftReady < 0.99) {
          g.save();
          g.globalAlpha = 1 - s.leftReady;
          const spX = lX + cW / 2, spY = lY + cH / 2;
          g.strokeStyle = "#E5E7EB"; g.lineWidth = 6 * u;
          g.beginPath(); g.arc(spX, spY, 32 * u, 0, Math.PI * 2); g.stroke();
          g.strokeStyle = "#78716C"; g.lineCap = "round";
          g.beginPath(); g.arc(spX, spY, 32 * u, t * 5.2, t * 5.2 + Math.PI * 0.65); g.stroke();
          g.restore();
        }
        drawRecipeContent(lX, lY, cW, cH, s.leftReady, s.leftReady, s.leftReady, s.leftReady);

        // 右卡（同位骨架块 + 周期扫光 + 原地叠入）
        g.beginPath(); g.roundRect(rX, rY, cW, cH, 22 * u);
        g.fillStyle = "#FFFFFF"; g.fill();
        g.strokeStyle = s.err > 0.1 ? "#D97706" : "#DDD6C8"; g.lineWidth = (s.err > 0.1 ? 3 : 2) * u; g.stroke();

        const p0 = 28 * u, iw = cW - p0 * 2, imgH = cH * 0.42;
        const ty = rY + p0 + imgH + 34 * u, sy = ty + 96 * u;
        const rowH = (rY + cH - p0 - sy) / 3;
        if (s.aImg < 0.99) drawShimmerBox(rX + p0, rY + p0, iw, imgH, 16 * u, s.shimmer);
        if (s.aTitle < 0.99) {
          drawShimmerBox(rX + p0, ty, iw * 0.56, 28 * u, 8 * u, s.shimmer);
          drawShimmerBox(rX + p0, ty + 42 * u, iw * 0.72, 18 * u, 6 * u, s.shimmer);
        }
        if (s.aStep12 < 0.99) {
          drawShimmerBox(rX + p0, sy + rowH * 0.2, iw * 0.84, 20 * u, 6 * u, s.shimmer);
          drawShimmerBox(rX + p0, sy + rowH * 1.2, iw * 0.76, 20 * u, 6 * u, s.shimmer);
        }
        if (s.aStep3 < 0.99) {
          drawShimmerBox(rX + p0, sy + rowH * 2.2, iw * 0.68, 20 * u, 6 * u, s.shimmer);
        }
        drawRecipeContent(rX, rY, cW, cH, s.aTitle, s.aImg, s.aStep12, s.aStep3);
      },
    };
  },
});
