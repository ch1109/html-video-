/* S229 景片剧场：借三层以上扁平剪影景片在垂直平面上以不同速率横向滑移，模拟皮影或立体纸剧场般层次分明的水平视差景观。 */
AVSLook.sample("S229", {
  duration: 8,
  create({ root, w, h, params = {} }) {
    const headline = String(params.headline ?? "景片剧场").trim();
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    const layers = [
      { speed: 24, y: 0.48, amp: 85, col: "#D4A373" },
      { speed: 58, y: 0.58, amp: 70, col: "#A9714B" },
      { speed: 112, y: 0.70, amp: 58, col: "#6F452E" },
      { speed: 185, y: 0.82, amp: 44, col: "#2F1D14" },
    ];

    return {
      facts: () => ({ id: "S229", silhouetteLayers: 4 }),
      seek(t) {
        // 暖光纸剧场背幕
        const bg = ctx.createRadialGradient(w * 0.5, h * 0.34, 20 * u, w * 0.5, h * 0.42, Math.max(w, h) * 0.72);
        bg.addColorStop(0, "#FFF3D6");
        bg.addColorStop(1, "#E9C89B");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        layers.forEach((L, idx) => {
          const shift = t * L.speed * u;
          ctx.fillStyle = L.col;
          ctx.beginPath();
          ctx.moveTo(0, h);
          for (let x = 0; x <= w + 40 * u; x += 24 * u) {
            const wx = (x + shift) / (190 * u);
            const ridge = Math.sin(wx + idx * 1.4) * L.amp * u + Math.cos(wx * 2.1 - idx) * L.amp * 0.35 * u;
            ctx.lineTo(x, h * L.y + ridge);
          }
          ctx.lineTo(w, h);
          ctx.closePath(); ctx.fill();
        });

        // 剧场外框剪影遮罩
        ctx.strokeStyle = "#1A120E";
        ctx.lineWidth = 44 * u;
        ctx.strokeRect(0, 0, w, h);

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
          ctx.fillStyle = "rgba(255, 248, 232, 0.84)";
          ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, bh * 0.5); ctx.fill();
          ctx.strokeStyle = "rgba(111, 69, 46, 0.30)";
          ctx.lineWidth = Math.max(1, 1.5 * u);
          ctx.stroke();
          ctx.fillStyle = "#6F452E";
          ctx.beginPath(); ctx.roundRect(bx + padX, by + (bh - barH) * 0.5, barW, barH, barW * 0.5); ctx.fill();
          ctx.fillStyle = "#2F1D14";
          ctx.textBaseline = "middle";
          ctx.textAlign = "left";
          ctx.fillText(headline, bx + padX + barW + gap, by + bh * 0.5 + 0.5 * u, maxTextW);
          ctx.restore();
        }
      },
    };
  },
});
