AVSLook.sample("N1055", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    const episodes = [
      { ep: "EP.14", accent: "#E05A2B", title: "网格系统拆解", sub: "GRID ANATOMY", motif: "grid" },
      { ep: "EP.15", accent: "#2563EB", title: "字体字距微调", sub: "OPTICAL KERNING", motif: "rings" },
      { ep: "EP.16", accent: "#0D9488", title: "暗场明度阶梯", sub: "DARK ELEVATION", motif: "bars" }
    ];

    function drawCover(x, y, cw, ch, ep, activeAmt) {
      ctx.save();
      ctx.translate(x, y);
      // Card background
      ctx.fillStyle = "#181B22";
      ctx.fillRect(0, 0, cw, ch);
      ctx.strokeStyle = activeAmt > 0.5 ? ep.accent : "#333A48";
      ctx.lineWidth = activeAmt > 0.5 ? 2.5 : 1.2;
      ctx.strokeRect(0, 0, cw, ch);

      const pad = Math.round(cw * 0.08);
      const topH = Math.round(ch * 0.14);
      const artY = topH + Math.round(ch * 0.04);
      const artH = Math.round(ch * 0.44);
      const titleY = artY + artH + Math.round(ch * 0.08);

      // Locked header: brand badge + ep tag
      ctx.fillStyle = "#F8FAFC";
      ctx.fillRect(pad, pad, Math.round(cw * 0.16), Math.round(topH * 0.46));
      ctx.fillStyle = "#181B22";
      ctx.font = `800 ${Math.max(9, Math.round(cw * 0.052))}px sans-serif`;
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";
      ctx.fillText("LAB", pad + cw * 0.08, pad + topH * 0.23);

      ctx.fillStyle = ep.accent;
      ctx.font = `700 ${Math.max(10, Math.round(cw * 0.062))}px monospace`;
      ctx.textAlign = "right";
      ctx.fillText(ep.ep, cw - pad, pad + topH * 0.23);

      // Swappable visual slot
      ctx.fillStyle = "#0F1218";
      ctx.fillRect(pad, artY, cw - pad * 2, artH);
      ctx.save();
      ctx.beginPath();
      ctx.rect(pad, artY, cw - pad * 2, artH);
      ctx.clip();
      const cx = cw / 2, cy = artY + artH / 2;
      if (ep.motif === "grid") {
        ctx.strokeStyle = ep.accent;
        ctx.lineWidth = 2;
        for (let i = 1; i <= 3; i++) {
          ctx.strokeRect(pad + i * 14, artY + i * 10, cw - pad * 2 - i * 28, artH - i * 20);
        }
      } else if (ep.motif === "rings") {
        for (let i = 1; i <= 4; i++) {
          ctx.beginPath();
          ctx.arc(cx, cy, Math.min(cw, artH) * 0.11 * i, 0, Math.PI * 2);
          ctx.strokeStyle = i === 2 ? ep.accent : "rgba(255,255,255,0.28)";
          ctx.lineWidth = i === 2 ? 3 : 1.5;
          ctx.stroke();
        }
      } else {
        for (let i = 0; i < 5; i++) {
          const bh = artH * (0.25 + i * 0.14);
          const bw = (cw - pad * 2 - 24) / 5;
          ctx.fillStyle = i === 3 ? ep.accent : `rgba(255,255,255,${0.15 + i * 0.12})`;
          ctx.fillRect(pad + 6 + i * (bw + 3), artY + artH - bh - 6, bw, bh);
        }
      }
      ctx.restore();

      // Locked title baseline
      ctx.fillStyle = "#F8FAFC";
      ctx.font = `800 ${Math.max(13, Math.round(cw * 0.095))}px "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(ep.title, pad, titleY);

      ctx.fillStyle = "#94A3B8";
      ctx.font = `600 ${Math.max(9, Math.round(cw * 0.048))}px monospace`;
      ctx.fillText(ep.sub, pad, titleY + Math.round(cw * 0.135));

      // Locked bottom brand rail
      ctx.fillStyle = ep.accent;
      ctx.fillRect(pad, ch - pad - 5, cw - pad * 2, 5);
      ctx.restore();

      return { badgeY: y + pad + topH * 0.23, titleBaseY: y + titleY };
    }

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const guideAmt = AVSLook.ease.io(AVSLook.seg(p, 0.22, 0.55));
      const activeIdx = Math.min(2, Math.floor(p * 3));

      ctx.fillStyle = "#0B0E14";
      ctx.fillRect(0, 0, w, h);

      // Header label
      const fs = Math.max(13, Math.round(Math.min(w, h) * 0.028));
      ctx.fillStyle = "#E2E8F0";
      ctx.font = `700 ${fs}px "PingFang SC", sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("系列封面规范 · 跨期坐标锁定", Math.round(w * 0.05), Math.round(h * 0.06));

      const coords = [];
      if (wide) {
        const gap = Math.round(w * 0.032);
        const cw = Math.round((w * 0.9 - gap * 2) / 3);
        const ch = Math.round(h * 0.68);
        const startX = Math.round((w - (cw * 3 + gap * 2)) / 2);
        const startY = Math.round(h * 0.18);
        episodes.forEach((ep, idx) => {
          coords.push(drawCover(startX + idx * (cw + gap), startY, cw, ch, ep, idx === activeIdx ? 1 : 0));
        });
        // Horizontal alignment lasers proving locked baselines across covers
        if (guideAmt > 0.01 && coords.length) {
          ctx.save();
          ctx.strokeStyle = `rgba(250,204,21,${0.85 * guideAmt})`;
          ctx.lineWidth = 1.5;
          ctx.setLineDash([7, 5]);
          [coords[0].badgeY, coords[0].titleBaseY].forEach((ly) => {
            ctx.beginPath();
            ctx.moveTo(startX - 18, ly);
            ctx.lineTo(w - startX + 18, ly);
            ctx.stroke();
          });
          ctx.restore();
        }
      } else {
        const cw = Math.round(w * 0.72);
        const ch = Math.round(h * 0.25);
        const startX = Math.round((w - cw) / 2);
        const gap = Math.round(h * 0.03);
        const startY = Math.round(h * 0.14);
        episodes.forEach((ep, idx) => {
          coords.push(drawCover(startX, startY + idx * (ch + gap), cw, ch, ep, idx === activeIdx ? 1 : 0));
        });
        if (guideAmt > 0.01) {
          ctx.save();
          ctx.strokeStyle = `rgba(250,204,21,${0.85 * guideAmt})`;
          ctx.lineWidth = 1.5;
          ctx.setLineDash([7, 5]);
          const railX = startX + Math.round(cw * 0.08);
          ctx.beginPath();
          ctx.moveTo(railX, startY - 12);
          ctx.lineTo(railX, startY + 3 * ch + 2 * gap + 12);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Status pill
      ctx.fillStyle = "#94A3B8";
      ctx.font = `600 ${Math.max(11, Math.round(fs * 0.78))}px monospace`;
      ctx.textAlign = "right";
      ctx.fillText(`LOCKED ANCHOR · SLOT ${episodes[activeIdx].ep}`, Math.round(w * 0.95), Math.round(h * 0.065));
    }

    draw(0);
    return { seek: draw };
  }
});
