/* S119 曼陀罗绽放：中心白粉小点向外依次开出金、橙、玫红、紫、青五层花瓣，像曼陀罗慢慢绽放。 */
AVSLook.sample("S119", {
  duration: 7,
  create({ root, w, h, params = {} }) {
    const { ease, seg, lerp } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;
    const headline = String(params.headline ?? "曼陀罗绽放").trim();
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

    const layers = [
      { count: 24, r: 380, len: 115, wid: 34, color: "#32D2C8", stroke: "#B4FFF9", start: 3.4, dir: 1 },
      { count: 20, r: 305, len: 105, wid: 36, color: "#8C54E8", stroke: "#DAC7FF", start: 2.6, dir: -1 },
      { count: 16, r: 230, len: 92, wid: 36, color: "#E64082", stroke: "#FFC2DA", start: 1.8, dir: 1 },
      { count: 12, r: 158, len: 78, wid: 32, color: "#F58634", stroke: "#FFE1B8", start: 1.0, dir: -1 },
      { count: 8,  r: 92,  len: 60, wid: 26, color: "#F7C948", stroke: "#FFF4C4", start: 0.35, dir: 1 },
    ];

    const drawPetal = (len, wid) => {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(len * 0.35, -wid, len * 0.78, -wid * 0.72, len, 0);
      ctx.bezierCurveTo(len * 0.78, wid * 0.72, len * 0.35, wid, 0, 0);
      ctx.closePath();
    };

    return {
      facts: () => ({ id: "S119", layers: 5 }),
      seek(t) {
        const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 10 * u, w * 0.5, h * 0.5, Math.max(w, h) * 0.65);
        bg.addColorStop(0, "#1D132B");
        bg.addColorStop(1, "#0B0714");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        const cx = w * 0.5, cy = h * 0.5;
        const scaleFit = Math.min(w, h) / 1080;

        for (const L of layers) {
          const k = seg(t, L.start, L.start + 1.35, ease.out5);
          if (k <= 0.005) continue;
          const spin = L.dir * t * 0.14;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(spin);
          ctx.globalAlpha = Math.min(1, k * 1.4);
          for (let i = 0; i < L.count; i++) {
            const ang = (i / L.count) * Math.PI * 2;
            ctx.save();
            ctx.rotate(ang);
            ctx.translate((L.r * 0.45 * k) * scaleFit, 0);
            drawPetal(L.len * k * scaleFit, L.wid * k * scaleFit);
            ctx.fillStyle = L.color;
            ctx.fill();
            ctx.strokeStyle = L.stroke;
            ctx.lineWidth = 1.6 * u;
            ctx.stroke();
            ctx.restore();
          }
          ctx.restore();
        }

        // 中心白粉小点
        const cK = seg(t, 0, 0.5, ease.back);
        ctx.fillStyle = "#FFF0F5";
        ctx.beginPath();
        ctx.arc(cx, cy, lerp(4, 24, cK) * u, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#FF9EBC";
        ctx.beginPath();
        ctx.arc(cx, cy, lerp(2, 11, cK) * u, 0, Math.PI * 2);
        ctx.fill();
        drawHeadlineBadge(headline, { pos: "bl", dark: true, accent: "#F7C948", bg: "rgba(15, 10, 28, 0.76)", border: "rgba(218, 199, 255, 0.28)" });
      },
    };
  },
});
