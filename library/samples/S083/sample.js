/* S083 生成艺术：严整深色网格填入克制明快色与有限基础几何模块，固定随机种子按斜线铺开，各格错峰旋转90度拼出新图案。 */
AVSLook.sample("S083", {
  duration: 8,
  create({ root, w, h, params = {}, wide }) {
    const { rng, ease, seg } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const headline = String(params.headline ?? "生成艺术").trim();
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

    const cols = wide ? 8 : 5;
    const rows = wide ? 5 : 8;
    const rd = rng(8302);
    const palette = ["#F97316", "#38BDF8", "#FACC15", "#F43F5E", "#34D399", "#E2E8F0"];
    const cells = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        cells.push({
          r, c, diag: r + c,
          kind: Math.floor(rd() * 3),
          col1: palette[Math.floor(rd() * palette.length)],
          col2: palette[Math.floor(rd() * palette.length)],
          baseRot: Math.floor(rd() * 4),
        });
      }
    }

    return {
      facts: () => ({ id: "S083", cols, rows }),
      seek(t) {
        ctx.fillStyle = "#0F141E";
        ctx.fillRect(0, 0, w, h);

        const cellSize = Math.min((w * 0.88) / cols, (h * 0.88) / rows);
        const ox = (w - cellSize * cols) * 0.5;
        const oy = (h - cellSize * rows) * 0.5;

        cells.forEach((cell) => {
          const popK = seg(t, cell.diag * 0.12, cell.diag * 0.12 + 0.5, ease.out5);
          if (popK <= 0.01) return;
          const rot1 = seg(t, 2.2 + cell.diag * 0.14, 2.9 + cell.diag * 0.14, ease.io);
          const rot2 = seg(t, 4.8 + cell.diag * 0.14, 5.5 + cell.diag * 0.14, ease.io);
          const ang = (cell.baseRot + rot1 + rot2) * (Math.PI / 2);

          const cx = ox + (cell.c + 0.5) * cellSize;
          const cy = oy + (cell.r + 0.5) * cellSize;
          const s = cellSize * 0.94 * popK;

          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(ang);
          ctx.fillStyle = "#182132";
          ctx.fillRect(-s * 0.5, -s * 0.5, s, s);

          if (cell.kind === 0) {
            // 四分之一扇形
            ctx.fillStyle = cell.col1;
            ctx.beginPath();
            ctx.moveTo(-s * 0.5, -s * 0.5);
            ctx.arc(-s * 0.5, -s * 0.5, s, 0, Math.PI * 0.5);
            ctx.closePath(); ctx.fill();
          } else if (cell.kind === 1) {
            // 对角双三角
            ctx.fillStyle = cell.col1;
            ctx.beginPath(); ctx.moveTo(-s * 0.5, -s * 0.5); ctx.lineTo(s * 0.5, -s * 0.5); ctx.lineTo(-s * 0.5, s * 0.5); ctx.closePath(); ctx.fill();
            ctx.fillStyle = cell.col2;
            ctx.beginPath(); ctx.arc(s * 0.2, s * 0.2, s * 0.22, 0, Math.PI * 2); ctx.fill();
          } else {
            // 双半圆拼花
            ctx.fillStyle = cell.col1;
            ctx.beginPath(); ctx.arc(-s * 0.5, 0, s * 0.45, -Math.PI * 0.5, Math.PI * 0.5); ctx.fill();
            ctx.fillStyle = cell.col2;
            ctx.beginPath(); ctx.arc(s * 0.5, 0, s * 0.45, Math.PI * 0.5, Math.PI * 1.5); ctx.fill();
          }
          ctx.restore();
        });
        drawHeadlineBadge(headline, { pos: "bl", dark: true, accent: "#F97316", bg: "rgba(15, 20, 30, 0.82)", border: "rgba(226, 232, 240, 0.24)" });
      },
    };
  },
});
