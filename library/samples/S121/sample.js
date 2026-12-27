/* S121 毛线缠绕：粉红毛线从左下线团引出，沿心形绕成花边外圈，再一圈圈向内织满心口。 */
AVSLook.sample("S121", {
  duration: 8,
  create({ root, w, h, params = {} }) {
    const { ease, seg } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;
    const headline = String(params.headline ?? "毛线缠绕").trim();
    const drawHeadlineBadge = (text, { pos = "tl", dark = true, accent = "#F8C860", bg = null, border = null, ink = null, dy = 0 } = {}) => {
      if (!text) return;
      const pad = Math.round(Math.min(w, h) * 0.045);
      const maxTextW = w * 0.42;
      let fs = Math.round(Math.max(15, Math.min(34, Math.min(w, h) * 0.028)));
      const family = '-apple-system, "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif';
      ctx.save();
      ctx.font = `700 ${fs}px ${family}`;
      let tw = ctx.measureText(text).width;
      if (tw > maxTextW && tw > 0) {
        fs = Math.max(12, Math.floor(fs * (maxTextW / tw)));
        ctx.font = `700 ${fs}px ${family}`;
        tw = Math.min(ctx.measureText(text).width, maxTextW);
      }
      const dotR = Math.max(3, Math.round(fs * 0.17));
      const gap = Math.round(fs * 0.45);
      const hPad = Math.round(fs * 0.72);
      const vPad = Math.round(fs * 0.42);
      const bh = fs + vPad * 2;
      const bw = Math.min(w - pad * 2, hPad * 2 + dotR * 2 + gap + tw);
      const bx = pad;
      const by = (pos === "bl" ? h - pad - bh : pad) + dy;
      ctx.fillStyle = bg || (dark ? "rgba(15, 20, 30, 0.74)" : "rgba(255, 252, 248, 0.82)");
      ctx.strokeStyle = border || (dark ? "rgba(255, 255, 255, 0.18)" : "rgba(30, 41, 59, 0.16)");
      ctx.lineWidth = Math.max(1, Math.round(fs * 0.06));
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, bh * 0.5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(bx + hPad + dotR, by + bh * 0.5, dotR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = ink || (dark ? "#F8FAFC" : "#1E293B");
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(text, bx + hPad + dotR * 2 + gap, by + bh * 0.5 + 0.5, maxTextW);
      ctx.restore();
    };

    const cx = w * 0.52;
    const cy = h * 0.46;
    const scale = Math.min(w, h) * 0.019;
    const ballX = w * 0.16;
    const ballY = h * 0.80;

    // 预生成心形螺线路径点
    const pts = [];
    const rings = 7;
    const stepsPerRing = 96;
    for (let r = 0; r < rings; r++) {
      for (let i = 0; i < stepsPerRing; i++) {
        const frac = (r * stepsPerRing + i) / (rings * stepsPerRing);
        const a = (i / stepsPerRing) * Math.PI * 2;
        const shrink = 1 - frac * 0.88;
        const lace = r === 0 ? 1 + Math.sin(a * 16) * 0.065 : 1;
        const hx = 16 * Math.pow(Math.sin(a), 3) * scale * shrink * lace;
        const hy = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * scale * shrink * lace;
        pts.push({ x: cx + hx, y: cy + hy });
      }
    }

    return {
      facts: () => ({ id: "S121", points: pts.length }),
      seek(t) {
        ctx.fillStyle = "#FFF7F3";
        ctx.fillRect(0, 0, w, h);

        // 柔和针织底纹点
        ctx.fillStyle = "rgba(232, 150, 170, 0.12)";
        const gap = 42 * u;
        for (let y = gap; y < h; y += gap) {
          for (let x = gap; x < w; x += gap) {
            ctx.beginPath(); ctx.arc(x, y, 2 * u, 0, Math.PI * 2); ctx.fill();
          }
        }

        const prog = seg(t, 0.3, 7.2, ease.io);
        const count = Math.max(2, Math.floor(pts.length * prog));
        const tip = pts[count - 1];

        // 左下毛线团（随消耗略微缩小）
        const ballR = (68 - prog * 18) * u;
        ctx.save();
        ctx.translate(ballX, ballY);
        ctx.fillStyle = "#E85D88";
        ctx.beginPath(); ctx.arc(0, 0, ballR, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#FF9EBA";
        ctx.lineWidth = 4 * u;
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath();
          ctx.arc(0, 0, ballR * 0.82, i * 0.5, i * 0.5 + 1.8);
          ctx.stroke();
        }
        ctx.restore();

        // 从线团到当前织针的引线
        ctx.strokeStyle = "#F06A93";
        ctx.lineWidth = 6 * u;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(ballX + ballR * 0.6, ballY - ballR * 0.4);
        ctx.quadraticCurveTo(w * 0.28, h * 0.78, tip.x, tip.y);
        ctx.stroke();

        // 已织出的心形毛线
        ctx.save();
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.strokeStyle = "#D94372";
        ctx.lineWidth = 10 * u;
        ctx.beginPath();
        for (let i = 0; i < count; i++) {
          if (i === 0) ctx.moveTo(pts[i].x, pts[i].y); else ctx.lineTo(pts[i].x, pts[i].y);
        }
        ctx.stroke();
        ctx.strokeStyle = "#FF8FB1";
        ctx.lineWidth = 4.2 * u;
        ctx.setLineDash([10 * u, 8 * u]);
        ctx.stroke();
        ctx.restore();

        // 织针亮点
        ctx.fillStyle = "#FFF0F5";
        ctx.beginPath(); ctx.arc(tip.x, tip.y, 7 * u, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#C93566";
        ctx.lineWidth = 3 * u;
        ctx.stroke();
        drawHeadlineBadge(headline, { pos: "tl", dark: false, accent: "#D94372", bg: "rgba(255, 247, 243, 0.86)", border: "rgba(217, 67, 114, 0.24)", ink: "#4A2535" });
      },
    };
  },
});
