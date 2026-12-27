AVSLook.sample("N1173", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    function project(p, cam) {
      // Translate relative to camera
      const dx = p[0] - cam.x, dy = p[1] - cam.y, dz = p[2] - cam.z;
      // Yaw around Y
      const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
      const x1 = dx * cy - dz * sy;
      const z1 = dx * sy + dz * cy;
      // Pitch around X
      const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
      const y2 = dy * cp - z1 * sp;
      const z2 = dy * sp + z1 * cp;
      const depth = Math.max(0.4, z2);
      const fov = Math.min(w, h) * 1.15;
      return { x: w * 0.5 + (x1 / depth) * fov, y: h * 0.52 - (y2 / depth) * fov, z: depth };
    }

    const cubeVerts = [
      [-0.65, 0, -0.65], [0.65, 0, -0.65], [0.65, 0, 0.65], [-0.65, 0, 0.65],
      [-0.65, 1.3, -0.65], [0.65, 1.3, -0.65], [0.65, 1.3, 0.65], [-0.65, 1.3, 0.65]
    ];
    const faces = [
      { idx: [4, 5, 6, 7], col: "#FCD34D" },
      { idx: [0, 1, 5, 4], col: "#F59E0B" },
      { idx: [1, 2, 6, 5], col: "#D97706" },
      { idx: [2, 3, 7, 6], col: "#B45309" },
      { idx: [3, 0, 4, 7], col: "#EAB308" }
    ];

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#0B111B";
        g.fillRect(0, 0, w, h);

        const a = (t / 5.0) * Math.PI * 2;
        const yaw = Math.sin(a) * 0.52;
        const dist = 5.4 + Math.cos(a) * 0.65;
        const cam = {
          x: Math.sin(yaw) * dist,
          y: 2.35 + Math.sin(a * 2) * 0.25,
          z: -Math.cos(yaw) * dist,
          yaw: yaw,
          pitch: -0.38
        };

        // Ground perspective grid (y=0)
        g.strokeStyle = "rgba(148,163,184,0.22)";
        g.lineWidth = 1.5;
        for (let k = -4; k <= 4; k++) {
          const a0 = project([k, 0, -4], cam), a1 = project([k, 0, 4], cam);
          g.beginPath(); g.moveTo(a0.x, a0.y); g.lineTo(a1.x, a1.y); g.stroke();
          const b0 = project([-4, 0, k], cam), b1 = project([4, 0, k], cam);
          g.beginPath(); g.moveTo(b0.x, b0.y); g.lineTo(b1.x, b1.y); g.stroke();
        }

        // Tracked 3D feature crosses on ground plane
        for (const [tx, tz] of [[-2, -2], [2, -2], [-2, 2], [2, 2], [-3, 0], [3, 0], [0, -3], [0, 3]]) {
          const tp = project([tx, 0, tz], cam);
          g.strokeStyle = "#34D399";
          g.lineWidth = 2;
          g.beginPath();
          g.moveTo(tp.x - 8, tp.y); g.lineTo(tp.x + 8, tp.y);
          g.moveTo(tp.x, tp.y - 8); g.lineTo(tp.x, tp.y + 8);
          g.stroke();
          g.strokeRect(tp.x - 10, tp.y - 10, 20, 20);
        }

        // Contact shadow on ground plane
        const sh = [[-0.55, 0, -0.55], [0.95, 0, -0.45], [0.95, 0, 0.85], [-0.55, 0, 0.75]].map((v) => project(v, cam));
        g.fillStyle = "rgba(0,0,0,0.48)";
        g.beginPath();
        sh.forEach((p, i) => { if (i === 0) g.moveTo(p.x, p.y); else g.lineTo(p.x, p.y); });
        g.closePath();
        g.fill();

        // Project & painter-sort 3D cube faces
        const pv = cubeVerts.map((v) => project(v, cam));
        const sorted = faces
          .map((f) => ({
            col: f.col,
            pts: f.idx.map((i) => pv[i]),
            z: f.idx.reduce((s, i) => s + pv[i].z, 0) / 4
          }))
          .sort((a, b) => b.z - a.z);

        for (const f of sorted) {
          g.fillStyle = f.col;
          g.strokeStyle = "#0F172A";
          g.lineWidth = 2;
          g.beginPath();
          f.pts.forEach((p, i) => { if (i === 0) g.moveTo(p.x, p.y); else g.lineTo(p.x, p.y); });
          g.closePath();
          g.fill();
          g.stroke();
        }

        const fs = Math.round(Math.min(w, h) * 0.025);
        g.fillStyle = "#34D399";
        g.font = `600 ${fs}px monospace`;
        g.textAlign = "left";
        g.fillText(`3D MATCHMOVE · YAW ${(yaw * 180 / Math.PI).toFixed(1)}° · SOLVE ERROR 0.24px`, w * 0.06, h * 0.09);
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", solveErrorPx: 0.24 };
      }
    };
  }
});
