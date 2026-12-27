/* S167 滑雪滑翔漫游：采用极简几何矢量色块与紧贴背后的高速下坡跟拍视角，借雪地滚转倾斜与远近树木飞掠传递滑行速度感。 */
AVSLook.sample("S167", {
  duration: 8,
  create({ root, w, h, params = {} }) {
    const headline = String(params.headline ?? "滑雪滑翔漫游").trim();
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    return {
      facts: () => ({ id: "S167", mode: "downhill-carve" }),
      seek(t) {
        const carve = Math.sin(t * 1.6);
        const roll = carve * 0.11;

        ctx.save();
        ctx.translate(w * 0.5, h * 0.5);
        ctx.rotate(roll);
        ctx.translate(-w * 0.5, -h * 0.5);

        const horiz = h * 0.36;
        // 极简清爽天际与雪坡
        ctx.fillStyle = "#7DD3FC";
        ctx.fillRect(-w * 0.2, -h * 0.2, w * 1.4, horiz + h * 0.2);
        ctx.fillStyle = "#F8FAFC";
        ctx.fillRect(-w * 0.2, horiz, w * 1.4, h * 0.9);

        // 飞掠雪道松树
        for (let i = 0; i < 16; i++) {
          const z = ((i / 16 - t * 0.42) % 1 + 1) % 1;
          const p = Math.pow(1 - z, 1.8);
          const side = i % 2 === 0 ? -1 : 1;
          const tx = w * 0.5 + side * (0.08 + p * 0.48) * w - carve * p * 120 * u;
          const ty = horiz + p * (h - horiz) * 1.15;
          const s = (16 + p * 135) * u;
          ctx.fillStyle = "#0F766E";
          ctx.beginPath(); ctx.moveTo(tx, ty - s); ctx.lineTo(tx - s * 0.36, ty); ctx.lineTo(tx + s * 0.36, ty); ctx.closePath(); ctx.fill();
        }
        ctx.restore();

        // 紧贴背后视角的极简滑雪者与雪板弧痕
        const sx = w * 0.5 + carve * 75 * u;
        const sy = h * 0.78;
        ctx.strokeStyle = "#CBD5E1"; ctx.lineWidth = 8 * u;
        ctx.beginPath(); ctx.moveTo(sx - 22 * u, sy + 20 * u); ctx.quadraticCurveTo(w * 0.5, h * 0.92, w * 0.5 - carve * 80 * u, h); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(sx + 22 * u, sy + 20 * u); ctx.quadraticCurveTo(w * 0.5 + 34 * u, h * 0.92, w * 0.5 + 34 * u - carve * 80 * u, h); ctx.stroke();

        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(carve * 0.22);
        ctx.fillStyle = "#E11D48";
        ctx.beginPath(); ctx.roundRect(-24 * u, -46 * u, 48 * u, 54 * u, 14 * u); ctx.fill();
        ctx.fillStyle = "#0F172A";
        ctx.beginPath(); ctx.arc(0, -64 * u, 18 * u, 0, Math.PI * 2); ctx.fill();
        ctx.restore();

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
          const padX = Math.round(18 * u), barW = Math.round(3.5 * u), gap = Math.round(10 * u);
          const bh = Math.round(fontSize * 1.72), bw = Math.round(padX + barW + gap + tw + padX);
          const bx = pad, by = pad, barH = Math.round(fontSize * 0.78);
          ctx.globalAlpha = 1;
          ctx.fillStyle = "rgba(255, 255, 255, 0.84)";
          ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, bh * 0.5); ctx.fill();
          ctx.strokeStyle = "rgba(15, 23, 42, 0.14)";
          ctx.lineWidth = Math.max(1, 1.5 * u);
          ctx.stroke();
          ctx.fillStyle = "#E11D48";
          ctx.beginPath(); ctx.roundRect(bx + padX, by + (bh - barH) * 0.5, barW, barH, barW * 0.5); ctx.fill();
          ctx.fillStyle = "#0F172A";
          ctx.textBaseline = "middle";
          ctx.textAlign = "left";
          ctx.fillText(headline, bx + padX + barW + gap, by + bh * 0.5 + 0.5 * u, maxTextW);
          ctx.restore();
        }
      },
    };
  },
});
