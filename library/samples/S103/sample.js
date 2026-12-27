/* S103 回忆相册：深暖木纹桌面中央斜叠拍立得相片，逐张向右旋甩揭开下一段画面，底部手写短标题点出时间与回忆情绪。 */
AVSLook.sample("S103", {
  duration: 8,
  create({ root, w, h, params = {}, wide }) {
    const { lerp, ease, seg } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;
    const firstCaption = String(params.headline || "2022 · 初夏海边");
    const photos = [
      { caption: "2025 · 暖冬初雪", sky: ["#2A3B5C", "#8EA9C9"], accent: "#F2E9DE", shape: "snow", rot: -0.045 },
      { caption: "2024 · 山谷露营", sky: ["#365242", "#D9A45B"], accent: "#E76F51", shape: "camp", rot: 0.05 },
      { caption: "2023 · 夕阳电车", sky: ["#5C3A52", "#F2A663"], accent: "#D94E4E", shape: "tram", rot: -0.06 },
      { caption: firstCaption, sky: ["#3C7AA8", "#F4D39E"], accent: "#FFF6E5", shape: "sea", rot: 0.035 },
    ];

    const drawScene = (x, y, pw, ph, item) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, pw, ph);
      ctx.clip();
      const g = ctx.createLinearGradient(x, y, x, y + ph);
      g.addColorStop(0, item.sky[0]);
      g.addColorStop(1, item.sky[1]);
      ctx.fillStyle = g;
      ctx.fillRect(x, y, pw, ph);
      if (item.shape === "sea") {
        ctx.fillStyle = "#FFF4CC";
        ctx.beginPath(); ctx.arc(x + pw * 0.72, y + ph * 0.3, pw * 0.11, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#2A648F";
        ctx.fillRect(x, y + ph * 0.62, pw, ph * 0.38);
        ctx.fillStyle = "#E6C79C";
        ctx.beginPath(); ctx.moveTo(x, y + ph * 0.82); ctx.quadraticCurveTo(x + pw * 0.5, y + ph * 0.74, x + pw, y + ph * 0.88);
        ctx.lineTo(x + pw, y + ph); ctx.lineTo(x, y + ph); ctx.closePath(); ctx.fill();
      } else if (item.shape === "tram") {
        ctx.fillStyle = "#F7D38B";
        ctx.beginPath(); ctx.arc(x + pw * 0.3, y + ph * 0.34, pw * 0.12, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#2B2030";
        ctx.fillRect(x, y + ph * 0.66, pw, ph * 0.34);
        ctx.fillStyle = item.accent;
        ctx.beginPath(); ctx.roundRect(x + pw * 0.25, y + ph * 0.44, pw * 0.52, ph * 0.3, 10 * u); ctx.fill();
        ctx.fillStyle = "#FFF3C4";
        for (let i = 0; i < 3; i++) ctx.fillRect(x + pw * (0.31 + i * 0.15), y + ph * 0.5, pw * 0.1, ph * 0.11);
      } else if (item.shape === "camp") {
        ctx.fillStyle = "#243A2E";
        ctx.beginPath(); ctx.moveTo(x, y + ph * 0.7); ctx.lineTo(x + pw * 0.35, y + ph * 0.32); ctx.lineTo(x + pw * 0.72, y + ph * 0.7); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#1B2E24";
        ctx.fillRect(x, y + ph * 0.68, pw, ph * 0.32);
        ctx.fillStyle = item.accent;
        ctx.beginPath(); ctx.moveTo(x + pw * 0.45, y + ph * 0.78); ctx.lineTo(x + pw * 0.6, y + ph * 0.52); ctx.lineTo(x + pw * 0.76, y + ph * 0.78); ctx.closePath(); ctx.fill();
      } else {
        ctx.fillStyle = "#DCE7F5";
        ctx.beginPath(); ctx.moveTo(x, y + ph * 0.72); ctx.quadraticCurveTo(x + pw * 0.45, y + ph * 0.58, x + pw, y + ph * 0.74);
        ctx.lineTo(x + pw, y + ph); ctx.lineTo(x, y + ph); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        for (let i = 0; i < 18; i++) {
          const sx = x + ((i * 73) % 97) / 97 * pw;
          const sy = y + ((i * 41) % 67) / 67 * ph * 0.7;
          ctx.beginPath(); ctx.arc(sx, sy, (2.2 + (i % 3)) * u, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
    };

    return {
      facts: () => ({ id: "S103", cards: photos.length }),
      seek(t) {
        // 深暖木纹桌面
        const bg = ctx.createLinearGradient(0, 0, w, h);
        bg.addColorStop(0, "#3D2618");
        bg.addColorStop(0.5, "#4E3220");
        bg.addColorStop(1, "#2E1C11");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "rgba(255, 220, 180, 0.05)";
        ctx.lineWidth = 2 * u;
        for (let y = 18 * u; y < h; y += 34 * u) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.bezierCurveTo(w * 0.33, y + Math.sin(y) * 8 * u, w * 0.66, y - Math.cos(y) * 8 * u, w, y + 4 * u);
          ctx.stroke();
        }
        // 暖光晕
        const glow = ctx.createRadialGradient(w * 0.5, h * 0.46, 30 * u, w * 0.5, h * 0.5, Math.max(w, h) * 0.65);
        glow.addColorStop(0, "rgba(255, 214, 165, 0.14)");
        glow.addColorStop(1, "rgba(0, 0, 0, 0.35)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, w, h);

        const cardW = (wide ? 500 : 620) * u;
        const cardH = cardW * 1.18;
        const cx = w * 0.5;
        const cy = h * 0.5;

        // 逐张从顶层(idx=3)向右旋甩揭开下层
        photos.forEach((item, idx) => {
          const topOrder = photos.length - 1 - idx; // 0 = 最顶层
          let dx = 0, dy = 0, rot = item.rot, alpha = 1;
          if (topOrder < 3) {
            const start = 1.2 + topOrder * 2.0;
            const k = seg(t, start, start + 1.05, ease.io);
            dx = lerp(0, w * 0.92, k);
            dy = lerp(0, -110 * u, Math.sin(k * Math.PI)) + k * 70 * u;
            rot = item.rot + lerp(0, 0.58, k);
            alpha = 1 - seg(t, start + 0.72, start + 1.05, ease.lin);
          }
          if (alpha <= 0.01) return;

          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(cx + dx, cy + dy);
          ctx.rotate(rot);
          ctx.shadowColor = "rgba(18, 9, 4, 0.48)";
          ctx.shadowBlur = 32 * u;
          ctx.shadowOffsetY = 16 * u;
          ctx.fillStyle = "#FAF5EC";
          ctx.beginPath();
          ctx.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 10 * u);
          ctx.fill();
          ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;

          const pad = 28 * u;
          const imgW = cardW - pad * 2;
          const imgH = cardH - pad - 118 * u;
          drawScene(-cardW / 2 + pad, -cardH / 2 + pad, imgW, imgH, item);

          ctx.fillStyle = "#5B4334";
          ctx.font = `600 ${Math.round(30 * u)}px "Kaiti SC", "STKaiti", -apple-system, "PingFang SC", serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(item.caption, 0, cardH / 2 - 58 * u);
          ctx.restore();
        });
      },
    };
  },
});
