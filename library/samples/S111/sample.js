/* S111 流场丝线：四百多条细短线沿看不见的曲流前进，暖金和珊瑚线汇向右上，如风吹过丝绸。 */
AVSLook.sample("S111", {
  duration: 8,
  create({ root, w, h, params = {} }) {
    const { rng } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;
    const headline = String(params.headline ?? "流场丝线").trim();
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

    const rd = rng(1119);
    const count = 420;
    const strands = Array.from({ length: count }, (_, i) => ({
      x0: rd(),
      y0: rd(),
      speed: 0.08 + rd() * 0.09,
      len: (32 + rd() * 44) * u,
      warm: i % 2 === 0,
      alpha: 0.35 + rd() * 0.55,
    }));

    const fieldAngle = (nx, ny, t) => {
      const base = -0.52; // 汇向右上
      return base + Math.sin(nx * 4.2 + ny * 2.8 + t * 0.6) * 0.48 + Math.cos(ny * 5.0 - t * 0.45) * 0.25;
    };

    return {
      facts: () => ({ id: "S111", strands: count }),
      seek(t) {
        const bg = ctx.createLinearGradient(0, h, w, 0);
        bg.addColorStop(0, "#140E1A");
        bg.addColorStop(1, "#231524");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        ctx.lineCap = "round";
        for (const s of strands) {
          let nx = (s.x0 + t * s.speed * 0.85) % 1.08 - 0.04;
          let ny = ((s.y0 - t * s.speed * 0.48) % 1.08 + 1.08) % 1.08 - 0.04;
          const x1 = nx * w;
          const y1 = ny * h;
          const ang1 = fieldAngle(nx, ny, t);
          const mx = x1 + Math.cos(ang1) * s.len * 0.5;
          const my = y1 + Math.sin(ang1) * s.len * 0.5;
          const ang2 = fieldAngle(mx / w, my / h, t);
          const x2 = mx + Math.cos(ang2) * s.len * 0.5;
          const y2 = my + Math.sin(ang2) * s.len * 0.5;

          ctx.strokeStyle = s.warm ? `rgba(248, 200, 96, ${s.alpha})` : `rgba(244, 114, 108, ${s.alpha})`;
          ctx.lineWidth = 2.2 * u;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.quadraticCurveTo(mx, my, x2, y2);
          ctx.stroke();
        }
        drawHeadlineBadge(headline, { pos: "bl", dark: true, accent: "#F8C860", bg: "rgba(20, 14, 26, 0.72)", border: "rgba(248, 200, 96, 0.34)" });
      },
    };
  },
});
