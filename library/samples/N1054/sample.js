AVSLook.sample("N1054", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const intro = AVSLook.ease.out(AVSLook.seg(p, 0, 0.28));
      const scan = AVSLook.ease.io(AVSLook.seg(p, 0.38, 0.72));
      const highlight = AVSLook.ease.io(AVSLook.seg(p, 0.72, 0.94));

      // Warm poster stock background
      ctx.fillStyle = "#F4EFE6";
      ctx.fillRect(0, 0, w, h);

      // Subtle margin guide grid (fades in during scan phase)
      const padX = Math.round(w * (wide ? 0.055 : 0.07));
      const padY = Math.round(h * (wide ? 0.08 : 0.06));
      if (scan > 0.01) {
        ctx.save();
        ctx.strokeStyle = `rgba(217,56,30,${0.26 * scan})`;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 5]);
        ctx.strokeRect(padX, padY, w - padX * 2, h - padY * 2);
        ctx.restore();
      }

      // Giant display typography occupying >55% area with intentional edge bleed
      ctx.save();
      const lines = wide ? ["TYPE", "FIRST"] : ["TYPE", "IS", "FORM"];
      const fontSize = wide ? Math.round(h * 0.41) : Math.round(w * 0.42);
      ctx.font = `900 ${fontSize}px "Helvetica Neue", Arial, sans-serif`;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";

      const lineH = fontSize * 0.84;
      const totalH = lineH * lines.length;
      const startY = h * 0.52 - totalH / 2 + lineH / 2;

      lines.forEach((word, i) => {
        const slide = (1 - intro) * (i % 2 === 0 ? -w * 0.12 : w * 0.12);
        const bleedX = (i === 0 ? -w * 0.025 : w * 0.03) + slide;
        const y = startY + i * lineH;
        // Accent color on primary focal word
        ctx.fillStyle = i === 1 ? "#D9381E" : "#141414";
        ctx.fillText(word, bleedX, y);
      });
      ctx.restore();

      // Tiny corner micro-metadata (6:1+ contrast in size)
      const microSize = Math.max(12, Math.round(Math.min(w, h) * 0.022));
      ctx.font = `700 ${microSize}px "SF Mono", Menlo, monospace`;
      ctx.fillStyle = "#141414";
      ctx.textBaseline = "top";
      ctx.textAlign = "left";
      ctx.fillText("EXHIBITION NO.09  /  DISPLAY TYPE", padX, padY);

      ctx.textAlign = "right";
      ctx.fillText("2026.10.18 — 11.24", w - padX, padY);

      // Bottom rule + micro info
      const botY = h - padY;
      ctx.fillStyle = "#141414";
      ctx.fillRect(padX, botY - microSize * 1.9, w - padX * 2, 1.5);
      ctx.textBaseline = "bottom";
      ctx.textAlign = "left";
      ctx.fillText("HALL B · WEST BUND · SHANGHAI", padX, botY);
      ctx.textAlign = "right";
      ctx.fillStyle = "#D9381E";
      ctx.fillText("SCALE RATIO 9.4 : 1", w - padX, botY);

      // Area coverage badge in final phase
      if (highlight > 0.02) {
        const bw = Math.round(w * (wide ? 0.24 : 0.44));
        const bh = Math.round(microSize * 2.4);
        const bx = w - padX - bw;
        const by = padY + microSize * 2.1;
        ctx.save();
        ctx.globalAlpha = highlight;
        ctx.fillStyle = "#141414";
        ctx.fillRect(bx, by, bw, bh);
        ctx.fillStyle = "#F4EFE6";
        ctx.font = `700 ${Math.round(microSize * 0.92)}px "SF Mono", Menlo, monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("TYPE AREA 62% · BLEED ON", bx + bw / 2, by + bh / 2);
        ctx.restore();
      }
    }

    draw(0);
    return { seek: draw };
  }
});
