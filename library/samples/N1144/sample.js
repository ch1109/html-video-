AVSLook.sample("N1144", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, rng, seg, ease } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    const tile = Math.round(Math.min(w, h) / (wide ? 8 : 7));
    const cols = Math.ceil(w / tile) + 1;
    const rows = Math.ceil(h / tile) + 1;
    const rand = rng(1379);
    const initOri = Array.from({ length: rows * cols }, () => (rand() < 0.5 ? 0 : 1));

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#0E1726";
        g.fillRect(0, 0, w, h);

        const ox = (w - cols * tile) * 0.5;
        const oy = (h - rows * tile) * 0.5;
        const half = tile * 0.5;
        const maxDiag = cols + rows;

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const idx = r * cols + c;
            const diag = (r + c) / maxDiag;
            const flip1 = seg(t, 0.35 + diag * 1.4, 0.85 + diag * 1.4, ease.io);
            const flip2 = seg(t, 2.85 + diag * 1.4, 3.35 + diag * 1.4, ease.io);
            const ang = (initOri[idx] + flip1 + flip2) * (Math.PI * 0.5);

            const cx = ox + c * tile + half;
            const cy = oy + r * tile + half;

            g.save();
            g.translate(cx, cy);
            g.rotate(ang);

            // Subtle tile boundary
            g.strokeStyle = "rgba(148,163,184,0.10)";
            g.lineWidth = 1;
            g.strokeRect(-half, -half, tile, tile);

            // Two quarter-circle Truchet arcs meeting edge midpoints
            g.strokeStyle = "#F8FAFC";
            g.lineWidth = Math.max(4, tile * 0.14);
            g.lineCap = "round";
            g.beginPath();
            g.arc(-half, -half, half, 0, Math.PI * 0.5);
            g.stroke();

            g.strokeStyle = "#38BDF8";
            g.beginPath();
            g.arc(half, half, half, Math.PI, Math.PI * 1.5);
            g.stroke();

            g.restore();
          }
        }
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", tiles: rows * cols };
      }
    };
  }
});
