AVSLook.sample("N1091", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    // 5x7 crisp bitmap pixel glyphs for "PIXEL"
    const FONT = {
      P: ["11110","10001","10001","11110","10000","10000","10000"],
      I: ["11111","00100","00100","00100","00100","00100","11111"],
      X: ["10001","10001","01010","00100","01010","10001","10001"],
      E: ["11111","10000","10000","11110","10000","10000","11111"],
      L: ["10000","10000","10000","10000","10000","10000","11111"]
    };

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const gridAlpha = AVSLook.ease.io(AVSLook.seg(p, 0.25, 0.62));
      const revealCount = Math.floor(AVSLook.seg(p, 0, 0.40) * 5) + 1;

      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = "#0B110D";
      ctx.fillRect(0, 0, w, h);

      // CRT subtle scanlines
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 2);

      // Integer pixel unit size
      const word = "PIXEL";
      const totalCols = word.length * 6 - 1;
      const cell = Math.max(6, Math.floor(Math.min((w * 0.80) / totalCols, (h * 0.38) / 7)));
      const gridW = totalCols * cell;
      const gridH = 7 * cell;
      const ox = Math.floor((w - gridW) / 2);
      const oy = Math.floor(h * 0.47 - gridH / 2);

      // Integer pixel grid overlay
      if (gridAlpha > 0.01) {
        ctx.strokeStyle = `rgba(34,197,94,${0.25 * gridAlpha})`;
        ctx.lineWidth = 1;
        for (let c = 0; c <= totalCols; c++) {
          ctx.beginPath(); ctx.moveTo(ox + c * cell, oy); ctx.lineTo(ox + c * cell, oy + gridH); ctx.stroke();
        }
        for (let r = 0; r <= 7; r++) {
          ctx.beginPath(); ctx.moveTo(ox, oy + r * cell); ctx.lineTo(ox + gridW, oy + r * cell); ctx.stroke();
        }
      }

      // Draw crisp zero-antialiasing pixel blocks
      word.split("").forEach((ch, ci) => {
        if (ci >= revealCount) return;
        const rows = FONT[ch];
        for (let r = 0; r < 7; r++) {
          for (let c = 0; c < 5; c++) {
            if (rows[r][c] === "1") {
              const px = ox + (ci * 6 + c) * cell;
              const py = oy + r * cell;
              ctx.fillStyle = "#4ADE80";
              ctx.fillRect(px, py, cell - 1, cell - 1);
            }
          }
        }
      });

      const fs = Math.max(11, Math.round(Math.min(w, h) * 0.022));
      ctx.fillStyle = "#4ADE80";
      ctx.font = `700 ${fs}px "Courier New", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText("BITMAP PIXEL TYPOGRAPHY · 5x7 INTEGER MATRIX", w / 2, Math.round(h * 0.10));

      ctx.fillStyle = "#86EFAC";
      ctx.textBaseline = "bottom";
      ctx.fillText(`PIXEL UNIT: ${cell}PX (INTEGER)  ·  ANTIALIASING: OFF  ·  8-BIT CRT`, w / 2, Math.round(h * 0.88));
    }

    draw(0);
    return { seek: draw };
  }
});
