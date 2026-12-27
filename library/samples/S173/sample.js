/* S173 塔防：俯看弯曲土路，紫色小怪一队队前进，四座炮塔自动转向开火，命中处炸出黄色星形。 */
AVSLook.sample("S173", {
  duration: 8,
  create({ root, w, h, params = {} }) {
    const headline = String(params.headline ?? "塔防").trim();
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    const pathPt = (s) => ({
      x: (0.08 + s * 0.84) * w,
      y: (0.50 + Math.sin(s * Math.PI * 2.2) * 0.24) * h,
    });
    const towers = [
      { nx: 0.25, ny: 0.30 },
      { nx: 0.48, ny: 0.72 },
      { nx: 0.68, ny: 0.28 },
      { nx: 0.82, ny: 0.68 },
    ];

    return {
      facts: () => ({ id: "S173", towers: 4 }),
      seek(t) {
        ctx.fillStyle = "#3F6B43";
        ctx.fillRect(0, 0, w, h);

        // 弯曲土路
        ctx.strokeStyle = "#C4A47C";
        ctx.lineWidth = 68 * u;
        ctx.lineCap = "round";
        ctx.beginPath();
        for (let i = 0; i <= 80; i++) {
          const p = pathPt(i / 80);
          if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();

        // 一队紫色小怪
        const mobs = Array.from({ length: 8 }, (_, i) => {
          const s = ((t * 0.14 + i * 0.12) % 1.0);
          return { ...pathPt(s), s, i };
        });
        mobs.forEach((m) => {
          ctx.fillStyle = "#8B5CF6";
          ctx.beginPath(); ctx.arc(m.x, m.y, 18 * u, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "#FFFFFF";
          ctx.beginPath(); ctx.arc(m.x + 5 * u, m.y - 4 * u, 4 * u, 0, Math.PI * 2); ctx.fill();
        });

        // 四座炮塔自动瞄准开火 + 命中黄色星形爆裂
        towers.forEach((tw, idx) => {
          const tx = tw.nx * w, ty = tw.ny * h;
          const target = mobs[(idx * 2) % mobs.length];
          const ang = Math.atan2(target.y - ty, target.x - tx);

          ctx.fillStyle = "#334155";
          ctx.beginPath(); ctx.arc(tx, ty, 30 * u, 0, Math.PI * 2); ctx.fill();
          ctx.save();
          ctx.translate(tx, ty);
          ctx.rotate(ang);
          ctx.fillStyle = "#94A3B8";
          ctx.fillRect(0, -8 * u, 38 * u, 16 * u);
          ctx.restore();

          const cycle = (t * 1.6 + idx * 0.35) % 1;
          if (cycle < 0.65) {
            const k = cycle / 0.65;
            const bx = tx + (target.x - tx) * k;
            const by = ty + (target.y - ty) * k;
            ctx.fillStyle = "#FACC15";
            ctx.beginPath(); ctx.arc(bx, by, 7 * u, 0, Math.PI * 2); ctx.fill();
          } else {
            const ek = (cycle - 0.65) / 0.35;
            ctx.save();
            ctx.translate(target.x, target.y);
            ctx.fillStyle = `rgba(253, 224, 71, ${1 - ek})`;
            ctx.beginPath();
            for (let p = 0; p < 10; p++) {
              const a = (p / 10) * Math.PI * 2;
              const r = (p % 2 === 0 ? 34 : 14) * u * (0.5 + ek * 0.8);
              if (p === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
              else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
            }
            ctx.closePath(); ctx.fill();
            ctx.restore();
          }
        });

        if (headline) {
          const pad = Math.round(Math.min(w, h) * 0.045);
          const maxTextW = w * 0.42;
          const fontFamily = '"Noto Sans SC", "PingFang SC", sans-serif';
          let fontSize = Math.round(Math.max(18, 28 * u));
          const minFont = Math.round(Math.max(12, 16 * u));
          ctx.save();
          ctx.font = `400 ${fontSize}px ${fontFamily}`;
          while (fontSize > minFont && ctx.measureText(headline).width > maxTextW) {
            fontSize -= 1;
            ctx.font = `400 ${fontSize}px ${fontFamily}`;
          }
          const tw = Math.min(ctx.measureText(headline).width, maxTextW);
          const padX = Math.round(18 * u), dotD = Math.round(7 * u), gap = Math.round(10 * u);
          const bh = Math.round(fontSize * 1.72), bw = Math.round(padX + dotD + gap + tw + padX);
          const bx = pad, by = pad;
          ctx.globalAlpha = 1;
          ctx.fillStyle = "rgba(15, 35, 20, 0.64)";
          ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, bh * 0.5); ctx.fill();
          ctx.strokeStyle = "rgba(250, 204, 21, 0.36)";
          ctx.lineWidth = Math.max(1, 1.5 * u);
          ctx.stroke();
          ctx.fillStyle = "#FACC15";
          ctx.beginPath(); ctx.arc(bx + padX + dotD * 0.5, by + bh * 0.5, dotD * 0.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "#F8FAFC";
          ctx.textBaseline = "middle";
          ctx.textAlign = "left";
          ctx.fillText(headline, bx + padX + dotD + gap, by + bh * 0.5 + 0.5 * u, maxTextW);
          ctx.restore();
        }
      },
    };
  },
});
