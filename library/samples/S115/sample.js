/* S115 生长之树：树干从地面长出，分成两枝再不断细分，枝头最后绽开粉花，形成圆润树冠。 */
AVSLook.sample("S115", {
  duration: 7,
  create({ root, w, h, params = {}, wide }) {
    const { ease, seg, clamp } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;
    const headline = String(params.headline ?? "生长之树").trim();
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

    // 预生成确定性分形枝干
    const branches = [];
    const blossoms = [];
    const maxDepth = 6;
    const baseLen = (wide ? 210 : 250) * u;
    const groundY = h * (wide ? 0.87 : 0.80);

    function build(x, y, ang, len, depth, idx) {
      const nx = x + Math.cos(ang) * len;
      const ny = y + Math.sin(ang) * len;
      branches.push({ x1: x, y1: y, x2: nx, y2: ny, depth, width: Math.max(2 * u, (maxDepth - depth + 1.4) * 3.8 * u) });
      if (depth >= maxDepth) {
        blossoms.push({ x: nx, y: ny, r: (12 + (idx % 5) * 3.2) * u, hue: idx % 3, idx });
        return;
      }
      const spread = 0.36 + (depth === 0 ? 0.05 : 0.02 * (depth % 2));
      const tilt = ((idx % 3) - 1) * 0.04;
      build(nx, ny, ang - spread + tilt, len * 0.74, depth + 1, idx * 2 + 1);
      build(nx, ny, ang + spread + tilt, len * 0.74, depth + 1, idx * 2 + 2);
    }
    build(w * 0.5, groundY, -Math.PI / 2, baseLen, 0, 0);

    const petalColors = ["#F8A5C2", "#F78FB3", "#FAD2E1"];

    return {
      facts: () => ({ id: "S115", branches: branches.length, blossoms: blossoms.length }),
      seek(t) {
        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, "#FAF4EE");
        bg.addColorStop(1, "#EFE3D6");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // 地面土坡
        ctx.fillStyle = "#D8C3AE";
        ctx.beginPath();
        ctx.ellipse(w * 0.5, groundY + 18 * u, w * 0.42, 42 * u, 0, 0, Math.PI * 2);
        ctx.fill();

        const sway = Math.sin(t * 1.4) * 0.012 * seg(t, 4.0, 6.0, ease.out);
        ctx.save();
        ctx.translate(w * 0.5, groundY);
        ctx.rotate(sway);
        ctx.translate(-w * 0.5, -groundY);

        // 分层生长树枝
        ctx.lineCap = "round";
        for (const b of branches) {
          const t0 = b.depth * 0.52;
          const k = seg(t, t0, t0 + 0.68, ease.out);
          if (k <= 0) continue;
          ctx.strokeStyle = b.depth < 2 ? "#5A3E2B" : b.depth < 4 ? "#6D4C36" : "#805B42";
          ctx.lineWidth = b.width;
          ctx.beginPath();
          ctx.moveTo(b.x1, b.y1);
          ctx.lineTo(b.x1 + (b.x2 - b.x1) * k, b.y1 + (b.y2 - b.y1) * k);
          ctx.stroke();
        }

        // 枝头粉花绽放
        for (const f of blossoms) {
          const delay = 3.55 + (f.idx % 16) * 0.09;
          const k = seg(t, delay, delay + 0.75, ease.back);
          if (k <= 0.01) continue;
          const r = f.r * clamp(k, 0, 1.15);
          ctx.save();
          ctx.translate(f.x, f.y);
          ctx.fillStyle = petalColors[f.hue];
          for (let p = 0; p < 5; p++) {
            const a = (p / 5) * Math.PI * 2 + f.idx * 0.3;
            ctx.beginPath();
            ctx.arc(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.56, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = "#FFF5E4";
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
        drawHeadlineBadge(headline, { pos: "tl", dark: false, accent: "#F78FB3", bg: "rgba(250, 244, 238, 0.84)", border: "rgba(90, 62, 43, 0.20)", ink: "#4A3222" });
      },
    };
  },
});
