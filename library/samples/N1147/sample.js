AVSLook.sample("N1147", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, clamp } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    // Pre-simulate 2 pressurized soft-body rings in normalized coordinates
    const N = 24;
    const fps = 60;
    const totalF = 300;
    const dt = 1 / fps;
    const floorY = 0.84;

    function makeBlob(cx, cy, r, color, release) {
      const pts = Array.from({ length: N }, (_, i) => {
        const a = (i / N) * Math.PI * 2;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        return { x, y, px: x, py: y };
      });
      const restEdge = 2 * r * Math.sin(Math.PI / N);
      const restArea = 0.5 * N * r * r * Math.sin((Math.PI * 2) / N);
      return { pts, r, restEdge, restArea, color, release };
    }

    const rScale = wide ? 0.115 : 0.155;
    const blobs = [
      makeBlob(0.42, 0.24, rScale, "#FB7185", 0.05),
      makeBlob(0.56, 0.12, rScale * 0.92, "#34D399", 0.72)
    ];

    function polyArea(pts) {
      let s = 0;
      for (let i = 0; i < N; i++) {
        const a = pts[i], b = pts[(i + 1) % N];
        s += a.x * b.y - b.x * a.y;
      }
      return Math.abs(s) * 0.5;
    }

    const frames = [];
    for (let f = 0; f <= totalF; f++) {
      const tNow = f * dt;
      frames.push(blobs.map((bl) => bl.pts.map((p) => [p.x, p.y])));
      for (let sub = 0; sub < 4; sub++) {
        const hdt = dt / 4;
        for (const bl of blobs) {
          if (tNow < bl.release) continue;
          // Verlet integrate
          for (const p of bl.pts) {
            const vx = (p.x - p.px) * 0.992;
            const vy = (p.y - p.py) * 0.992;
            p.px = p.x; p.py = p.y;
            p.x += vx;
            p.y += vy + 2.1 * hdt * hdt;
          }
          // Pressure inflation
          const area = polyArea(bl.pts);
          const pForce = clamp((bl.restArea - area) / bl.restArea, -0.5, 0.9) * 0.018;
          for (let i = 0; i < N; i++) {
            const prev = bl.pts[(i - 1 + N) % N];
            const next = bl.pts[(i + 1) % N];
            const dx = next.x - prev.x, dy = next.y - prev.y;
            const len = Math.hypot(dx, dy) || 1e-5;
            // Outward normal (clockwise/ccw check via center)
            bl.pts[i].x += (dy / len) * pForce;
            bl.pts[i].y -= (dx / len) * pForce;
          }
          // Edge + cross-chord constraints
          for (let iter = 0; iter < 5; iter++) {
            for (let i = 0; i < N; i++) {
              const a = bl.pts[i], b = bl.pts[(i + 1) % N];
              const dx = b.x - a.x, dy = b.y - a.y;
              const d = Math.hypot(dx, dy) || 1e-5;
              const diff = ((d - bl.restEdge) / d) * 0.45;
              a.x += dx * diff; a.y += dy * diff;
              b.x -= dx * diff; b.y -= dy * diff;
            }
            for (const p of bl.pts) {
              if (p.y > floorY) { p.y = floorY; p.px = p.x - (p.x - p.px) * 0.82; }
              if (p.x < 0.10) p.x = 0.10;
              if (p.x > 0.90) p.x = 0.90;
            }
          }
        }
        // Soft-body pairwise repulsion
        if (tNow >= blobs[1].release) {
          for (const pa of blobs[0].pts) {
            for (const pb of blobs[1].pts) {
              const dx = pb.x - pa.x, dy = pb.y - pa.y;
              const d = Math.hypot(dx, dy);
              if (d < 0.042 && d > 1e-5) {
                const push = (0.042 - d) * 0.32;
                const nx = dx / d, ny = dy / d;
                pa.x -= nx * push; pa.y -= ny * push;
                pb.x += nx * push; pb.y += ny * push;
              }
            }
          }
        }
      }
    }

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#10141F";
        g.fillRect(0, 0, w, h);

        const fi = clamp(Math.floor(t * fps), 0, totalF);
        const unit = Math.min(w, h);
        const ox = (w - unit) * 0.5;
        const oy = (h - unit) * 0.5;

        // Ground line
        const fy = oy + floorY * unit;
        g.strokeStyle = "rgba(148,163,184,0.35)";
        g.lineWidth = 3;
        g.beginPath(); g.moveTo(ox + unit * 0.08, fy); g.lineTo(ox + unit * 0.92, fy); g.stroke();

        blobs.forEach((bl, bi) => {
          const pts = frames[fi][bi];
          g.beginPath();
          for (let i = 0; i < N; i++) {
            const p0 = pts[i], p1 = pts[(i + 1) % N];
            const mx = ox + ((p0[0] + p1[0]) * 0.5) * unit;
            const my = oy + ((p0[1] + p1[1]) * 0.5) * unit;
            if (i === 0) g.moveTo(mx, my);
            g.quadraticCurveTo(ox + p1[0] * unit, oy + p1[1] * unit, mx, my);
          }
          g.closePath();
          g.fillStyle = bl.color + "CC";
          g.fill();
          g.strokeStyle = "#FFFFFF";
          g.lineWidth = 2.5;
          g.stroke();
        });
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", softBodies: 2 };
      }
    };
  }
});
