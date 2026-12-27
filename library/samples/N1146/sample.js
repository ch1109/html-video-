AVSLook.sample("N1146", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, clamp } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    const cols = wide ? 13 : 9;
    const rows = wide ? 9 : 13;
    const fps = 60;
    const totalF = 300;
    const dt = 1 / fps;

    const nodes = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const pinned = r === 0 || r === rows - 1 || c === 0 || c === cols - 1;
        nodes.push({
          x: 0.10 + (c / (cols - 1)) * 0.80,
          y: 0.12 + (r / (rows - 1)) * 0.76,
          vx: 0, vy: 0, pinned
        });
      }
    }
    const links = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        if (c + 1 < cols) {
          const j = i + 1;
          links.push([i, j, Math.hypot(nodes[j].x - nodes[i].x, nodes[j].y - nodes[i].y)]);
        }
        if (r + 1 < rows) {
          const j = i + cols;
          links.push([i, j, Math.hypot(nodes[j].x - nodes[i].x, nodes[j].y - nodes[i].y)]);
        }
      }
    }

    const frames = [];
    const kSpring = 240;
    const damp = 3.2;

    for (let f = 0; f <= totalF; f++) {
      frames.push(nodes.map((n) => [n.x, n.y]));
      // Two deterministic impulse plucks
      if (f === 28) {
        const ci = Math.floor(rows / 2) * cols + Math.floor(cols / 2);
        nodes[ci].vy += 1.45;
        nodes[ci].vx += 0.35;
      }
      if (f === 155) {
        const ci = Math.floor(rows * 0.35) * cols + Math.floor(cols * 0.65);
        nodes[ci].vx -= 1.35;
        nodes[ci].vy -= 1.05;
      }

      for (let sub = 0; sub < 3; sub++) {
        const hdt = dt / 3;
        const fx = new Float32Array(nodes.length);
        const fy = new Float32Array(nodes.length);
        for (const [i, j, rest] of links) {
          const a = nodes[i], b = nodes[j];
          const dx = b.x - a.x, dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 1e-5;
          const force = kSpring * (dist - rest);
          const ux = dx / dist, uy = dy / dist;
          fx[i] += force * ux; fy[i] += force * uy;
          fx[j] -= force * ux; fy[j] -= force * uy;
        }
        for (let i = 0; i < nodes.length; i++) {
          const n = nodes[i];
          if (n.pinned) continue;
          n.vx += (fx[i] - damp * n.vx) * hdt;
          n.vy += (fy[i] - damp * n.vy) * hdt;
          n.x += n.vx * hdt;
          n.y += n.vy * hdt;
        }
      }
    }

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#0B101B";
        g.fillRect(0, 0, w, h);

        const fi = clamp(Math.floor(t * fps), 0, totalF);
        const pos = frames[fi];

        for (const [i, j, rest] of links) {
          const a = pos[i], b = pos[j];
          const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
          const strain = clamp(Math.abs(dist - rest) / (rest * 0.28), 0, 1);
          const r = Math.round(56 + strain * 195);
          const gg = Math.round(189 - strain * 60);
          const bl = Math.round(248 - strain * 190);
          g.strokeStyle = `rgb(${r},${gg},${bl})`;
          g.lineWidth = 1.6 + strain * 2.4;
          g.beginPath();
          g.moveTo(a[0] * w, a[1] * h);
          g.lineTo(b[0] * w, b[1] * h);
          g.stroke();
        }

        for (let i = 0; i < nodes.length; i++) {
          const [x, y] = pos[i];
          g.fillStyle = nodes[i].pinned ? "#94A3B8" : "#F8FAFC";
          g.beginPath();
          g.arc(x * w, y * h, nodes[i].pinned ? 4.5 : 3.2, 0, Math.PI * 2);
          g.fill();
        }
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", nodes: nodes.length, links: links.length };
      }
    };
  }
});
