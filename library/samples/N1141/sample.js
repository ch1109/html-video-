AVSLook.sample("N1141", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, clamp, seg, ease } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    const maxDepth = 8;

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#0B111A";
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        const depthProg = seg(t, 0.15, 3.15, ease.out) * maxDepth;
        const sway = Math.sin((t / 5.0) * Math.PI * 2) * 0.11;
        const spread = 0.42 + sway;

        const baseLen = unit * (wide ? 0.24 : 0.22);
        const rootX = w * 0.5;
        const rootY = h * 0.88;
        let drawnBranches = 0;

        function branch(x, y, len, ang, depth) {
          if (depth >= maxDepth) return;
          const grow = clamp(depthProg - depth, 0, 1);
          if (grow <= 0) return;
          drawnBranches++;
          const curLen = len * grow;
          const nx = x + Math.cos(ang) * curLen;
          const ny = y + Math.sin(ang) * curLen;

          const ratio = depth / (maxDepth - 1);
          g.strokeStyle = depth >= maxDepth - 2 ? "#34D399" : `hsl(${198 - ratio * 45}, 78%, ${56 + ratio * 16}%)`;
          g.lineWidth = Math.max(1.2, (maxDepth - depth) * (unit * 0.0022));
          g.lineCap = "round";
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(nx, ny);
          g.stroke();

          if (grow > 0.72) {
            branch(nx, ny, len * 0.72, ang - spread, depth + 1);
            branch(nx, ny, len * 0.72, ang + spread, depth + 1);
          }
        }

        branch(rootX, rootY, baseLen, -Math.PI / 2, 0);

        const fs = Math.round(unit * 0.026);
        g.fillStyle = "#CBD5E1";
        g.font = `600 ${fs}px monospace`;
        g.textAlign = "left";
        g.fillText(`DEPTH ${Math.min(maxDepth, Math.ceil(depthProg))}/${maxDepth}  ANGLE ${(spread * 180 / Math.PI).toFixed(1)}°  SEGMENTS ${drawnBranches}`, w * 0.06, h * 0.08);
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", maxDepth };
      }
    };
  }
});
