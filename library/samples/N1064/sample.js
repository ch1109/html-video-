AVSLook.sample("N1064", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    // Organic ceramic vase profile: returns right-edge X offset for normalized y in [0,1]
    function vaseHalfWidth(ny, maxR) {
      if (ny < 0.14) return maxR * (0.42 - ny * 0.4);
      if (ny < 0.28) return maxR * (0.36 + (ny - 0.14) * 0.9);
      if (ny < 0.68) return maxR * (0.49 + Math.sin((ny - 0.28) / 0.40 * Math.PI) * 0.51);
      return maxR * (0.49 + (1 - ny) * 0.25);
    }

    const textPool = "依主体外轮廓动态调整每行文字起始坐标与行宽，让文字紧贴呼应器物曲线却始终保留均匀缓冲呼吸带。人物五官与器物核心特征区绝不被遮挡，打破呆板矩形框的生硬割裂，形成图文一体的呼吸节奏。";

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const wrapAmt = AVSLook.ease.io(AVSLook.seg(p, 0.12, 0.48));
      const bufferShow = AVSLook.ease.io(AVSLook.seg(p, 0.55, 0.85));

      ctx.fillStyle = "#F6F3EC";
      ctx.fillRect(0, 0, w, h);

      const padX = Math.round(w * 0.06);
      const topY = Math.round(h * 0.16);
      const areaH = Math.round(h * 0.72);
      const vaseCx = wide ? Math.round(w * 0.24) : Math.round(w * 0.22);
      const maxR = wide ? Math.round(w * 0.145) : Math.round(w * 0.175);
      const bufferPx = Math.round(Math.min(w, h) * 0.042);

      // Header
      const fs = Math.max(12, Math.round(Math.min(w, h) * 0.026));
      ctx.fillStyle = "#1E293B";
      ctx.font = `800 ${fs}px "PingFang SC", sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("图文绕排避让 · SUBJECT-AWARE WRAP", padX, Math.round(h * 0.055));

      // Draw organic vase silhouette
      ctx.save();
      ctx.beginPath();
      const steps = 40;
      for (let i = 0; i <= steps; i++) {
        const ny = i / steps;
        const y = topY + ny * areaH;
        const hw = vaseHalfWidth(ny, maxR);
        if (i === 0) ctx.moveTo(vaseCx + hw, y); else ctx.lineTo(vaseCx + hw, y);
      }
      for (let i = steps; i >= 0; i--) {
        const ny = i / steps;
        const y = topY + ny * areaH;
        const hw = vaseHalfWidth(ny, maxR);
        ctx.lineTo(vaseCx - hw, y);
      }
      ctx.closePath();
      ctx.fillStyle = "#1F3A5F";
      ctx.fill();
      ctx.restore();

      // Draw contour buffer guide
      if (bufferShow > 0.01) {
        ctx.save();
        ctx.strokeStyle = `rgba(220,38,38,${0.75 * bufferShow})`;
        ctx.lineWidth = 1.8;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const ny = i / steps;
          const y = topY + ny * areaH;
          const rx = vaseCx + vaseHalfWidth(ny, maxR) + bufferPx;
          if (i === 0) ctx.moveTo(rx, y); else ctx.lineTo(rx, y);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Dynamic wrapped text lines following contour
      const bodyFs = Math.max(12, Math.round(Math.min(w, h) * (wide ? 0.028 : 0.025)));
      const lineH = Math.round(bodyFs * 1.65);
      const rightEdge = w - padX;
      const numLines = Math.floor(areaH / lineH);
      const rigidX = vaseCx + maxR + bufferPx;

      ctx.font = `500 ${bodyFs}px "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.fillStyle = "#1E293B";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";

      let cursor = 0;
      for (let li = 0; li < numLines; li++) {
        const ly = topY + li * lineH;
        const ny = AVSLook.clamp((ly + bodyFs * 0.5 - topY) / areaH, 0, 1);
        const contourX = vaseCx + vaseHalfWidth(ny, maxR) + bufferPx;
        const lx = AVSLook.lerp(rigidX, contourX, wrapAmt);
        const availW = Math.max(60, rightEdge - lx);
        const charsPerLine = Math.max(4, Math.floor(availW / (bodyFs * 1.02)));
        let lineStr = "";
        for (let c = 0; c < charsPerLine; c++) {
          lineStr += textPool[(cursor + c) % textPool.length];
        }
        cursor = (cursor + charsPerLine) % textPool.length;
        ctx.fillText(lineStr, lx, ly);

        // Subtle baseline indicator
        ctx.fillStyle = "rgba(31,58,95,0.12)";
        ctx.fillRect(lx, ly + bodyFs + 4, availW, 1);
        ctx.fillStyle = "#1E293B";
      }

      // Footer note
      ctx.fillStyle = "#64748B";
      ctx.font = `700 ${Math.max(10, Math.round(fs * 0.72))}px monospace`;
      ctx.fillText(wrapAmt > 0.5 ? "WRAP: CONTOUR ACTIVE · BUFFER 20PX" : "WRAP: RIGID BOX", padX, h - Math.round(h * 0.075));
    }

    draw(0);
    return { seek: draw };
  }
});
