AVSLook.sample("N1164", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, rng } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    const rand = rng(1357);
    const lanterns = Array.from({ length: 22 }, (_, i) => {
      const layer = i < 9 ? 0 : i < 16 ? 1 : 2; // 0=far, 1=mid, 2=near
      return {
        layer,
        bx: 0.08 + rand() * 0.84,
        by: rand(),
        speed: layer === 0 ? 0.2 : layer === 1 ? 0.4 : 0.6, // exact integer-friendly cycle speeds over 5s
        swayAmp: (0.012 + rand() * 0.018) * (layer + 1) * 0.5,
        swayPh: rand() * Math.PI * 2,
        size: layer === 0 ? 0.018 : layer === 1 ? 0.030 : 0.044,
        alpha: layer === 0 ? 0.45 : layer === 1 ? 0.78 : 0.96
      };
    });

    const stars = Array.from({ length: 48 }, () => ({
      x: rand(), y: rand() * 0.75, r: 0.8 + rand() * 1.6, ph: rand() * Math.PI * 2
    }));

    return {
      duration: 5.0,
      seek(t) {
        const sky = g.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, "#070B1A");
        sky.addColorStop(0.68, "#131C3A");
        sky.addColorStop(1, "#2A1E3D");
        g.fillStyle = sky;
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        const cyc = t / 5.0;

        // Subtle twinkling stars
        for (const s of stars) {
          const al = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(cyc * Math.PI * 2 + s.ph));
          g.fillStyle = `rgba(226,232,240,${al.toFixed(2)})`;
          g.beginPath(); g.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2); g.fill();
        }

        // Rising warm lanterns sorted far -> near
        for (const lt of lanterns) {
          const yNorm = ((lt.by - cyc * lt.speed) % 1 + 1) % 1;
          const xNorm = lt.bx + Math.sin(cyc * Math.PI * 2 + lt.swayPh) * lt.swayAmp;
          const tilt = Math.cos(cyc * Math.PI * 2 + lt.swayPh) * 0.10;
          const x = xNorm * w;
          const y = (yNorm * 1.18 - 0.09) * h;
          const sz = unit * lt.size;
          const glow = 0.82 + 0.18 * Math.sin(cyc * Math.PI * 4 + lt.swayPh);

          g.save();
          g.translate(x, y);
          g.rotate(tilt);
          g.globalAlpha = lt.alpha;

          // Soft halo
          const rad = g.createRadialGradient(0, 0, sz * 0.2, 0, 0, sz * 2.2);
          rad.addColorStop(0, `rgba(251,191,36,${0.48 * glow})`);
          rad.addColorStop(1, "rgba(251,191,36,0)");
          g.fillStyle = rad;
          g.beginPath(); g.arc(0, 0, sz * 2.2, 0, Math.PI * 2); g.fill();

          // Lantern paper body
          const lg = g.createLinearGradient(0, -sz, 0, sz);
          lg.addColorStop(0, "#EA580C");
          lg.addColorStop(0.55, "#F59E0B");
          lg.addColorStop(1, "#FEF08A");
          g.fillStyle = lg;
          g.beginPath();
          g.roundRect(-sz * 0.62, -sz * 0.88, sz * 1.24, sz * 1.65, [sz * 0.35, sz * 0.35, sz * 0.14, sz * 0.14]);
          g.fill();
          g.restore();
        }

        // Dark horizon hill silhouette
        g.fillStyle = "#060812";
        g.beginPath();
        g.moveTo(0, h);
        g.lineTo(0, h * 0.90);
        g.quadraticCurveTo(w * 0.32, h * 0.83, w * 0.62, h * 0.91);
        g.quadraticCurveTo(w * 0.84, h * 0.95, w, h * 0.87);
        g.lineTo(w, h);
        g.closePath();
        g.fill();
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", lanterns: lanterns.length };
      }
    };
  }
});
