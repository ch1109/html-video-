/* S148 弹珠轨道：八颗彩色弹珠沿两圈盘旋的红橙双轨滚下，再从右侧斜坡升回顶部，循环不断。 */
AVSLook.sample("S148", {
  duration: 8,
  create({ root, w, h, wide, params = {} }) {
    const headline = String(params.headline ?? "弹珠轨道").trim();
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    // 闭环轨道采样函数 s in [0, 1)
    const cx = w * 0.45;
    const rx = (wide ? 330 : 280) * u;
    const topY = h * 0.22;
    const botY = h * 0.80;
    const liftX = cx + rx + 85 * u;

    const trackPt = (s) => {
      const p = ((s % 1) + 1) % 1;
      if (p < 0.72) {
        // 两圈盘旋下滑
        const k = p / 0.72;
        const ang = k * Math.PI * 4;
        const x = cx + Math.sin(ang) * rx;
        const y = topY + k * (botY - topY) + Math.cos(ang) * 28 * u;
        return { x, y, z: Math.cos(ang) };
      } else if (p < 0.80) {
        // 底部导入右侧提升斜坡
        const k = (p - 0.72) / 0.08;
        return { x: cx + (liftX - cx) * k, y: botY + (1 - k) * 28 * u, z: 1 };
      } else if (p < 0.94) {
        // 右侧斜坡匀速升回顶部
        const k = (p - 0.80) / 0.14;
        return { x: liftX - k * 24 * u, y: botY - k * (botY - topY), z: 1 };
      } else {
        // 顶部回入起点
        const k = (p - 0.94) / 0.06;
        return { x: (liftX - 24 * u) + (cx - (liftX - 24 * u)) * k, y: topY + k * 28 * u, z: 1 };
      }
    };

    const colors = ["#FF4D6D", "#FF9F1C", "#2EC4B6", "#3A86FF", "#8338EC", "#FFBE0B", "#06D6A0", "#FB5607"];

    return {
      facts: () => ({ id: "S148", marbles: 8 }),
      seek(t) {
        ctx.fillStyle = "#141622";
        ctx.fillRect(0, 0, w, h);

        // 立柱支架
        ctx.strokeStyle = "#343952";
        ctx.lineWidth = 8 * u;
        [cx - rx * 0.85, cx + rx * 0.85, liftX].forEach((px) => {
          ctx.beginPath(); ctx.moveTo(px, topY - 20 * u); ctx.lineTo(px, botY + 55 * u); ctx.stroke();
        });

        // 红橙双轨
        const drawRail = (offsetY, color, width) => {
          ctx.strokeStyle = color;
          ctx.lineWidth = width;
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.beginPath();
          const steps = 180;
          for (let i = 0; i <= steps; i++) {
            const pt = trackPt(i / steps);
            if (i === 0) ctx.moveTo(pt.x, pt.y + offsetY);
            else ctx.lineTo(pt.x, pt.y + offsetY);
          }
          ctx.stroke();
        };
        drawRail(-9 * u, "#D93829", 6 * u);
        drawRail(9 * u, "#FF8A3D", 6 * u);

        // 八颗彩色弹珠按景深排序
        const marbles = colors.map((col, i) => {
          const s = (t / 8 + i / colors.length) % 1;
          return { ...trackPt(s), col };
        }).sort((a, b) => a.z - b.z);

        for (const m of marbles) {
          const r = (17 + m.z * 2.5) * u;
          const g = ctx.createRadialGradient(m.x - r * 0.32, m.y - r * 0.32, r * 0.1, m.x, m.y, r);
          g.addColorStop(0, "#FFFFFF");
          g.addColorStop(0.32, m.col);
          g.addColorStop(1, "#120F1C");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(m.x, m.y, r, 0, Math.PI * 2);
          ctx.fill();
        }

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
          ctx.fillStyle = "rgba(20, 22, 34, 0.70)";
          ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, bh * 0.5); ctx.fill();
          ctx.strokeStyle = "rgba(255, 138, 61, 0.42)";
          ctx.lineWidth = Math.max(1, 1.5 * u);
          ctx.stroke();
          ctx.fillStyle = "#FF8A3D";
          ctx.beginPath(); ctx.roundRect(bx + padX, by + (bh - barH) * 0.5, barW, barH, barW * 0.5); ctx.fill();
          ctx.fillStyle = "#F8FAFC";
          ctx.textBaseline = "middle";
          ctx.textAlign = "left";
          ctx.fillText(headline, bx + padX + barW + gap, by + bh * 0.5 + 0.5 * u, maxTextW);
          ctx.restore();
        }
      },
    };
  },
});
