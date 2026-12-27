AVSLook.sample("N1129", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, clamp, rng } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    // Pre-simulate deterministic 2D rigid-body blocks in normalized box [0,1]x[0,1]
    const rand = rng(656);
    const labels = ["G", "R", "A", "V", "I", "T"];
    const colors = ["#F59E0B", "#38BDF8", "#F43F5E", "#10B981", "#A78BFA", "#FB923C"];
    const fpsSim = 60;
    const totalFrames = 300;
    const dt = 1 / fpsSim;
    const gravity = 2.45;
    const floorY = 0.84;
    const leftWall = 0.14;
    const rightWall = 0.86;
    const bw = wide ? 0.095 : 0.135;
    const bh = wide ? 0.135 : 0.095;

    const bodies = labels.map((ch, i) => ({
      ch,
      color: colors[i],
      x: 0.24 + i * 0.102 + (rand() - 0.5) * 0.03,
      y: -0.14 - i * 0.06,
      vx: (rand() - 0.5) * 0.26,
      vy: 0,
      ang: (rand() - 0.5) * 0.45,
      omega: (rand() - 0.5) * 2.4,
      release: i * 0.18,
      r: Math.hypot(bw, bh) * 0.44
    }));

    const frames = [];
    for (let f = 0; f <= totalFrames; f++) {
      const tNow = f * dt;
      frames.push(bodies.map((b) => ({ x: b.x, y: b.y, ang: b.ang, active: tNow >= b.release })));
      for (let sub = 0; sub < 2; sub++) {
        const hdt = dt * 0.5;
        for (const b of bodies) {
          if (tNow < b.release) continue;
          b.vy += gravity * hdt;
          b.x += b.vx * hdt;
          b.y += b.vy * hdt;
          b.ang += b.omega * hdt;

          // Floor collision with half-extents projected by angle
          const halfH = Math.abs(Math.cos(b.ang)) * (bh * 0.5) + Math.abs(Math.sin(b.ang)) * (bw * 0.5);
          if (b.y + halfH > floorY) {
            b.y = floorY - halfH;
            if (b.vy > 0.04) {
              b.vy = -b.vy * 0.36;
              b.vx *= 0.82;
              // Torque toward nearest 90-deg flat rest
              const target = Math.round(b.ang / (Math.PI * 0.5)) * (Math.PI * 0.5);
              b.omega = b.omega * 0.58 + (target - b.ang) * 4.5;
            } else {
              b.vy = 0;
              b.vx *= 0.86;
              const target = Math.round(b.ang / (Math.PI * 0.5)) * (Math.PI * 0.5);
              b.omega = b.omega * 0.72 + (target - b.ang) * 6.0;
            }
          }
          // Walls
          const halfW = Math.abs(Math.cos(b.ang)) * (bw * 0.5) + Math.abs(Math.sin(b.ang)) * (bh * 0.5);
          if (b.x - halfW < leftWall) { b.x = leftWall + halfW; b.vx = Math.abs(b.vx) * 0.45; }
          if (b.x + halfW > rightWall) { b.x = rightWall - halfW; b.vx = -Math.abs(b.vx) * 0.45; }
          b.omega *= 0.985;
        }
        // Pairwise rigid separation & impulse
        for (let i = 0; i < bodies.length; i++) {
          if (tNow < bodies[i].release) continue;
          for (let j = i + 1; j < bodies.length; j++) {
            if (tNow < bodies[j].release) continue;
            const a = bodies[i], b = bodies[j];
            const dx = b.x - a.x, dy = b.y - a.y;
            const dist = Math.hypot(dx, dy) || 1e-4;
            const minD = (a.r + b.r) * 0.92;
            if (dist < minD) {
              const nx = dx / dist, ny = dy / dist;
              const overlap = (minD - dist) * 0.5;
              a.x -= nx * overlap; a.y -= ny * overlap;
              b.x += nx * overlap; b.y += ny * overlap;
              const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
              const vn = rvx * nx + rvy * ny;
              if (vn < 0) {
                const imp = -1.34 * vn * 0.5;
                a.vx -= imp * nx; a.vy -= imp * ny;
                b.vx += imp * nx; b.vy += imp * ny;
                a.omega -= (nx * 0.6 - ny * 0.4) * imp * 3.5;
                b.omega += (nx * 0.6 - ny * 0.4) * imp * 3.5;
              }
            }
          }
        }
      }
    }

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#11161F";
        g.fillRect(0, 0, w, h);

        // Container frame
        const lx = leftWall * w, rx = rightWall * w, fy = floorY * h;
        g.strokeStyle = "rgba(148,163,184,0.22)";
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(lx, h * 0.14);
        g.lineTo(lx, fy);
        g.lineTo(rx, fy);
        g.lineTo(rx, h * 0.14);
        g.stroke();

        // Floor hatch marks
        g.strokeStyle = "rgba(148,163,184,0.16)";
        g.lineWidth = 1.5;
        for (let x = lx; x < rx; x += 18) {
          g.beginPath(); g.moveTo(x, fy); g.lineTo(x - 10, fy + 12); g.stroke();
        }

        const fi = clamp(Math.floor(t * fpsSim), 0, totalFrames - 1);
        const frac = clamp(t * fpsSim - fi, 0, 1);
        const s0 = frames[fi], s1 = frames[fi + 1];
        const pxW = bw * w, pxH = bh * h;

        for (let i = 0; i < bodies.length; i++) {
          const a = s0[i], b = s1[i];
          if (!a.active) continue;
          const x = (a.x + (b.x - a.x) * frac) * w;
          const y = (a.y + (b.y - a.y) * frac) * h;
          const ang = a.ang + (b.ang - a.ang) * frac;

          g.save();
          g.translate(x, y);
          g.rotate(ang);
          g.fillStyle = bodies[i].color;
          g.strokeStyle = "#0B0F17";
          g.lineWidth = 3;
          g.beginPath();
          g.roundRect(-pxW * 0.5, -pxH * 0.5, pxW, pxH, 8);
          g.fill();
          g.stroke();

          g.fillStyle = "#0B0F17";
          g.font = `900 ${Math.round(Math.min(pxW, pxH) * 0.56)}px "Noto Sans SC", sans-serif`;
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.fillText(bodies[i].ch, 0, 2);
          g.restore();
        }

        const fs = Math.round(Math.min(w, h) * 0.028);
        g.fillStyle = "#CBD5E1";
        g.font = `600 ${fs}px "Noto Sans SC", sans-serif`;
        g.textAlign = "left";
        g.fillText("刚体碰撞 · 零压扁 · 恢复系数 e=0.36", lx, h * 0.10);
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", bodies: bodies.length };
      }
    };
  }
});
