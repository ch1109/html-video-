/* S115 生长之树：树干从地面长出，分成两枝再不断细分，枝头最后绽开粉花，形成圆润树冠。 */
AVSLook.sample("S115", {
  duration: 7,
  create({ root, w, h, wide }) {
    const { ease, seg, clamp } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    // 预生成确定性分形枝干
    const branches = [];
    const blossoms = [];
    const maxDepth = 6;
    const baseLen = (wide ? 210 : 250) * u;
    const groundY = h * (wide ? 0.87 : 0.80);

    function build(x, y, ang, len, depth, idx) {
      const nx = x + Math.cos(ang) * len;
      const ny = y + Math.sin(ang) * len;
      branches.push({ x1: x, y1: y, x2: nx, y2: ny, depth, width: Math.max(2 * u, (maxDepth - depth + 1.4) * 3.8 * u) });
      if (depth >= maxDepth) {
        blossoms.push({ x: nx, y: ny, r: (12 + (idx % 5) * 3.2) * u, hue: idx % 3, idx });
        return;
      }
      const spread = 0.36 + (depth === 0 ? 0.05 : 0.02 * (depth % 2));
      const tilt = ((idx % 3) - 1) * 0.04;
      build(nx, ny, ang - spread + tilt, len * 0.74, depth + 1, idx * 2 + 1);
      build(nx, ny, ang + spread + tilt, len * 0.74, depth + 1, idx * 2 + 2);
    }
    build(w * 0.5, groundY, -Math.PI / 2, baseLen, 0, 0);

    const petalColors = ["#F8A5C2", "#F78FB3", "#FAD2E1"];

    return {
      facts: () => ({ id: "S115", branches: branches.length, blossoms: blossoms.length }),
      seek(t) {
        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, "#FAF4EE");
        bg.addColorStop(1, "#EFE3D6");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // 地面土坡
        ctx.fillStyle = "#D8C3AE";
        ctx.beginPath();
        ctx.ellipse(w * 0.5, groundY + 18 * u, w * 0.42, 42 * u, 0, 0, Math.PI * 2);
        ctx.fill();

        const sway = Math.sin(t * 1.4) * 0.012 * seg(t, 4.0, 6.0, ease.out);
        ctx.save();
        ctx.translate(w * 0.5, groundY);
        ctx.rotate(sway);
        ctx.translate(-w * 0.5, -groundY);

        // 分层生长树枝
        ctx.lineCap = "round";
        for (const b of branches) {
          const t0 = b.depth * 0.52;
          const k = seg(t, t0, t0 + 0.68, ease.out);
          if (k <= 0) continue;
          ctx.strokeStyle = b.depth < 2 ? "#5A3E2B" : b.depth < 4 ? "#6D4C36" : "#805B42";
          ctx.lineWidth = b.width;
          ctx.beginPath();
          ctx.moveTo(b.x1, b.y1);
          ctx.lineTo(b.x1 + (b.x2 - b.x1) * k, b.y1 + (b.y2 - b.y1) * k);
          ctx.stroke();
        }

        // 枝头粉花绽放
        for (const f of blossoms) {
          const delay = 3.55 + (f.idx % 16) * 0.09;
          const k = seg(t, delay, delay + 0.75, ease.back);
          if (k <= 0.01) continue;
          const r = f.r * clamp(k, 0, 1.15);
          ctx.save();
          ctx.translate(f.x, f.y);
          ctx.fillStyle = petalColors[f.hue];
          for (let p = 0; p < 5; p++) {
            const a = (p / 5) * Math.PI * 2 + f.idx * 0.3;
            ctx.beginPath();
            ctx.arc(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.56, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = "#FFF5E4";
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      },
    };
  },
});
