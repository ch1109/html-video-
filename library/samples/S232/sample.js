/* S232 折页说明书：五折说明纸从细条拉开，步骤图标依次可读，随后四个折面翻成彩色，留下通电和完成的重点。 */
AVSLook.sample("S232", {
  duration: 8,
  create({ root, w, h, params = {} }) {
    const { ease, seg, lerp } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;
    const headline = String(params.headline ?? "折页说明书").trim();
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

    const panels = [
      { step: "01", title: "开箱", icon: "□", tint: "#DBEAFE", key: false },
      { step: "02", title: "装卡", icon: "▤", tint: "#E0E7FF", key: false },
      { step: "03", title: "通电", icon: "⚡", tint: "#FEF08A", key: true },
      { step: "04", title: "配对", icon: "◎", tint: "#D1FAE5", key: false },
      { step: "05", title: "完成", icon: "✓", tint: "#FECDD3", key: true },
    ];

    return {
      facts: () => ({ id: "S232", folds: 5 }),
      seek(t) {
        ctx.fillStyle = "#ECEAE4";
        ctx.fillRect(0, 0, w, h);

        const openK = seg(t, 0.3, 3.0, ease.out5);
        const colorK = seg(t, 4.0, 6.2, ease.io);

        const maxTotalW = w * 0.88;
        const curTotalW = lerp(w * 0.14, maxTotalW, openK);
        const pw = curTotalW / 5;
        const ph = Math.min(h * 0.62, pw * 2.1);
        const x0 = (w - curTotalW) * 0.5;
        const y0 = (h - ph) * 0.5;

        panels.forEach((p, i) => {
          const px = x0 + i * pw;
          const foldShade = i % 2 === 0 ? 0 : 0.05;
          const colored = i !== 0 && colorK > 0.05;
          ctx.fillStyle = colored ? p.tint : (foldShade ? "#F3EFE7" : "#FFFDF9");
          ctx.strokeStyle = p.key && colorK > 0.5 ? "#DC2626" : "#C7C0B5";
          ctx.lineWidth = (p.key && colorK > 0.5 ? 5 : 2) * u;
          ctx.fillRect(px, y0, pw, ph);
          ctx.strokeRect(px, y0, pw, ph);

          if (openK > 0.45) {
            ctx.save();
            ctx.globalAlpha = seg(openK, 0.45, 0.95, ease.out);
            ctx.fillStyle = p.key && colorK > 0.5 ? "#DC2626" : "#334155";
            ctx.font = `900 ${Math.round(pw * 0.24)}px ui-monospace, monospace`;
            ctx.textAlign = "center"; ctx.textBaseline = "top";
            ctx.fillText(p.step, px + pw * 0.5, y0 + 26 * u);

            ctx.font = `900 ${Math.round(pw * 0.42)}px -apple-system, sans-serif`;
            ctx.textBaseline = "middle";
            ctx.fillText(p.icon, px + pw * 0.5, y0 + ph * 0.50);

            ctx.font = `800 ${Math.round(pw * 0.22)}px -apple-system, "PingFang SC", sans-serif`;
            ctx.textBaseline = "bottom";
            ctx.fillText(p.title, px + pw * 0.5, y0 + ph - 28 * u);
            ctx.restore();
          }
        });
        drawHeadlineBadge(headline, { pos: "tl", dark: false, accent: "#DC2626", bg: "rgba(255, 253, 249, 0.85)", border: "rgba(100, 116, 139, 0.22)" });
      },
    };
  },
});
