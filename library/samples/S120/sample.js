/* S120 沙画流沙：沙框里六种彩沙从移动细流中落下，先后堆成红、金、浅黄、青、深蓝、粉色波丘。 */
AVSLook.sample("S120", {
  duration: 8,
  create({ root, w, h, params = {}, wide }) {
    const { ease, seg, lerp } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;
    const headline = String(params.headline ?? "沙画流沙").trim();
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
      { color: "#D64545", amp: 0.045, freq: 2.1, ph: 0.4, thick: 0.125 },
      { color: "#E8A838", amp: 0.050, freq: 1.8, ph: 1.6, thick: 0.120 },
      { color: "#F6DF96", amp: 0.040, freq: 2.4, ph: 2.7, thick: 0.115 },
      { color: "#4BB3B8", amp: 0.048, freq: 1.9, ph: 3.9, thick: 0.120 },
      { color: "#284B7A", amp: 0.044, freq: 2.2, ph: 5.0, thick: 0.120 },
      { color: "#EE9BB4", amp: 0.046, freq: 1.7, ph: 0.9, thick: 0.120 },
    ];

    return {
      facts: () => ({ id: "S120", sandLayers: 6 }),
      seek(t) {
        ctx.fillStyle = "#191614";
        ctx.fillRect(0, 0, w, h);

        const fw = wide ? w * 0.78 : w * 0.86;
        const fh = wide ? h * 0.78 : h * 0.72;
        const fx = (w - fw) * 0.5;
        const fy = (h - fh) * 0.5;

        // 玻璃沙框底
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(fx, fy, fw, fh, 18 * u);
        ctx.clip();
        const inner = ctx.createLinearGradient(0, fy, 0, fy + fh);
        inner.addColorStop(0, "#242228");
        inner.addColorStop(1, "#18171C");
        ctx.fillStyle = inner;
        ctx.fillRect(fx, fy, fw, fh);

        const N = 80;
        const heights = new Array(N + 1).fill(0);
        const perLayer = 1.25;

        layers.forEach((L, idx) => {
          const t0 = idx * perLayer;
          const k = seg(t, t0, t0 + perLayer, ease.io);
          if (k <= 0) return;

          // 绘制落沙细流
          if (k > 0.01 && k < 0.98) {
            const streamX = fx + fw * (0.12 + 0.76 * (idx % 2 === 0 ? k : 1 - k));
            const colIdx = Math.min(N, Math.max(0, Math.round(((streamX - fx) / fw) * N)));
            const hitY = fy + fh - heights[colIdx] * fh;
            ctx.strokeStyle = L.color;
            ctx.lineWidth = 4 * u;
            ctx.beginPath();
            ctx.moveTo(streamX, fy);
            ctx.lineTo(streamX, hitY);
            ctx.stroke();
            for (let g = 0; g < 10; g++) {
              const gy = fy + ((t * 420 + g * 57) % Math.max(20, hitY - fy));
              const gx = streamX + Math.sin(g * 4.3 + t * 12) * 5 * u;
              ctx.fillStyle = L.color;
              ctx.beginPath();
              ctx.arc(gx, gy, 2.2 * u, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          // 累积波丘高度
          const prev = heights.slice();
          for (let i = 0; i <= N; i++) {
            const nx = i / N;
            const wave = L.thick + Math.sin(nx * Math.PI * L.freq + L.ph) * L.amp + Math.cos(nx * Math.PI * 3.1 + idx) * 0.015;
            heights[i] += Math.max(0.03, wave) * k;
          }

          ctx.fillStyle = L.color;
          ctx.beginPath();
          for (let i = 0; i <= N; i++) {
            const x = fx + (i / N) * fw;
            const y = fy + fh - heights[i] * fh;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          for (let i = N; i >= 0; i--) {
            const x = fx + (i / N) * fw;
            const y = fy + fh - prev[i] * fh;
            ctx.lineTo(x, y);
          }
          ctx.closePath();
          ctx.fill();
        });
        ctx.restore();

        // 沙框木边
        ctx.strokeStyle = "#C7A77E";
        ctx.lineWidth = 10 * u;
        ctx.beginPath();
        ctx.roundRect(fx, fy, fw, fh, 18 * u);
        ctx.stroke();
        drawHeadlineBadge(headline, { pos: "tl", dark: true, accent: "#E8A838", bg: "rgba(25, 22, 20, 0.84)", border: "rgba(199, 167, 126, 0.38)", ink: "#F6EFE6" });
      },
    };
  },
});
