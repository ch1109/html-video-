AVSLook.sample("N1140", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, rng, clamp } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    const rand = rng(1375);
    const scale = 4;
    const fw = Math.max(96, Math.floor(w / scale));
    const fh = Math.max(96, Math.floor(h / scale));
    const off = document.createElement("canvas");
    off.width = fw;
    off.height = fh;
    const og = off.getContext("2d");
    const img = og.createImageData(fw, fh);

    const N = 26;
    const seeds = Array.from({ length: N }, (_, i) => ({
      bx: (0.08 + rand() * 0.84) * fw,
      by: (0.08 + rand() * 0.84) * fh,
      rx: (0.03 + rand() * 0.06) * fw,
      ry: (0.03 + rand() * 0.06) * fh,
      ph: rand() * Math.PI * 2,
      dir: i % 2 === 0 ? 1 : -1,
      hue: 195 + (i % 5) * 14
    }));

    const baseColors = seeds.map((_, i) => {
      const pal = [[18, 36, 56], [22, 48, 72], [15, 30, 48], [26, 58, 84], [20, 42, 64]];
      return pal[i % pal.length];
    });

    return {
      duration: 5.0,
      seek(t) {
        const a = (t / 5.0) * Math.PI * 2;
        const pts = seeds.map((s) => ({
          x: s.bx + Math.cos(a * s.dir + s.ph) * s.rx,
          y: s.by + Math.sin(a + s.ph) * s.ry
        }));

        const d = img.data;
        for (let y = 0; y < fh; y++) {
          for (let x = 0; x < fw; x++) {
            let d1 = 1e9, d2 = 1e9, best = 0;
            for (let i = 0; i < N; i++) {
              const dx = x - pts[i].x, dy = y - pts[i].y;
              const dd = dx * dx + dy * dy;
              if (dd < d1) { d2 = d1; d1 = dd; best = i; }
              else if (dd < d2) { d2 = dd; }
            }
            const edge = Math.sqrt(d2) - Math.sqrt(d1);
            const idx = (y * fw + x) * 4;
            const c = baseColors[best];
            if (edge < 1.15) {
              const k = clamp(1 - edge / 1.15, 0, 1);
              d[idx] = Math.round(c[0] + k * 70);
              d[idx + 1] = Math.round(c[1] + k * 180);
              d[idx + 2] = Math.round(c[2] + k * 210);
            } else {
              const shade = clamp(1 - Math.sqrt(d1) / (Math.min(fw, fh) * 0.28), 0.55, 1.15);
              d[idx] = Math.round(c[0] * shade);
              d[idx + 1] = Math.round(c[1] * shade);
              d[idx + 2] = Math.round(c[2] * shade);
            }
            d[idx + 3] = 255;
          }
        }
        og.putImageData(img, 0, 0);
        g.imageSmoothingEnabled = true;
        g.drawImage(off, 0, 0, w, h);

        // Crisp seed dots
        g.fillStyle = "#7DD3FC";
        for (const p of pts) {
          g.beginPath();
          g.arc(p.x * (w / fw), p.y * (h / fh), 4, 0, Math.PI * 2);
          g.fill();
        }
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", seeds: N };
      }
    };
  }
});
