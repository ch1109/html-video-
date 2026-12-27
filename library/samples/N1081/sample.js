AVSLook.sample("N1081", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const cmp = AVSLook.ease.io(AVSLook.seg(p, 0.22, 0.56));

      ctx.fillStyle = "#FAF8F5";
      ctx.fillRect(0, 0, w, h);

      const padX = Math.round(w * 0.07);
      const fs = Math.max(13, Math.round(Math.min(w, h) * 0.028));

      ctx.fillStyle = "#64748B";
      ctx.font = `700 ${Math.max(10, Math.round(fs * 0.78))}px monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("TRUE ITALIC EMPHASIS · 原生真斜体 vs 机械倾倒", padX, Math.round(h * 0.065));

      // Editorial mixed quote showing True Italic Latin book title & foreign term
      const qY = Math.round(h * 0.22);
      const qFs = Math.round(Math.min(w, h) * (wide ? 0.044 : 0.034));
      ctx.fillStyle = "#1E293B";
      ctx.font = `400 ${qFs}px Georgia, "Songti SC", serif`;
      ctx.fillText("在经典著作 ", padX, qY);
      const w1 = ctx.measureText("在经典著作 ").width;
      ctx.fillStyle = "#B45309";
      ctx.font = `italic 400 ${qFs}px Georgia, "Times New Roman", serif`;
      ctx.fillText("The Elements of Typographic Style", padX + w1, qY);

      ctx.fillStyle = "#1E293B";
      ctx.font = `400 ${qFs}px Georgia, "Songti SC", serif`;
      ctx.fillText("中，作者以原生斜体区分术语 ", padX, qY + Math.round(qFs * 1.55));
      const w2 = ctx.measureText("中，作者以原生斜体区分术语 ").width;
      ctx.fillStyle = "#B45309";
      ctx.font = `italic 400 ${qFs}px Georgia, serif`;
      ctx.fillText("chiaroscuro", padX + w2, qY + Math.round(qFs * 1.55));

      // Specimen comparison cards at bottom: True Italic vs Mechanical Skew
      const boxY = Math.round(h * 0.50);
      const boxH = Math.round(h * 0.38);
      const gap = Math.round(w * 0.03);
      const bw = Math.round((w - padX * 2 - gap) / 2);

      // Left: True Italic
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(padX, boxY, bw, boxH);
      ctx.strokeStyle = "#15803D";
      ctx.lineWidth = 2;
      ctx.strokeRect(padX, boxY, bw, boxH);
      ctx.fillStyle = "#15803D";
      ctx.font = `700 ${Math.max(10, Math.round(fs * 0.72))}px monospace`;
      ctx.fillText("TRUE ITALIC · 重绘手写骨架 (a, f, g)", padX + 14, boxY + 14);
      ctx.fillStyle = "#0F172A";
      ctx.font = `italic 400 ${Math.round(boxH * 0.44)}px Georgia, "Times New Roman", serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("a f g", padX + bw / 2, boxY + boxH * 0.58);

      // Right: Mechanical Skewed Oblique (Fake Italic)
      const rx = padX + bw + gap;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(rx, boxY, bw, boxH);
      ctx.strokeStyle = "#DC2626";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(rx, boxY, bw, boxH);
      ctx.fillStyle = "#DC2626";
      ctx.font = `700 ${Math.max(10, Math.round(fs * 0.72))}px monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("FAKE SKEW · 机械倾倒无重绘", rx + 14, boxY + 14);

      ctx.save();
      ctx.translate(rx + bw / 2, boxY + boxH * 0.58);
      ctx.transform(1, 0, -0.26 * cmp, 1, 0, 0);
      ctx.fillStyle = "#64748B";
      ctx.font = `400 ${Math.round(boxH * 0.44)}px Georgia, "Times New Roman", serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("a f g", 0, 0);
      ctx.restore();
    }

    draw(0);
    return { seek: draw };
  }
});
