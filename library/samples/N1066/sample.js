AVSLook.sample("N1066", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const railAmt = AVSLook.ease.io(AVSLook.seg(p, 0.08, 0.35));
      const grow = AVSLook.ease.out(AVSLook.seg(p, 0.25, 0.72));

      ctx.fillStyle = "#F8FAFC";
      ctx.fillRect(0, 0, w, h);

      const cols = wide ? 4 : 2;
      const padX = Math.round(w * 0.06);
      const topY = Math.round(h * 0.14);
      const gutter = Math.round(w * (wide ? 0.022 : 0.04));
      const colW = (w - padX * 2 - gutter * (cols - 1)) / cols;
      const availH = h - topY - Math.round(h * 0.07);

      const fs = Math.max(12, Math.round(Math.min(w, h) * 0.026));
      ctx.fillStyle = "#0F172A";
      ctx.font = `800 ${fs}px "PingFang SC", sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(`栏式网格 (${cols} 列垂直轨 · 纵向自由流动)`, padX, Math.round(h * 0.05));

      // Vertical column guide bands
      if (railAmt > 0.01) {
        ctx.save();
        for (let c = 0; c < cols; c++) {
          const cx = padX + c * (colW + gutter);
          ctx.fillStyle = `rgba(37,99,235,${0.08 * railAmt})`;
          ctx.fillRect(cx, topY - 8, colW, availH + 16);
          ctx.strokeStyle = `rgba(37,99,235,${0.32 * railAmt})`;
          ctx.lineWidth = 1;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(cx, topY - 8); ctx.lineTo(cx, topY + availH + 8);
          ctx.moveTo(cx + colW, topY - 8); ctx.lineTo(cx + colW, topY + availH + 8);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Column masonry-like cards (strict horizontal rail alignment, free vertical heights)
      const colData = wide ? [
        [{ h: 0.44, bg: "#0F172A", fg: "#FFFFFF", label: "COL 1 · 长文导读" }, { h: 0.36, bg: "#FFFFFF", fg: "#0F172A", label: "COL 1 · 延伸注记" }],
        [{ h: 0.26, bg: "#2563EB", fg: "#FFFFFF", label: "COL 2 · 速览" }, { h: 0.52, bg: "#FFFFFF", fg: "#0F172A", label: "COL 2 · 图表详情" }],
        [{ h: 0.56, bg: "#FFFFFF", fg: "#0F172A", label: "COL 3 · 竖幅配图" }, { h: 0.24, bg: "#E2E8F0", fg: "#0F172A", label: "COL 3 · 引语" }],
        [{ h: 0.34, bg: "#FFFFFF", fg: "#0F172A", label: "COL 4 · 摘要" }, { h: 0.40, bg: "#0D9488", fg: "#FFFFFF", label: "COL 4 · 索引卡" }]
      ] : [
        [{ h: 0.36, bg: "#0F172A", fg: "#FFFFFF", label: "COL 1 · 主卡" }, { h: 0.26, bg: "#FFFFFF", fg: "#0F172A", label: "COL 1 · 短评" }, { h: 0.22, bg: "#E2E8F0", fg: "#0F172A", label: "COL 1 · 注记" }],
        [{ h: 0.24, bg: "#2563EB", fg: "#FFFFFF", label: "COL 2 · 速览" }, { h: 0.44, bg: "#FFFFFF", fg: "#0F172A", label: "COL 2 · 长图卡" }, { h: 0.18, bg: "#0D9488", fg: "#FFFFFF", label: "COL 2 · 索引" }]
      ];

      colData.forEach((cards, c) => {
        const cx = padX + c * (colW + gutter);
        let curY = topY;
        cards.forEach((card) => {
          const ch = Math.round(availH * card.h * grow);
          if (ch > 6) {
            ctx.fillStyle = card.bg;
            ctx.fillRect(cx, curY, colW, ch);
            ctx.strokeStyle = "#CBD5E1";
            ctx.lineWidth = 1;
            ctx.strokeRect(cx, curY, colW, ch);

            ctx.fillStyle = card.fg;
            ctx.font = `700 ${Math.max(10, Math.round(fs * 0.72))}px "PingFang SC", sans-serif`;
            ctx.textAlign = "left";
            ctx.textBaseline = "top";
            ctx.fillText(card.label, cx + 10, curY + 12);
          }
          curY += ch + Math.round(gutter * 0.85);
        });
      });
    }

    draw(0);
    return { seek: draw };
  }
});
