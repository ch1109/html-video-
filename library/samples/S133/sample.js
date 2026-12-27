/* S133 星河泛舟：横跨夜空的紫色银河倒映在湖中，一人撑着挂灯小舟在中线附近轻轻漂荡。 */
AVSLook.sample("S133", {
  duration: 8,
  create({ root, w, h }) {
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    const stars = Array.from({ length: 70 }, (_, i) => ({
      x: ((i * 97 + 13) % 100) / 100,
      y: ((i * 53 + 7) % 52) / 100,
      r: (1.2 + (i % 3) * 0.9) * u,
      ph: i * 0.9,
    }));

    return {
      facts: () => ({ id: "S133", stars: stars.length }),
      seek(t) {
        const midY = h * 0.56;
        // 夜空与湖面渐变
        const sky = ctx.createLinearGradient(0, 0, 0, midY);
        sky.addColorStop(0, "#0A091E");
        sky.addColorStop(1, "#24194A");
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, midY);

        const lake = ctx.createLinearGradient(0, midY, 0, h);
        lake.addColorStop(0, "#1C143D");
        lake.addColorStop(1, "#070716");
        ctx.fillStyle = lake;
        ctx.fillRect(0, midY, w, h - midY);

        // 紫色斜跨银河与湖面镜像倒影
        const drawGalaxy = (flip) => {
          ctx.save();
          if (flip) {
            ctx.translate(0, midY * 2);
            ctx.scale(1, -1);
            ctx.globalAlpha = 0.55;
          }
          const g = ctx.createLinearGradient(w * 0.1, h * 0.05, w * 0.9, midY * 0.95);
          g.addColorStop(0, "rgba(168, 85, 247, 0)");
          g.addColorStop(0.5, "rgba(192, 132, 252, 0.36)");
          g.addColorStop(1, "rgba(129, 140, 248, 0)");
          ctx.strokeStyle = g;
          ctx.lineWidth = 150 * u;
          ctx.beginPath();
          ctx.moveTo(w * 0.08, h * 0.08);
          ctx.quadraticCurveTo(w * 0.5, h * 0.24, w * 0.92, midY * 0.82);
          ctx.stroke();

          stars.forEach((s) => {
            const tw = 0.45 + 0.55 * Math.sin(t * 2.2 + s.ph);
            ctx.fillStyle = `rgba(255, 248, 255, ${tw})`;
            ctx.beginPath(); ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2); ctx.fill();
          });
          ctx.restore();
        };
        drawGalaxy(false);
        drawGalaxy(true);

        // 小舟在湖面中线附近轻荡
        const bx = w * 0.5 + Math.sin(t * 0.6) * 42 * u;
        const by = midY + 18 * u + Math.sin(t * 1.5) * 6 * u;
        const tilt = Math.sin(t * 1.5) * 0.035;

        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(tilt);
        // 船身剪影
        ctx.fillStyle = "#110E1E";
        ctx.beginPath();
        ctx.moveTo(-105 * u, 0);
        ctx.quadraticCurveTo(0, 38 * u, 115 * u, -6 * u);
        ctx.lineTo(88 * u, 18 * u);
        ctx.quadraticCurveTo(0, 42 * u, -82 * u, 16 * u);
        ctx.closePath(); ctx.fill();
        // 撑舟人剪影
        ctx.beginPath(); ctx.arc(-18 * u, -46 * u, 13 * u, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.roundRect(-30 * u, -32 * u, 24 * u, 42 * u, 8 * u); ctx.fill();
        // 船头挂灯暖光
        const lx = 98 * u, ly = -24 * u;
        const lg = ctx.createRadialGradient(lx, ly, 4 * u, lx, ly, 76 * u);
        lg.addColorStop(0, "rgba(255, 224, 130, 0.95)");
        lg.addColorStop(0.35, "rgba(255, 179, 71, 0.35)");
        lg.addColorStop(1, "rgba(255, 179, 71, 0)");
        ctx.fillStyle = lg;
        ctx.beginPath(); ctx.arc(lx, ly, 76 * u, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#FFF7CC";
        ctx.beginPath(); ctx.arc(lx, ly, 9 * u, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      },
    };
  },
});
