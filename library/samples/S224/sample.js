/* S224 滚珠分拣厂：红蓝黄小球从透明漏斗落下，经过会转的拨片，沿左右斜轨或中间落进甲、乙、丙三个槽。 */
AVSLook.sample("S224", {
  duration: 8,
  create({ root, w, h, params = {} }) {
    const { lerp, clamp } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;
    const headline = String(params.headline ?? "滚珠分拣厂").trim();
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

    const balls = [
      { col: "#EF4444", slot: 0, t0: 0.2 },
      { col: "#3B82F6", slot: 1, t0: 1.5 },
      { col: "#FACC15", slot: 2, t0: 2.8 },
      { col: "#EF4444", slot: 0, t0: 4.1 },
      { col: "#3B82F6", slot: 1, t0: 5.4 },
    ];

    return {
      facts: () => ({ id: "S224", bins: ["甲", "乙", "丙"] }),
      seek(t) {
        ctx.fillStyle = "#181C24";
        ctx.fillRect(0, 0, w, h);

        const cx = w * 0.5;
        const binX = [w * 0.24, w * 0.50, w * 0.76];
        const binY = h * 0.80;

        // 透明漏斗
        ctx.fillStyle = "rgba(186, 230, 253, 0.16)";
        ctx.strokeStyle = "rgba(186, 230, 253, 0.55)";
        ctx.lineWidth = 4 * u;
        ctx.beginPath();
        ctx.moveTo(cx - 110 * u, h * 0.10); ctx.lineTo(cx + 110 * u, h * 0.10);
        ctx.lineTo(cx + 26 * u, h * 0.28); ctx.lineTo(cx - 26 * u, h * 0.28);
        ctx.closePath(); ctx.fill(); ctx.stroke();

        // 左右斜轨与中道
        ctx.strokeStyle = "#475569"; ctx.lineWidth = 10 * u; ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(cx - 32 * u, h * 0.44); ctx.lineTo(binX[0], binY - 36 * u);
        ctx.moveTo(cx + 32 * u, h * 0.44); ctx.lineTo(binX[2], binY - 36 * u);
        ctx.stroke();

        // 当前拨片角度随最近小球目标槽转向
        let flapAng = 0;
        balls.forEach((b) => {
          const lt = t - b.t0;
          if (lt >= 0.4 && lt <= 1.5) flapAng = b.slot === 0 ? 0.55 : b.slot === 2 ? -0.55 : 0;
        });
        ctx.save();
        ctx.translate(cx, h * 0.42);
        ctx.rotate(flapAng);
        ctx.fillStyle = "#F97316";
        ctx.beginPath(); ctx.roundRect(-52 * u, -8 * u, 104 * u, 16 * u, 8 * u); ctx.fill();
        ctx.restore();

        // 运动小球
        balls.forEach((b) => {
          const lt = t - b.t0;
          if (lt < 0) return;
          let bx = cx, by = h * 0.14;
          if (lt < 0.7) {
            by = lerp(h * 0.14, h * 0.42, lt / 0.7);
          } else {
            const k = clamp((lt - 0.7) / 1.1);
            bx = lerp(cx, binX[b.slot], k);
            by = lerp(h * 0.42, binY + 12 * u, k);
          }
          ctx.fillStyle = b.col;
          ctx.beginPath(); ctx.arc(bx, by, 20 * u, 0, Math.PI * 2); ctx.fill();
        });

        // 甲乙丙三个分拣槽
        ["甲", "乙", "丙"].forEach((lbl, i) => {
          ctx.strokeStyle = "#94A3B8"; ctx.lineWidth = 6 * u;
          ctx.strokeRect(binX[i] - 66 * u, binY - 12 * u, 132 * u, 86 * u);
          ctx.fillStyle = "#E2E8F0";
          ctx.font = `800 ${Math.round(32 * u)}px -apple-system, "PingFang SC", sans-serif`;
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText(lbl, binX[i], binY + 34 * u);
        });
        drawHeadlineBadge(headline, { pos: "tl", dark: true, accent: "#F97316", bg: "rgba(24, 28, 36, 0.78)", border: "rgba(148, 163, 184, 0.28)" });
      },
    };
  },
});
