AVSLook.sample("N1059", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const gridAlpha = AVSLook.ease.io(AVSLook.seg(p, 0.08, 0.32));
      const snapAmt = AVSLook.ease.out(AVSLook.seg(p, 0.30, 0.62));
      const pulse = AVSLook.ease.io(AVSLook.seg(p, 0.68, 0.92));

      ctx.fillStyle = "#F4F5F7";
      ctx.fillRect(0, 0, w, h);

      const cols = wide ? 4 : 2;
      const rows = wide ? 3 : 5;
      const padX = Math.round(w * 0.06);
      const padY = Math.round(h * 0.12);
      const gap = Math.round(Math.min(w, h) * 0.022);
      const cw = (w - padX * 2 - gap * (cols - 1)) / cols;
      const ch = (h - padY * 2 - gap * (rows - 1)) / rows;

      const cellRect = (c, r, cs, rs) => ({
        x: padX + c * (cw + gap),
        y: padY + r * (ch + gap),
        w: cs * cw + (cs - 1) * gap,
        h: rs * ch + (rs - 1) * gap
      });

      // Header
      const fs = Math.max(12, Math.round(Math.min(w, h) * 0.026));
      ctx.fillStyle = "#0F172A";
      ctx.font = `800 ${fs}px "PingFang SC", sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(`模块化栅格矩阵 (${cols}×${rows})`, padX, Math.round(h * 0.04));

      // Draw underlying matrix cells
      if (gridAlpha > 0.01) {
        ctx.save();
        ctx.strokeStyle = `rgba(37,99,235,${0.32 * gridAlpha})`;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const b = cellRect(c, r, 1, 1);
            ctx.strokeRect(b.x, b.y, b.w, b.h);
          }
        }
        ctx.restore();
      }

      const modules = wide ? [
        { c: 0, r: 0, cs: 2, rs: 2, bg: "#0F172A", fg: "#F8FAFC", tag: "2×2 HERO", title: "核心主模块", sub: "跨双列双行严格落线" },
        { c: 2, r: 0, cs: 1, rs: 1, bg: "#FFFFFF", fg: "#0F172A", tag: "1×1 KPI", title: "94.2%", sub: "对齐覆盖" },
        { c: 3, r: 0, cs: 1, rs: 1, bg: "#2563EB", fg: "#FFFFFF", tag: "1×1 TAG", title: "12px", sub: "统一槽宽" },
        { c: 2, r: 1, cs: 2, rs: 1, bg: "#FFFFFF", fg: "#0F172A", tag: "2×1 NOTE", title: "跨双列摘要条", sub: "底部齐平第 2 行基线" },
        { c: 0, r: 2, cs: 1, rs: 1, bg: "#FFFFFF", fg: "#0F172A", tag: "1×1 ITEM", title: "单元 A", sub: "行 3 · 列 1" },
        { c: 1, r: 2, cs: 2, rs: 1, bg: "#E2E8F0", fg: "#0F172A", tag: "2×1 BAR", title: "横向跨格索引", sub: "严守整数列宽" },
        { c: 3, r: 2, cs: 1, rs: 1, bg: "#FFFFFF", fg: "#0F172A", tag: "1×1 ITEM", title: "单元 B", sub: "行 3 · 列 4" }
      ] : [
        { c: 0, r: 0, cs: 2, rs: 2, bg: "#0F172A", fg: "#F8FAFC", tag: "2×2 HERO", title: "核心主模块", sub: "跨双列双行严格落线" },
        { c: 0, r: 2, cs: 1, rs: 1, bg: "#FFFFFF", fg: "#0F172A", tag: "1×1 KPI", title: "94.2%", sub: "对齐覆盖" },
        { c: 1, r: 2, cs: 1, rs: 1, bg: "#2563EB", fg: "#FFFFFF", tag: "1×1 TAG", title: "12px", sub: "统一槽宽" },
        { c: 0, r: 3, cs: 2, rs: 1, bg: "#FFFFFF", fg: "#0F172A", tag: "2×1 NOTE", title: "跨双列摘要条", sub: "严守整行基线" },
        { c: 0, r: 4, cs: 1, rs: 1, bg: "#E2E8F0", fg: "#0F172A", tag: "1×1 A", title: "单元 A", sub: "列 1" },
        { c: 1, r: 4, cs: 1, rs: 1, bg: "#FFFFFF", fg: "#0F172A", tag: "1×1 B", title: "单元 B", sub: "列 2" }
      ];

      modules.forEach((m, i) => {
        const b = cellRect(m.c, m.r, m.cs, m.rs);
        // Animate from slightly offset unaligned state into snapped grid
        const jitterX = (1 - snapAmt) * ((i % 2 === 0 ? -1 : 1) * 10);
        const jitterY = (1 - snapAmt) * ((i % 3 - 1) * 9);
        const x = b.x + jitterX, y = b.y + jitterY;
        ctx.fillStyle = m.bg;
        ctx.fillRect(x, y, b.w, b.h);
        ctx.strokeStyle = i === 0 && pulse > 0.3 ? "#2563EB" : "#CBD5E1";
        ctx.lineWidth = i === 0 && pulse > 0.3 ? 2.5 : 1;
        ctx.strokeRect(x, y, b.w, b.h);

        const pIn = Math.round(Math.min(b.w, b.h) * 0.11);
        ctx.fillStyle = m.bg === "#0F172A" || m.bg === "#2563EB" ? "rgba(255,255,255,0.65)" : "#64748B";
        ctx.font = `700 ${Math.max(9, Math.round(fs * 0.62))}px monospace`;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(m.tag, x + pIn, y + pIn);

        ctx.fillStyle = m.fg;
        ctx.font = `800 ${Math.max(13, Math.round(fs * (m.cs > 1 && m.rs > 1 ? 1.35 : 0.92)))}px "PingFang SC", sans-serif`;
        ctx.fillText(m.title, x + pIn, y + pIn + Math.round(fs * 1.05));

        ctx.fillStyle = m.bg === "#0F172A" || m.bg === "#2563EB" ? "rgba(255,255,255,0.78)" : "#475569";
        ctx.font = `500 ${Math.max(10, Math.round(fs * 0.66))}px "PingFang SC", sans-serif`;
        ctx.fillText(m.sub, x + pIn, y + b.h - pIn - Math.round(fs * 0.8));
      });
    }

    draw(0);
    return { seek: draw };
  }
});
