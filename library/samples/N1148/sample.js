AVSLook.sample("N1148", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, clamp } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    const cols = 18, rows = 12;
    const fps = 60, totalF = 300, dt = 1 / fps;
    const restX = (wide ? 0.62 : 0.76) / (cols - 1);
    const restY = (wide ? 0.56 : 0.42) / (rows - 1);
    const startX = 0.5 - (restX * (cols - 1)) * 0.5;
    const startY = wide ? 0.16 : 0.22;

    const pts = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = startX + c * restX;
        const y = startY + r * restY;
        const pinned = r === 0 && (c === 0 || c === 4 || c === 9 || c === 13 || c === cols - 1);
        pts.push({ x, y, z: 0, px: x, py: y, pz: 0, pinned });
      }
    }

    const frames = [];
    for (let f = 0; f <= totalF; f++) {
      const tNow = f * dt;
      frames.push(pts.map((p) => [p.x, p.y, p.z]));
      const wind = 0.55 + 0.55 * Math.sin(tNow * 2.1) + 0.25 * Math.sin(tNow * 5.3);

      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (p.pinned) continue;
        const vx = (p.x - p.px) * 0.985;
        const vy = (p.y - p.py) * 0.985;
        const vz = (p.z - p.pz) * 0.985;
        p.px = p.x; p.py = p.y; p.pz = p.z;
        const wave = Math.sin(p.x * 14 - tNow * 6.5 + p.y * 5);
        p.x += vx + wind * 0.42 * dt * dt;
        p.y += vy + 1.35 * dt * dt;
        p.z += vz + (wind * wave * 1.45) * dt * dt;
      }

      for (let iter = 0; iter < 5; iter++) {
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const a = pts[r * cols + c];
            if (c + 1 < cols) {
              const b = pts[r * cols + c + 1];
              const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
              const d = Math.hypot(dx, dy, dz) || 1e-5;
              const diff = (d - restX) / d;
              if (!a.pinned && !b.pinned) {
                a.x += dx * diff * 0.5; a.y += dy * diff * 0.5; a.z += dz * diff * 0.5;
                b.x -= dx * diff * 0.5; b.y -= dy * diff * 0.5; b.z -= dz * diff * 0.5;
              } else if (!a.pinned) {
                a.x += dx * diff; a.y += dy * diff; a.z += dz * diff;
              } else if (!b.pinned) {
                b.x -= dx * diff; b.y -= dy * diff; b.z -= dz * diff;
              }
            }
            if (r + 1 < rows) {
              const b = pts[(r + 1) * cols + c];
              const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
              const d = Math.hypot(dx, dy, dz) || 1e-5;
              const diff = (d - restY) / d;
              if (!a.pinned && !b.pinned) {
                a.x += dx * diff * 0.5; a.y += dy * diff * 0.5; a.z += dz * diff * 0.5;
                b.x -= dx * diff * 0.5; b.y -= dy * diff * 0.5; b.z -= dz * diff * 0.5;
              } else if (!a.pinned) {
                a.x += dx * diff; a.y += dy * diff; a.z += dz * diff;
              } else if (!b.pinned) {
                b.x -= dx * diff; b.y -= dy * diff; b.z -= dz * diff;
              }
            }
          }
        }
      }
    }

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#0B111E";
        g.fillRect(0, 0, w, h);

        const fi = clamp(Math.floor(t * fps), 0, totalF);
        const pos = frames[fi];

        // Hanging rod
        g.strokeStyle = "#64748B";
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo((startX - 0.04) * w, startY * h);
        g.lineTo((startX + restX * (cols - 1) + 0.04) * w, startY * h);
        g.stroke();

        // Shaded cloth quads
        for (let r = 0; r < rows - 1; r++) {
          for (let c = 0; c < cols - 1; c++) {
            const p0 = pos[r * cols + c];
            const p1 = pos[r * cols + c + 1];
            const p2 = pos[(r + 1) * cols + c + 1];
            const p3 = pos[(r + 1) * cols + c];
            const dz = (p1[2] - p0[2]) * 18 + (p3[2] - p0[2]) * 10;
            const light = clamp(0.55 + dz, 0.22, 1.0);
            const R = Math.round(28 + light * 48);
            const G = Math.round(78 + light * 124);
            const B = Math.round(148 + light * 102);

            g.fillStyle = `rgb(${R},${G},${B})`;
            g.beginPath();
            g.moveTo(p0[0] * w, p0[1] * h);
            g.lineTo(p1[0] * w, p1[1] * h);
            g.lineTo(p2[0] * w, p2[1] * h);
            g.lineTo(p3[0] * w, p3[1] * h);
            g.closePath();
            g.fill();
            g.strokeStyle = "rgba(255,255,255,0.08)";
            g.lineWidth = 0.8;
            g.stroke();
          }
        }

        // Pin rings
        g.fillStyle = "#F8FAFC";
        for (let c = 0; c < cols; c++) {
          if (!pts[c].pinned) continue;
          const p = pos[c];
          g.beginPath(); g.arc(p[0] * w, p[1] * h, 5, 0, Math.PI * 2); g.fill();
        }
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", mesh: `${cols}x${rows}` };
      }
    };
  }
});
