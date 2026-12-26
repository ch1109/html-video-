/* N238 拨一下就到晚上预览样片（确定性 Canvas 2D，圆形 clip 扩散切换日夜）。 */
AVSLook.sample("N238", {
  duration: 5.0,
  create({ root, w, h, params: p }) {
    const { el } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    const g = cv.getContext("2d");
    cv.width = w; cv.height = h;
    const u = Math.min(w, h) / 1080;
    const fx = AVSLook.effects.N238.create();
    const padX = 86 * u;
    const drawScene = (isNight) => {
      g.fillStyle = isNight ? (p.nightBg || "#111827") : (p.dayBg || "#DCEEF5");
      g.fillRect(0, 0, w, h * 0.62);
      g.fillStyle = isNight ? "#16202E" : "#8FA982";
      g.fillRect(0, h * 0.62, w, h * 0.38);
      // 屋舍剪影
      const houses = [0.16, 0.32, 0.50, 0.68, 0.84];
      houses.forEach((rx, i) => {
        const hw = 110 * u, hh = (130 + (i % 2) * 32) * u;
        const hx = w * rx - hw / 2, hy = h * 0.62 - hh;
        g.fillStyle = isNight ? "#263144" : "#F3EDE0";
        g.fillRect(hx, hy, hw, hh);
        g.fillStyle = isNight ? "#1B2434" : (i % 2 ? "#526A7F" : "#CF6C53");
        g.beginPath(); g.moveTo(hx - 12 * u, hy); g.lineTo(hx + hw / 2, hy - 56 * u); g.lineTo(hx + hw + 12 * u, hy); g.closePath(); g.fill();
        g.fillStyle = isNight ? "#FBBF24" : "#89A8BA";
        g.fillRect(hx + 22 * u, hy + 34 * u, 24 * u, 28 * u);
        g.fillRect(hx + hw - 46 * u, hy + 34 * u, 24 * u, 28 * u);
      });
      // 标题
      g.fillStyle = isNight ? "#F1F5F9" : "#1E293B";
      g.font = `900 ${48 * u}px "Noto Sans SC"`;
      g.textAlign = "left"; g.textBaseline = "middle";
      g.fillText(p.brand || "小镇天气", padX, 110 * u);
      // 底部天气卡
      const cols = 3, gap = 28 * u, cw = (w - padX * 2 - gap * 2) / cols;
      ["早上 12 度", "下午 19 度", "夜里 9 度"].forEach((txt, i) => {
        const x = padX + i * (cw + gap), y = h * 0.68;
        g.beginPath(); g.roundRect(x, y, cw, 160 * u, 18 * u);
        g.fillStyle = isNight ? "#1E293B" : "#FFFFFF"; g.fill();
        g.fillStyle = isNight ? "#F1F5F9" : "#1E293B";
        g.font = `900 ${34 * u}px "Noto Sans SC"`;
        g.fillText(txt, x + 32 * u, y + 66 * u);
        g.fillStyle = isNight ? "#94A3B8" : "#64748B";
        g.font = `400 ${24 * u}px "Noto Sans SC"`;
        g.fillText(isNight ? "窗灯已亮 · 夜间" : "微风晴朗 · 白天", x + 32 * u, y + 116 * u);
      });
    };
    return {
      facts: () => ({ interactive: true, states: 6 }),
      seek(t) {
        const s = fx.sample(t);
        g.clearRect(0, 0, w, h);
        drawScene(false);
        const sx = w - padX - 66 * u, sy = 110 * u;
        const maxR = Math.hypot(w, h);
        if (s.prog > 0.001) {
          g.save();
          g.beginPath(); g.arc(sx, sy, maxR * s.prog, 0, Math.PI * 2); g.clip();
          drawScene(true);
          g.restore();
        }
        // 开关本体
        g.beginPath(); g.roundRect(w - padX - 132 * u, sy - 34 * u, 132 * u, 68 * u, 34 * u);
        g.fillStyle = s.prog > 0.5 ? "#1E293B" : "#FFFFFF"; g.fill();
        g.strokeStyle = s.prog > 0.5 ? "#64748B" : "#94A3B8"; g.lineWidth = 3 * u; g.stroke();
        const kx = w - padX - 98 * u + (s.prog * 64 + s.hover * 8) * u;
        g.beginPath(); g.arc(kx, sy, 25 * u, 0, Math.PI * 2);
        g.fillStyle = s.prog > 0.5 ? "#38BDF8" : "#FBBF24"; g.fill();

        if (s.err > 0.05) {
          g.save();
          g.globalAlpha = s.err;
          g.beginPath(); g.roundRect(padX, 174 * u, w - padX * 2, 64 * u, 12 * u);
          g.fillStyle = "#FEF2F2"; g.fill();
          g.strokeStyle = "#EF4444"; g.lineWidth = 2.5 * u; g.stroke();
          g.fillStyle = "#991B1B"; g.textAlign = "center";
          g.font = `900 ${26 * u}px "Noto Sans SC"`;
          g.fillText("「极夜模式」暂未开放，请仅在白天与夜间之间切换", w / 2, 206 * u);
          g.restore();
        }
      },
    };
  },
});
