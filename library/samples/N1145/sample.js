AVSLook.sample("N1145", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, rng, clamp } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    const rand = rng(1381);
    const N = 84;
    const fps = 60;
    const totalF = 300;
    const obs = { x: 0.5, y: 0.5, r: 0.085 };

    const boids = Array.from({ length: N }, () => {
      const ang = rand() * Math.PI * 2;
      const spd = 0.0055 + rand() * 0.0025;
      return {
        x: rand(), y: rand(),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd
      };
    });

    const frames = [];
    for (let f = 0; f <= totalF; f++) {
      frames.push(boids.map((b) => [b.x, b.y, Math.atan2(b.vy, b.vx)]));
      for (let i = 0; i < N; i++) {
        const b = boids[i];
        let sx = 0, sy = 0, ax = 0, ay = 0, cx = 0, cy = 0, cnt = 0;
        for (let j = 0; j < N; j++) {
          if (i === j) continue;
          const o = boids[j];
          const dx = o.x - b.x, dy = o.y - b.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < 0.0095 && d2 > 1e-7) {
            const d = Math.sqrt(d2);
            if (d < 0.036) { sx -= dx / d; sy -= dy / d; }
            ax += o.vx; ay += o.vy;
            cx += o.x; cy += o.y;
            cnt++;
          }
        }
        if (cnt > 0) {
          ax = ax / cnt - b.vx; ay = ay / cnt - b.vy;
          cx = cx / cnt - b.x; cy = cy / cnt - b.y;
          b.vx += sx * 0.00055 + ax * 0.055 + cx * 0.0038;
          b.vy += sy * 0.00055 + ay * 0.055 + cy * 0.0038;
        }
        // Center obstacle avoidance
        const odx = b.x - obs.x, ody = b.y - obs.y;
        const od = Math.hypot(odx, ody);
        if (od < obs.r + 0.075 && od > 1e-4) {
          const push = (obs.r + 0.075 - od) * 0.018;
          b.vx += (odx / od) * push;
          b.vy += (ody / od) * push;
        }
        // Soft margin turn
        if (b.x < 0.06) b.vx += 0.0006;
        if (b.x > 0.94) b.vx -= 0.0006;
        if (b.y < 0.06) b.vy += 0.0006;
        if (b.y > 0.94) b.vy -= 0.0006;

        const spd = Math.hypot(b.vx, b.vy) || 1e-4;
        const lim = clamp(spd, 0.0045, 0.0085);
        b.vx = (b.vx / spd) * lim;
        b.vy = (b.vy / spd) * lim;
        b.x = clamp(b.x + b.vx, 0.01, 0.99);
        b.y = clamp(b.y + b.vy, 0.01, 0.99);
      }
    }

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#08121E";
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        const fi = clamp(Math.floor(t * fps), 0, totalF);

        // Central obstacle
        g.fillStyle = "rgba(56,189,248,0.08)";
        g.strokeStyle = "rgba(56,189,248,0.45)";
        g.lineWidth = 2;
        g.beginPath();
        g.arc(obs.x * w, obs.y * h, obs.r * unit, 0, Math.PI * 2);
        g.fill();
        g.stroke();

        // Highlight perception radius of boid #0
        const b0 = frames[fi][0];
        g.save();
        g.setLineDash([5, 5]);
        g.strokeStyle = "rgba(251,191,36,0.45)";
        g.lineWidth = 1.5;
        g.beginPath();
        g.arc(b0[0] * w, b0[1] * h, 0.095 * unit, 0, Math.PI * 2);
        g.stroke();
        g.restore();

        // Short trails + boid arrows
        const sz = Math.max(7, unit * 0.013);
        for (let i = 0; i < N; i++) {
          // 4-frame tail
          g.strokeStyle = i === 0 ? "rgba(251,191,36,0.55)" : "rgba(56,189,248,0.25)";
          g.lineWidth = i === 0 ? 2.2 : 1.3;
          g.beginPath();
          for (let k = Math.max(0, fi - 6); k <= fi; k++) {
            const p = frames[k][i];
            if (k === Math.max(0, fi - 6)) g.moveTo(p[0] * w, p[1] * h);
            else g.lineTo(p[0] * w, p[1] * h);
          }
          g.stroke();

          const [bx, by, ang] = frames[fi][i];
          g.save();
          g.translate(bx * w, by * h);
          g.rotate(ang);
          g.fillStyle = i === 0 ? "#FBBF24" : "#7DD3FC";
          g.beginPath();
          g.moveTo(sz, 0);
          g.lineTo(-sz * 0.75, sz * 0.52);
          g.lineTo(-sz * 0.35, 0);
          g.lineTo(-sz * 0.75, -sz * 0.52);
          g.closePath();
          g.fill();
          g.restore();
        }
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", agents: N };
      }
    };
  }
});
