/* S153 布料飘动：一整幅红色绸缎横在暗紫背景前，左侧较稳，右侧随风起伏，高光沿褶皱不断滑动。 */
AVSLook.sample("S153", {
  duration: 8,
  create({ root, w, h, wide, params = {} }) {
    const headline = String(params.headline ?? "布料飘动").trim();
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    return {
      facts: () => ({ id: "S153", cols: 48, rows: 16 }),
      seek(t) {
        const bg = ctx.createLinearGradient(0, 0, w, h);
        bg.addColorStop(0, "#1E112A");
        bg.addColorStop(1, "#0E0716");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        const cols = 48, rows = 16;
        const left = w * 0.08;
        const cw = w * 0.84;
        const ch = (wide ? h * 0.56 : h * 0.34);
        const top = (h - ch) * 0.5;

        const pt = (c, r) => {
          const nx = c / cols;
          const ny = r / rows;
          const pin = Math.pow(nx, 1.35);
          const wave1 = Math.sin(nx * 6.2 - t * 3.1 + ny * 1.4);
          const wave2 = Math.cos(nx * 11.0 - t * 4.4 - ny * 2.1) * 0.35;
          const dy = (wave1 + wave2) * 58 * u * pin;
          const dx = Math.cos(nx * 5.0 - t * 2.6 + ny) * 16 * u * pin;
          const shade = 0.5 + 0.5 * Math.cos(nx * 6.2 - t * 3.1 + ny * 1.4 + 0.65);
          return { x: left + nx * cw + dx, y: top + ny * ch + dy, shade };
        };

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const p00 = pt(c, r), p10 = pt(c + 1, r), p11 = pt(c + 1, r + 1), p01 = pt(c, r + 1);
            const s = (p00.shade + p10.shade + p11.shade + p01.shade) * 0.25;
            const red = Math.round(118 + s * 128);
            const grn = Math.round(14 + Math.pow(s, 3) * 95);
            const blu = Math.round(28 + Math.pow(s, 3) * 78);
            ctx.fillStyle = `rgb(${red},${grn},${blu})`;
            ctx.beginPath();
            ctx.moveTo(p00.x, p00.y);
            ctx.lineTo(p10.x, p10.y);
            ctx.lineTo(p11.x, p11.y);
            ctx.lineTo(p01.x, p01.y);
            ctx.closePath();
            ctx.fill();
          }
        }
        // 左侧固定杆
        ctx.fillStyle = "#5B4A6E";
        ctx.beginPath();
        ctx.roundRect(left - 12 * u, top - 28 * u, 14 * u, ch + 56 * u, 6 * u);
        ctx.fill();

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
          ctx.fillStyle = "rgba(14, 7, 22, 0.65)";
          ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, bh * 0.5); ctx.fill();
          ctx.strokeStyle = "rgba(225, 29, 72, 0.40)";
          ctx.lineWidth = Math.max(1, 1.5 * u);
          ctx.stroke();
          ctx.fillStyle = "#E11D48";
          ctx.beginPath(); ctx.roundRect(bx + padX, by + (bh - barH) * 0.5, barW, barH, barW * 0.5); ctx.fill();
          ctx.fillStyle = "#FDE8E8";
          ctx.textBaseline = "middle";
          ctx.textAlign = "left";
          ctx.fillText(headline, bx + padX + barW + gap, by + bh * 0.5 + 0.5 * u, maxTextW);
          ctx.restore();
        }
      },
    };
  },
});
