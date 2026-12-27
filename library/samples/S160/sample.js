/* S160 机械爆炸拆解：装配体沿中心轴线按序匀速拉开，零件悬浮停稳露出内部嵌套与色块分工，再原路反向收回闭合。 */
AVSLook.sample("S160", {
  duration: 8,
  create({ root, w, h, params = {}, wide }) {
    const { ease, seg } = AVSLook;
    const headline = String(params.headline ?? "机械爆炸拆解").trim();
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
      ctx.fillStyle = "rgba(15,20,32,0.68)";
      ctx.strokeStyle = "rgba(96,196,255,0.32)";
      ctx.lineWidth = Math.max(1, u * 1.2);
      ctx.beginPath(); ctx.roundRect(pad, pad, boxW, boxH, r); ctx.fill(); ctx.stroke();
      const barH = Math.round(fs * 0.86);
      ctx.fillStyle = "#60C4FF";
      ctx.beginPath(); ctx.roundRect(pad + px, pad + (boxH - barH) * 0.5, barW, barH, barW * 0.5); ctx.fill();
      ctx.fillStyle = "#E5EEFF";
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText(text, pad + px + barW + gap, pad + boxH * 0.5 + fs * 0.03, maxTextW);
      ctx.restore();
    };

    const parts = [
      { name: "后盖壳体", offset: -2.2, color: "#3D4F6B", top: "#53688A", rad: 120, thick: 34 },
      { name: "铜质线圈", offset: -1.1, color: "#C87D32", top: "#E59D50", rad: 84, thick: 42 },
      { name: "核心转子", offset: 0.0,  color: "#D94848", top: "#F26B6B", rad: 56, thick: 52 },
      { name: "光学镜组", offset: 1.15, color: "#2D9D92", top: "#4CC4B8", rad: 94, thick: 28 },
      { name: "前压环",   offset: 2.25, color: "#263042", top: "#3D4B63", rad: 118, thick: 22 },
    ];

    const drawCyl = (cx, cy, rx, ry, thick, bodyCol, topCol) => {
      ctx.fillStyle = bodyCol;
      ctx.beginPath();
      ctx.ellipse(cx, cy + thick, rx, ry, 0, 0, Math.PI);
      ctx.lineTo(cx - rx, cy);
      ctx.ellipse(cx, cy, rx, ry, 0, Math.PI, 0, true);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = topCol;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.28)";
      ctx.lineWidth = 2 * u;
      ctx.stroke();
      ctx.fillStyle = "rgba(12,18,30,0.45)";
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * 0.32, ry * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
    };

    return {
      facts: () => ({ id: "S160", parts: parts.length }),
      seek(t) {
        ctx.fillStyle = "#0F1420";
        ctx.fillRect(0, 0, w, h);

        // 工程底图淡网格
        ctx.strokeStyle = "rgba(130, 155, 195, 0.08)";
        ctx.lineWidth = 1;
        const step = 48 * u;
        for (let x = 0; x < w; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
        for (let y = 0; y < h; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

        // 0.6..3.2 拉开，3.2..4.8 停稳展示，4.8..7.4 原路收回
        const openK = seg(t, 0.6, 3.2, ease.io) - seg(t, 4.8, 7.4, ease.io);
        const cx = w * 0.5, cy = h * 0.5;
        const axisDx = wide ? 145 * u : 55 * u;
        const axisDy = wide ? -55 * u : -118 * u;

        // 中心装配轴虚线
        ctx.save();
        ctx.strokeStyle = "rgba(96, 196, 255, 0.45)";
        ctx.lineWidth = 2 * u;
        ctx.setLineDash([8 * u, 8 * u]);
        ctx.beginPath();
        ctx.moveTo(cx - axisDx * 2.7, cy - axisDy * 2.7);
        ctx.lineTo(cx + axisDx * 2.7, cy + axisDy * 2.7);
        ctx.stroke();
        ctx.restore();

        // 零件由后到前绘制
        parts.forEach((p, idx) => {
          const stagger = Math.max(0, Math.min(1, openK * 1.18 - idx * 0.04));
          const px = cx + axisDx * p.offset * stagger;
          const py = cy + axisDy * p.offset * stagger;
          const rx = p.rad * (wide ? 1.05 : 0.92) * u;
          const ry = rx * 0.52;
          drawCyl(px, py, rx, ry, p.thick * u, p.color, p.top);

          // 停稳阶段显示零件标签引线
          const lblAlpha = seg(stagger, 0.72, 0.95, ease.out);
          if (lblAlpha > 0.02) {
            ctx.save();
            ctx.globalAlpha = lblAlpha;
            const side = idx % 2 === 0 ? 1 : -1;
            const lx = px + side * (rx + 42 * u);
            const ly = py + side * 26 * u;
            ctx.strokeStyle = "rgba(220,235,255,0.5)";
            ctx.lineWidth = 1.6 * u;
            ctx.beginPath(); ctx.moveTo(px + side * rx * 0.7, py); ctx.lineTo(lx, ly); ctx.stroke();
            ctx.fillStyle = "#E5EEFF";
            ctx.font = `600 ${Math.round(22 * u)}px -apple-system, "PingFang SC", sans-serif`;
            ctx.textAlign = side > 0 ? "left" : "right";
            ctx.textBaseline = "middle";
            ctx.fillText(p.name, lx + side * 8 * u, ly);
            ctx.restore();
          }
        });
        drawBadge(headline);
      },
    };
  },
});
