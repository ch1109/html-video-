/* S204 航路沙盘：深蓝地球上暖黄航线从甲港画向乙港，镜头随白色船点转过球面并推近，到达后亮出地名。 */
AVSLook.sample("S204", {
  duration: 8,
  create({ root, w, h, params = {} }) {
    const { ease, seg, lerp } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;
    const headline = String(params.headline ?? "航路沙盘").trim();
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

    return {
      facts: () => ({ id: "S204", ports: ["甲港", "乙港"] }),
      seek(t) {
        ctx.fillStyle = "#061124";
        ctx.fillRect(0, 0, w, h);

        const navK = seg(t, 0.5, 5.8, ease.io);
        const zoom = lerp(1.0, 1.38, seg(t, 3.8, 6.5, ease.io));
        const cx = w * 0.5 - navK * 55 * u;
        const cy = h * 0.52 + navK * 24 * u;
        const R = Math.min(w, h) * 0.36 * zoom;

        // 深蓝地球与经纬网
        const g = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.3, R * 0.1, cx, cy, R);
        g.addColorStop(0, "#1D4E89");
        g.addColorStop(1, "#0B2242");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();

        ctx.save();
        ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
        ctx.strokeStyle = "rgba(147, 197, 253, 0.18)";
        ctx.lineWidth = 1.8 * u;
        for (let i = -3; i <= 3; i++) {
          ctx.beginPath(); ctx.ellipse(cx, cy, R * (0.2 + Math.abs(i) * 0.25), R, 0, 0, Math.PI * 2); ctx.stroke();
          ctx.beginPath(); ctx.ellipse(cx, cy + i * R * 0.24, R, R * 0.12, 0, 0, Math.PI * 2); ctx.stroke();
        }

        // 甲港 -> 乙港 暖黄弧形航线
        const p0 = { x: cx - R * 0.45, y: cy + R * 0.22 };
        const p1 = { x: cx + R * 0.05, y: cy - R * 0.34 };
        const p2 = { x: cx + R * 0.46, y: cy - R * 0.08 };
        const bez = (k) => ({
          x: (1 - k) * (1 - k) * p0.x + 2 * (1 - k) * k * p1.x + k * k * p2.x,
          y: (1 - k) * (1 - k) * p0.y + 2 * (1 - k) * k * p1.y + k * k * p2.y,
        });

        ctx.strokeStyle = "#FBBF24";
        ctx.lineWidth = 6 * u;
        ctx.lineCap = "round";
        ctx.beginPath();
        const steps = 60;
        const maxS = Math.max(1, Math.floor(steps * navK));
        for (let i = 0; i <= maxS; i++) {
          const pt = bez(i / steps);
          if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();

        // 白色船点
        const ship = bez(navK);
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath(); ctx.arc(ship.x, ship.y, 11 * u, 0, Math.PI * 2); ctx.fill();

        // 甲港标签
        ctx.fillStyle = "#FDE68A";
        ctx.font = `700 ${Math.round(28 * u)}px -apple-system, "PingFang SC", sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText("甲港", p0.x, p0.y + 38 * u);

        // 到达后亮出乙港地名
        const arriveK = seg(t, 5.7, 6.7, ease.out);
        if (arriveK > 0.01) {
          ctx.globalAlpha = arriveK;
          ctx.fillStyle = "#FFFFFF";
          ctx.fillText("乙港 · 抵达", p2.x, p2.y - 28 * u);
        }
        ctx.restore();
        drawHeadlineBadge(headline, { pos: "tl", dark: true, accent: "#FBBF24", bg: "rgba(6, 17, 36, 0.72)", border: "rgba(147, 197, 253, 0.28)" });
      },
    };
  },
});
