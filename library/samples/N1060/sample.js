AVSLook.sample("N1060", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    const screens = [
      { no: "01", chap: "锚点确立", title: "第一屏：锁定左轴与章节眉标", body: "全篇所有屏幕共用同一条左对齐基准线，读者翻屏时视线无需左右搜寻。", color: "#2563EB" },
      { no: "02", chap: "单层递进", title: "第二屏：只引入一个核心数据层", body: "本屏仅展示关键转化曲线与单句解读，克制信息密度避免移动端过载。", color: "#0D9488" },
      { no: "03", chap: "收束行动", title: "第三屏：固定坐标收束结论", body: "沿同一左轴落位最终建议与核对清单，形成连贯顺滑的长图阅读节奏。", color: "#D97706" }
    ];

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      // Smooth stepped scroll from screen 0 -> 1 -> 2
      const scrollPos = AVSLook.ease.io(AVSLook.seg(p, 0.18, 0.45)) + AVSLook.ease.io(AVSLook.seg(p, 0.56, 0.84));
      const activeIdx = Math.min(2, Math.round(scrollPos));

      ctx.fillStyle = "#0F172A";
      ctx.fillRect(0, 0, w, h);

      // Mobile/editorial viewport frame centered
      const vw = wide ? Math.round(Math.min(w * 0.52, h * 0.88)) : Math.round(w * 0.88);
      const vh = Math.round(h * 0.88);
      const vx = Math.round((w - vw) / 2);
      const vy = Math.round((h - vh) / 2);

      ctx.fillStyle = "#F8FAFC";
      ctx.fillRect(vx, vy, vw, vh);

      // Clip inside viewport
      ctx.save();
      ctx.beginPath();
      ctx.rect(vx, vy, vw, vh);
      ctx.clip();

      const headerH = Math.round(vh * 0.11);
      const railX = vx + Math.round(vw * 0.10);
      const contentW = vw - Math.round(vw * 0.20);
      const bodyH = vh - headerH;

      // Scrolling screens
      screens.forEach((sc, i) => {
        const sy = vy + headerH + (i - scrollPos) * bodyH;
        // Subtle separator
        ctx.fillStyle = "#E2E8F0";
        ctx.fillRect(vx, sy, vw, 1);

        const fs = Math.max(13, Math.round(vw * 0.044));
        ctx.fillStyle = sc.color;
        ctx.font = `800 ${Math.round(fs * 0.78)}px monospace`;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(`SECTION ${sc.no} · ${sc.chap}`, railX, sy + Math.round(bodyH * 0.08));

        ctx.fillStyle = "#0F172A";
        ctx.font = `800 ${Math.round(fs * 1.15)}px "PingFang SC", sans-serif`;
        ctx.fillText(sc.title, railX, sy + Math.round(bodyH * 0.16));

        // Single visual layer card per screen
        const cardY = sy + Math.round(bodyH * 0.29);
        const cardH = Math.round(bodyH * 0.36);
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(railX, cardY, contentW, cardH);
        ctx.strokeStyle = "#CBD5E1";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(railX, cardY, contentW, cardH);
        ctx.fillStyle = sc.color;
        ctx.fillRect(railX, cardY, 6, cardH);

        // Distinct diagram per screen
        if (i === 0) {
          for (let k = 0; k < 3; k++) {
            ctx.fillStyle = k === 0 ? sc.color : "#E2E8F0";
            ctx.fillRect(railX + 22, cardY + 20 + k * Math.round(cardH * 0.26), contentW * (0.72 - k * 0.15), Math.round(cardH * 0.16));
          }
        } else if (i === 1) {
          ctx.beginPath();
          const pts = [0.75, 0.62, 0.48, 0.32, 0.18];
          pts.forEach((yv, idx) => {
            const px = railX + 24 + (contentW - 48) * (idx / 4);
            const py = cardY + cardH * yv;
            if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          });
          ctx.strokeStyle = sc.color;
          ctx.lineWidth = 3.5;
          ctx.stroke();
        } else {
          for (let k = 0; k < 3; k++) {
            const cy = cardY + Math.round(cardH * (0.24 + k * 0.26));
            ctx.fillStyle = sc.color;
            ctx.fillRect(railX + 22, cy - 6, 12, 12);
            ctx.fillStyle = "#334155";
            ctx.fillRect(railX + 44, cy - 4, contentW * 0.64, 8);
          }
        }

        // Body text aligned to locked railX
        ctx.fillStyle = "#475569";
        ctx.font = `500 ${Math.max(11, Math.round(fs * 0.72))}px "PingFang SC", sans-serif`;
        ctx.fillText(sc.body.slice(0, 22), railX, cardY + cardH + Math.round(bodyH * 0.06));
        ctx.fillText(sc.body.slice(22), railX, cardY + cardH + Math.round(bodyH * 0.12));
      });

      // PINNED Left Anchor Alignment Laser
      ctx.save();
      ctx.strokeStyle = "rgba(239,68,68,0.65)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(railX, vy + headerH);
      ctx.lineTo(railX, vy + vh);
      ctx.stroke();
      ctx.restore();

      // PINNED Top Chapter Anchor Bar
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(vx, vy, vw, headerH);
      ctx.fillStyle = "#E2E8F0";
      ctx.fillRect(vx, vy + headerH - 1.5, vw, 1.5);
      const tabW = contentW / 3;
      screens.forEach((sc, i) => {
        const tx = railX + i * tabW;
        const isAct = i === activeIdx;
        ctx.fillStyle = isAct ? sc.color : "#94A3B8";
        ctx.font = `800 ${Math.max(10, Math.round(vw * 0.032))}px monospace`;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(`${sc.no} ${sc.chap}`, tx, vy + headerH / 2);
        if (isAct) {
          ctx.fillRect(tx, vy + headerH - 3.5, tabW * 0.72, 3.5);
        }
      });

      ctx.restore();

      // Outer frame stroke
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 2;
      ctx.strokeRect(vx, vy, vw, vh);
    }

    draw(0);
    return { seek: draw };
  }
});
