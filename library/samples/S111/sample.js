/* S111 流场丝线：四百多条细短线沿看不见的曲流前进，暖金和珊瑚线汇向右上，如风吹过丝绸。 */
AVSLook.sample("S111", {
  duration: 8,
  create({ root, w, h }) {
    const { rng } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    const rd = rng(1119);
    const count = 420;
    const strands = Array.from({ length: count }, (_, i) => ({
      x0: rd(),
      y0: rd(),
      speed: 0.08 + rd() * 0.09,
      len: (32 + rd() * 44) * u,
      warm: i % 2 === 0,
      alpha: 0.35 + rd() * 0.55,
    }));

    const fieldAngle = (nx, ny, t) => {
      const base = -0.52; // 汇向右上
      return base + Math.sin(nx * 4.2 + ny * 2.8 + t * 0.6) * 0.48 + Math.cos(ny * 5.0 - t * 0.45) * 0.25;
    };

    return {
      facts: () => ({ id: "S111", strands: count }),
      seek(t) {
        const bg = ctx.createLinearGradient(0, h, w, 0);
        bg.addColorStop(0, "#140E1A");
        bg.addColorStop(1, "#231524");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        ctx.lineCap = "round";
        for (const s of strands) {
          let nx = (s.x0 + t * s.speed * 0.85) % 1.08 - 0.04;
          let ny = ((s.y0 - t * s.speed * 0.48) % 1.08 + 1.08) % 1.08 - 0.04;
          const x1 = nx * w;
          const y1 = ny * h;
          const ang1 = fieldAngle(nx, ny, t);
          const mx = x1 + Math.cos(ang1) * s.len * 0.5;
          const my = y1 + Math.sin(ang1) * s.len * 0.5;
          const ang2 = fieldAngle(mx / w, my / h, t);
          const x2 = mx + Math.cos(ang2) * s.len * 0.5;
          const y2 = my + Math.sin(ang2) * s.len * 0.5;

          ctx.strokeStyle = s.warm ? `rgba(248, 200, 96, ${s.alpha})` : `rgba(244, 114, 108, ${s.alpha})`;
          ctx.lineWidth = 2.2 * u;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.quadraticCurveTo(mx, my, x2, y2);
          ctx.stroke();
        }
      },
    };
  },
});
