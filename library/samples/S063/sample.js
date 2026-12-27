/* S063 景深穿梭：镜头在深浅渐变三维空间持续向前穿行，分层卡片与几何元素沿纵深轴加速放大掠过，仅焦平面锐利清晰。 */
AVSLook.sample("S063", {
  duration: 8,
  create({ root, w, h, params = {} }) {
    const { rng } = AVSLook;
    const headline = String(params.headline ?? "景深穿梭").trim();
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    const drawBadge = (text) => {
      if (!text) return;
      const pad = Math.round(Math.min(w, h) * 0.045);
      const maxTextW = w * 0.42;
      const minFs = Math.max(12, Math.round(16 * u));
      let fs = Math.max(18, Math.round(30 * u));
      ctx.save();
      ctx.font = `700 ${fs}px "Noto Sans SC", "PingFang SC", -apple-system, sans-serif`;
      let tw = ctx.measureText(text).width;
      if (tw > maxTextW && tw > 0) {
        fs = Math.max(minFs, Math.floor((fs * maxTextW) / tw));
        ctx.font = `700 ${fs}px "Noto Sans SC", "PingFang SC", -apple-system, sans-serif`;
        tw = Math.min(maxTextW, ctx.measureText(text).width);
      }
      const barW = Math.max(3, Math.round(4 * u));
      const gap = Math.round(fs * 0.42);
      const px = Math.round(fs * 0.56);
      const py = Math.round(fs * 0.32);
      const boxW = Math.ceil(px + barW + gap + tw + px);
      const boxH = Math.ceil(fs + py * 2);
      const r = Math.round(Math.min(boxH * 0.28, 10 * u));
      ctx.fillStyle = "rgba(8,12,23,0.56)";
      ctx.strokeStyle = "rgba(56,189,248,0.28)";
      ctx.lineWidth = Math.max(1, u * 1.2);
      ctx.beginPath(); ctx.roundRect(pad, pad, boxW, boxH, r); ctx.fill(); ctx.stroke();
      const barH = Math.round(fs * 0.86);
      ctx.fillStyle = "#38BDF8";
      ctx.beginPath(); ctx.roundRect(pad + px, pad + (boxH - barH) * 0.5, barW, barH, barW * 0.5); ctx.fill();
      ctx.fillStyle = "#F8FAFC";
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText(text, pad + px + barW + gap, pad + boxH * 0.5 + fs * 0.03, maxTextW);
      ctx.restore();
    };

    const rd = rng(6301);
    const palette = ["#38BDF8", "#F472B6", "#FACC15", "#A78BFA", "#34D399"];
    const items = Array.from({ length: 28 }, (_, i) => ({
      x: (rd() - 0.5) * 1.9,
      y: (rd() - 0.5) * 1.4,
      z0: i / 28,
      w: (130 + rd() * 110) * u,
      h: (90 + rd() * 90) * u,
      col: palette[i % palette.length],
      kind: i % 3,
      tag: `0${(i % 9) + 1}`,
    }));

    return {
      facts: () => ({ id: "S063", layers: items.length }),
      seek(t) {
        const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 20 * u, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
        bg.addColorStop(0, "#1E2942");
        bg.addColorStop(1, "#080C17");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        const cx = w * 0.5, cy = h * 0.5;
        const speed = 0.22;
        const sorted = items.map((it) => {
          const z = ((it.z0 - t * speed) % 1 + 1) % 1; // 1=极远, 0=极近
          return { ...it, z };
        }).sort((a, b) => b.z - a.z);

        const focalZ = 0.42;
        sorted.forEach((it) => {
          const persp = 1 / (0.14 + it.z * 1.65);
          const sx = cx + it.x * w * 0.42 * persp;
          const sy = cy + it.y * h * 0.42 * persp;
          const sw = it.w * persp * 0.65;
          const sh = it.h * persp * 0.65;
          const defocus = Math.abs(it.z - focalZ);
          const sharp = Math.max(0, 1 - defocus * 2.8);
          const alpha = Math.min(1, (1 - it.z) * 2.5) * Math.min(1, it.z * 8);

          ctx.save();
          ctx.globalAlpha = alpha * (0.32 + 0.68 * sharp);
          if (defocus > 0.14) {
            // 模拟光学景深虚化外晕
            ctx.shadowColor = it.col;
            ctx.shadowBlur = Math.min(34, defocus * 68) * u;
          }
          ctx.translate(sx, sy);
          if (it.kind === 0) {
            ctx.fillStyle = "rgba(255,255,255,0.12)";
            ctx.strokeStyle = it.col;
            ctx.lineWidth = (2 + sharp * 3) * u;
            ctx.beginPath(); ctx.roundRect(-sw * 0.5, -sh * 0.5, sw, sh, 12 * u); ctx.fill(); ctx.stroke();
            if (sharp > 0.45) {
              ctx.fillStyle = "#FFFFFF";
              ctx.font = `800 ${Math.round(sh * 0.34)}px ui-monospace, monospace`;
              ctx.textAlign = "center"; ctx.textBaseline = "middle";
              ctx.fillText(it.tag, 0, 0);
            }
          } else if (it.kind === 1) {
            ctx.strokeStyle = it.col;
            ctx.lineWidth = (3 + sharp * 3) * u;
            ctx.beginPath(); ctx.arc(0, 0, sw * 0.35, 0, Math.PI * 2); ctx.stroke();
          } else {
            ctx.fillStyle = it.col;
            ctx.beginPath(); ctx.roundRect(-sw * 0.3, -sw * 0.3, sw * 0.6, sw * 0.6, 10 * u); ctx.fill();
          }
          ctx.restore();
        });
        drawBadge(headline);
      },
    };
  },
});
