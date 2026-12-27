/* S175 物理解谜：红球沿木板滚下，砸翻翘板，蓝方块弹到按钮上，右侧木门升起，露出金色星星。 */
AVSLook.sample("S175", {
  duration: 8,
  create({ root, w, h, params = {} }) {
    const headline = String(params.headline ?? "物理解谜").trim();
    const { ease, seg, lerp } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    const drawStar = (x, y, r, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const ang = -Math.PI / 2 + (i * Math.PI) / 5;
        const rad = i % 2 === 0 ? r : r * 0.45;
        if (i === 0) ctx.moveTo(x + Math.cos(ang) * rad, y + Math.sin(ang) * rad);
        else ctx.lineTo(x + Math.cos(ang) * rad, y + Math.sin(ang) * rad);
      }
      ctx.closePath();
      ctx.fill();
    };

    return {
      facts: () => ({ id: "S175", phases: 4 }),
      seek(t) {
        ctx.fillStyle = "#F5EFE6";
        ctx.fillRect(0, 0, w, h);

        // 舞台归一化坐标系（居中 16:9 逻辑区，确保横竖不裁切）
        const sw = Math.min(w * 0.92, h * 1.55);
        const sh = sw * 0.56;
        const ox = (w - sw) * 0.5;
        const oy = (h - sh) * 0.5;
        const px = (nx) => ox + nx * sw;
        const py = (ny) => oy + ny * sh;

        // 地面
        ctx.fillStyle = "#C7B299";
        ctx.fillRect(ox, py(0.84), sw, sh * 0.16);

        // 左上斜木板
        ctx.strokeStyle = "#8C5A32";
        ctx.lineWidth = 14 * u;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(px(0.06), py(0.24));
        ctx.lineTo(px(0.32), py(0.46));
        ctx.stroke();

        // 翘板支点与板面
        const fulX = px(0.44), fulY = py(0.84);
        ctx.fillStyle = "#6E4726";
        ctx.beginPath();
        ctx.moveTo(fulX - 24 * u, fulY);
        ctx.lineTo(fulX, fulY - 46 * u);
        ctx.lineTo(fulX + 24 * u, fulY);
        ctx.closePath();
        ctx.fill();

        const tiltK = seg(t, 2.2, 2.75, ease.out5);
        const plankAng = lerp(0.22, -0.24, tiltK);
        ctx.save();
        ctx.translate(fulX, fulY - 44 * u);
        ctx.rotate(plankAng);
        ctx.fillStyle = "#B07645";
        ctx.beginPath();
        ctx.roundRect(-sw * 0.13, -8 * u, sw * 0.26, 16 * u, 6 * u);
        ctx.fill();
        ctx.restore();

        // 红球运动：0..1.55 沿木板滚下 -> 1.55..2.2 落向翘板左端 -> 2.2..2.75 压低翘板
        let bx, by;
        if (t < 1.55) {
          const k = seg(t, 0.2, 1.55, ease.in);
          bx = lerp(px(0.08), px(0.32), k);
          by = lerp(py(0.20), py(0.42), k);
        } else if (t < 2.2) {
          const k = seg(t, 1.55, 2.2, ease.lin);
          bx = lerp(px(0.32), px(0.34), k);
          by = lerp(py(0.42), py(0.71), k * k);
        } else {
          bx = px(0.34);
          by = lerp(py(0.71), py(0.78), tiltK);
        }
        ctx.fillStyle = "#E63946";
        ctx.beginPath(); ctx.arc(bx, by, 22 * u, 0, Math.PI * 2); ctx.fill();

        // 蓝方块：2.4..3.85 抛物线弹到按钮上
        const btnX = px(0.68), btnY = py(0.84);
        const flyK = seg(t, 2.4, 3.85, ease.lin);
        const cubeX = lerp(px(0.54), btnX, flyK);
        const cubeY = lerp(py(0.76), btnY - 22 * u, flyK) - Math.sin(flyK * Math.PI) * sh * 0.42;
        const pressed = seg(t, 3.85, 4.15, ease.out);

        // 地面红色触发按钮
        ctx.fillStyle = pressed > 0.5 ? "#2A9D8F" : "#D62828";
        ctx.beginPath();
        ctx.roundRect(btnX - 30 * u, btnY - (16 - pressed * 8) * u, 60 * u, (16 - pressed * 8) * u, 4 * u);
        ctx.fill();

        // 蓝方块绘制
        ctx.save();
        ctx.translate(cubeX, cubeY + pressed * 8 * u);
        ctx.rotate(flyK * Math.PI * 2);
        ctx.fillStyle = "#2E86DE";
        ctx.beginPath(); ctx.roundRect(-20 * u, -20 * u, 40 * u, 40 * u, 6 * u); ctx.fill();
        ctx.restore();

        // 右侧金色星星（门后）
        const doorK = seg(t, 4.2, 6.0, ease.io);
        const starX = px(0.88), starY = py(0.66);
        const starPulse = 1 + 0.12 * Math.sin(t * 5) * doorK;
        drawStar(starX, starY, 38 * u * starPulse, "#F4B400");

        // 右侧木门升起
        const doorH = sh * 0.40;
        const doorY = py(0.44) - doorK * doorH * 0.92;
        ctx.fillStyle = "#7F4F24";
        ctx.beginPath();
        ctx.roundRect(px(0.82), doorY, sw * 0.12, doorH, 6 * u);
        ctx.fill();
        ctx.strokeStyle = "#582F0E";
        ctx.lineWidth = 3 * u;
        ctx.stroke();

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
          ctx.fillStyle = "rgba(255, 253, 249, 0.86)";
          ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, bh * 0.5); ctx.fill();
          ctx.strokeStyle = "rgba(127, 79, 36, 0.28)";
          ctx.lineWidth = Math.max(1, 1.5 * u);
          ctx.stroke();
          ctx.fillStyle = "#E63946";
          ctx.beginPath(); ctx.roundRect(bx + padX, by + (bh - barH) * 0.5, barW, barH, barW * 0.5); ctx.fill();
          ctx.fillStyle = "#3D2817";
          ctx.textBaseline = "middle";
          ctx.textAlign = "left";
          ctx.fillText(headline, bx + padX + barW + gap, by + bh * 0.5 + 0.5 * u, maxTextW);
          ctx.restore();
        }
      },
    };
  },
});
