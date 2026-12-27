/* S209 尺度旅行：对准画面中心同心圆不断垂直推进缩放，借几何套嵌圆窗与右下同步跳变的比例尺，把宏观日常与微观结构连成一镜。 */
AVSLook.sample("S209", {
  duration: 8,
  create({ root, w, h, params = {} }) {
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;
    const headline = String(params.headline ?? "尺度旅行").trim();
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

    const scales = [
      { label: "10 m · 街区", col: "#1E3A8A", ring: "#60A5FA" },
      { label: "1 m · 桌面", col: "#0F766E", ring: "#5EEAD4" },
      { label: "1 cm · 叶脉", col: "#3F6212", ring: "#A3E635" },
      { label: "100 μm · 细胞", col: "#7E22CE", ring: "#D8B4FE" },
      { label: "1 nm · 分子", col: "#9F1239", ring: "#FDA4AF" },
    ];

    return {
      facts: () => ({ id: "S209", scales: scales.length }),
      seek(t) {
        const cx = w * 0.5, cy = h * 0.5;
        const prog = (t / 8) * (scales.length - 1);
        const idx = Math.min(scales.length - 1, Math.floor(prog));
        ctx.fillStyle = scales[idx].col;
        ctx.fillRect(0, 0, w, h);

        // 连续套嵌缩放圆窗
        for (let i = 0; i < scales.length; i++) {
          const rel = i - prog; // 0 表示当前主尺度
          const r = Math.min(w, h) * 0.42 * Math.pow(3.2, -rel);
          if (r < 6 * u || r > Math.max(w, h) * 2.2) continue;
          ctx.fillStyle = scales[i].col;
          ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = scales[i].ring;
          ctx.lineWidth = Math.max(2 * u, Math.min(10 * u, r * 0.03));
          ctx.stroke();

          // 内部几何结构纹样
          ctx.save();
          ctx.strokeStyle = scales[i].ring;
          ctx.globalAlpha = 0.35;
          ctx.lineWidth = 2 * u;
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2 + t * 0.25;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(a) * r * 0.35, cy + Math.sin(a) * r * 0.35);
            ctx.lineTo(cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92);
            ctx.stroke();
          }
          ctx.restore();
        }

        // 右下同步跳变比例尺
        const sbW = 240 * u, sbX = w - sbW - 54 * u, sbY = h - 78 * u;
        ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
        ctx.beginPath(); ctx.roundRect(sbX - 18 * u, sbY - 46 * u, sbW + 36 * u, 74 * u, 12 * u); ctx.fill();
        ctx.strokeStyle = "#FFFFFF"; ctx.lineWidth = 4 * u;
        ctx.beginPath(); ctx.moveTo(sbX, sbY); ctx.lineTo(sbX + sbW, sbY);
        ctx.moveTo(sbX, sbY - 10 * u); ctx.lineTo(sbX, sbY + 10 * u);
        ctx.moveTo(sbX + sbW, sbY - 10 * u); ctx.lineTo(sbX + sbW, sbY + 10 * u); ctx.stroke();
        ctx.fillStyle = "#FFFFFF";
        ctx.font = `700 ${Math.round(24 * u)}px ui-monospace, monospace`;
        ctx.textAlign = "center"; ctx.textBaseline = "bottom";
        ctx.fillText(scales[idx].label, sbX + sbW * 0.5, sbY - 12 * u);
        drawHeadlineBadge(headline, { pos: "tl", dark: true, accent: scales[idx].ring, bg: "rgba(15, 23, 42, 0.68)", border: "rgba(255, 255, 255, 0.22)" });
      },
    };
  },
});
