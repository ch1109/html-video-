/* S176 节奏音游：四色长条音符沿深紫透视轨道飞来，碰到底部按键发光冲出一圈涟漪，连击数字不断上涨。 */
AVSLook.sample("S176", {
  duration: 8,
  create({ root, w, h, params = {}, wide }) {
    const { clamp } = AVSLook;
    const headline = String(params.headline ?? "节奏音游").trim();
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
      ctx.fillStyle = "rgba(20,9,36,0.68)";
      ctx.strokeStyle = "rgba(255,77,141,0.34)";
      ctx.lineWidth = Math.max(1, u * 1.2);
      ctx.beginPath(); ctx.roundRect(pad, pad, boxW, boxH, r); ctx.fill(); ctx.stroke();
      const barH = Math.round(fs * 0.86);
      ctx.fillStyle = "#FF4D8D";
      ctx.beginPath(); ctx.roundRect(pad + px, pad + (boxH - barH) * 0.5, barW, barH, barW * 0.5); ctx.fill();
      ctx.fillStyle = "#F8FAFC";
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText(text, pad + px + barW + gap, pad + boxH * 0.5 + fs * 0.03, maxTextW);
      ctx.restore();
    };

    const laneColors = ["#FF4D8D", "#38BDF8", "#FACC15", "#4ADE80"];
    const notes = [];
    for (let i = 0; i < 24; i++) {
      notes.push({ lane: (i * 3 + (i % 2)) % 4, hitT: 0.7 + i * 0.30, len: 0.14 });
    }

    return {
      facts: () => ({ id: "S176", lanes: 4, notes: notes.length }),
      seek(t) {
        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, "#140924");
        bg.addColorStop(1, "#261142");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        const topY = h * 0.16;
        const hitY = h * 0.82;
        const botY = h * 0.94;
        const topW = (wide ? w * 0.24 : w * 0.40);
        const botW = (wide ? w * 0.62 : w * 0.88);
        const cx = w * 0.5;

        const laneX = (laneEdge, ny) => {
          const curW = topW + (botW - topW) * ny;
          return cx - curW * 0.5 + (laneEdge / 4) * curW;
        };

        // 透视轨道底板
        ctx.fillStyle = "rgba(15, 7, 30, 0.78)";
        ctx.beginPath();
        ctx.moveTo(laneX(0, 0), topY);
        ctx.lineTo(laneX(4, 0), topY);
        ctx.lineTo(laneX(4, 1), botY);
        ctx.lineTo(laneX(0, 1), botY);
        ctx.closePath();
        ctx.fill();

        // 轨道分割线
        ctx.strokeStyle = "rgba(186, 146, 255, 0.28)";
        ctx.lineWidth = 2 * u;
        for (let i = 0; i <= 4; i++) {
          ctx.beginPath();
          ctx.moveTo(laneX(i, 0), topY);
          ctx.lineTo(laneX(i, 1), botY);
          ctx.stroke();
        }

        // 判定线
        const hitNy = (hitY - topY) / (botY - topY);
        ctx.strokeStyle = "#FFFFFF";
        ctx.lineWidth = 4 * u;
        ctx.beginPath();
        ctx.moveTo(laneX(0, hitNy), hitY);
        ctx.lineTo(laneX(4, hitNy), hitY);
        ctx.stroke();

        // 音符下落与命中检测
        let combo = 0;
        const travel = 1.1;
        const laneFlash = [0, 0, 0, 0];

        for (const n of notes) {
          if (t >= n.hitT) combo++;
          const dt = n.hitT - t;
          if (dt <= 0.04 && dt > -0.28) {
            laneFlash[n.lane] = Math.max(laneFlash[n.lane], clamp(1 - (-dt + 0.04) / 0.32));
          }
          const headNy = (1 - dt / travel) * hitNy;
          const tailNy = (1 - (dt + n.len) / travel) * hitNy;
          if (headNy < 0 || tailNy > hitNy + 0.03) continue;
          const y1 = topY + clamp(tailNy, 0, hitNy) * (botY - topY);
          const y2 = topY + clamp(headNy, 0, hitNy) * (botY - topY);
          const ny1 = (y1 - topY) / (botY - topY);
          const ny2 = (y2 - topY) / (botY - topY);

          ctx.fillStyle = laneColors[n.lane];
          ctx.beginPath();
          ctx.moveTo(laneX(n.lane + 0.1, ny1), y1);
          ctx.lineTo(laneX(n.lane + 0.9, ny1), y1);
          ctx.lineTo(laneX(n.lane + 0.9, ny2), y2);
          ctx.lineTo(laneX(n.lane + 0.1, ny2), y2);
          ctx.closePath();
          ctx.fill();
        }

        // 底部按键与命中涟漪
        for (let i = 0; i < 4; i++) {
          const x1 = laneX(i + 0.08, hitNy), x2 = laneX(i + 0.92, hitNy);
          const mx = (x1 + x2) * 0.5;
          const f = laneFlash[i];
          ctx.fillStyle = f > 0.05 ? laneColors[i] : "rgba(255,255,255,0.12)";
          ctx.beginPath();
          ctx.roundRect(x1, hitY + 8 * u, x2 - x1, 30 * u, 8 * u);
          ctx.fill();
          if (f > 0.05) {
            ctx.save();
            ctx.strokeStyle = laneColors[i];
            ctx.globalAlpha = f;
            ctx.lineWidth = 4 * u;
            ctx.beginPath();
            ctx.ellipse(mx, hitY, (32 + (1 - f) * 78) * u, (12 + (1 - f) * 28) * u, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        }

        // 连击数字
        ctx.fillStyle = "#FFFFFF";
        ctx.font = `900 ${Math.round(72 * u)}px -apple-system, "PingFang SC", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(`${combo}`, cx, h * 0.04);
        ctx.fillStyle = "#C4A8FF";
        ctx.font = `700 ${Math.round(22 * u)}px -apple-system, "PingFang SC", sans-serif`;
        ctx.fillText("COMBO", cx, h * 0.04 + 78 * u);
        drawBadge(headline);
      },
    };
  },
});
