AVSLook.sample("N1092", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    const lines = [
      [{ t: "function ", c: "#C084FC" }, { t: "clampFrame", c: "#38BDF8" }, { t: "(t, fps = ", c: "#E2E8F0" }, { t: "60", c: "#FBBF24" }, { t: ") {", c: "#E2E8F0" }],
      [{ t: "  // 保留 2 空格缩进与清晰括号层级", c: "#64748B" }],
      [{ t: "  const ", c: "#C084FC" }, { t: "frame", c: "#E2E8F0" }, { t: " = Math.", c: "#E2E8F0" }, { t: "round", c: "#38BDF8" }, { t: "(t * fps);", c: "#E2E8F0" }],
      [{ t: "  const ", c: "#C084FC" }, { t: "label", c: "#E2E8F0" }, { t: " = ", c: "#E2E8F0" }, { t: '"READY_01"', c: "#34D399" }, { t: ";", c: "#E2E8F0" }],
      [{ t: "  return ", c: "#C084FC" }, { t: "{ frame, label };", c: "#E2E8F0" }],
      [{ t: "}", c: "#E2E8F0" }]
    ];

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const focusLine = p < 0.35 ? -1 : (p < 0.68 ? 2 : 3);

      ctx.fillStyle = "#0F172A";
      ctx.fillRect(0, 0, w, h);

      const pad = Math.round(Math.min(w, h) * 0.06);
      const boxW = w - pad * 2;
      const boxH = h - pad * 2;

      // Clean editor window frame
      ctx.fillStyle = "#141B2D";
      ctx.beginPath();
      ctx.roundRect(pad, pad, boxW, boxH, 12);
      ctx.fill();
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Top bar
      const barH = Math.round(boxH * 0.12);
      ctx.fillStyle = "#1E293B";
      ctx.fillRect(pad + 1, pad + 1, boxW - 2, barH);
      ["#EF4444", "#F59E0B", "#22C55E"].forEach((c, i) => {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc(pad + 22 + i * 18, pad + barH / 2, 5, 0, Math.PI * 2);
        ctx.fill();
      });
      const mfs = Math.max(10, Math.round(Math.min(w, h) * 0.02));
      ctx.fillStyle = "#94A3B8";
      ctx.font = `700 ${mfs}px "SF Mono", Menlo, Consolas, monospace`;
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText("clampFrame.js  ·  MONOSPACE SYNTAX", pad + boxW - 18, pad + barH / 2);

      // Code lines with restrained 4-color syntax palette & focus dimming
      const codeFs = Math.max(12, Math.round(Math.min(boxW * 0.024, boxH * 0.062)));
      const lineH = Math.round(codeFs * 1.95);
      const startY = pad + barH + Math.round(boxH * 0.10);
      const gutterX = pad + 24;
      const codeX = pad + 56;

      // Subtle indent guide at 2 spaces
      ctx.strokeStyle = "rgba(148,163,184,0.16)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(codeX + codeFs * 1.2, startY + lineH * 0.6);
      ctx.lineTo(codeX + codeFs * 1.2, startY + lineH * 4.9);
      ctx.stroke();

      ctx.font = `500 ${codeFs}px "SF Mono", Menlo, Consolas, monospace`;
      ctx.textBaseline = "middle";
      lines.forEach((segs, idx) => {
        const ly = startY + idx * lineH;
        const dimmed = focusLine >= 0 && focusLine !== idx;
        if (focusLine === idx) {
          ctx.fillStyle = "rgba(56,189,248,0.14)";
          ctx.fillRect(pad + 2, ly - lineH * 0.45, boxW - 4, lineH * 0.9);
          ctx.fillStyle = "#38BDF8";
          ctx.fillRect(pad + 2, ly - lineH * 0.45, 4, lineH * 0.9);
        }
        ctx.save();
        ctx.globalAlpha = dimmed ? 0.34 : 1;
        ctx.fillStyle = "#475569";
        ctx.textAlign = "right";
        ctx.fillText(String(idx + 1), gutterX + 16, ly);

        ctx.textAlign = "left";
        let cx = codeX;
        segs.forEach((s) => {
          ctx.fillStyle = s.c;
          ctx.fillText(s.t, cx, ly);
          cx += ctx.measureText(s.t).width;
        });
        ctx.restore();
      });

      // Footer note
      ctx.fillStyle = "#64748B";
      ctx.font = `600 ${mfs}px monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";
      ctx.fillText("CLEAR 0/O & 1/l/I  ·  INDENT PRESERVED  ·  FOCUS DIMMING", pad + 18, pad + boxH - 14);
    }

    draw(0);
    return { seek: draw };
  }
});
