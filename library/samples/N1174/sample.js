AVSLook.sample("N1174", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, rng } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    const fpsFilm = 18;
    const totalF = 92;
    const rand = rng(933);
    const frameData = Array.from({ length: totalF }, () => ({
      dx: (rand() - 0.5) * 4.4,
      dy: (rand() - 0.5) * 4.4,
      flick: (rand() - 0.5) * 0.12,
      scratchX: rand(),
      hasScratch: rand() < 0.35
    }));

    return {
      duration: 5.0,
      seek(t) {
        const fi = Math.min(totalF - 1, Math.floor(t * fpsFilm));
        const fd = frameData[fi];
        const unit = Math.min(w, h);

        g.fillStyle = "#050505";
        g.fillRect(0, 0, w, h);

        // Rounded projector gate aperture with subtle gate weave shift
        const pad = Math.round(unit * 0.06);
        g.save();
        g.translate(fd.dx, fd.dy);
        g.beginPath();
        g.roundRect(pad, pad, w - pad * 2, h - pad * 2, 22);
        g.clip();

        // Vintage monochrome street/arch scene
        const bg = g.createLinearGradient(0, pad, 0, h - pad);
        bg.addColorStop(0, "#B8B0A0");
        bg.addColorStop(0.65, "#8E8678");
        bg.addColorStop(1, "#3E3932");
        g.fillStyle = bg;
        g.fillRect(pad, pad, w - pad * 2, h - pad * 2);

        // Classic bridge arch silhouette
        const hy = h * 0.66;
        g.fillStyle = "#26231F";
        g.fillRect(pad, hy, w - pad * 2, h - hy);
        g.fillStyle = "#9C9486";
        for (let i = 0; i < 3; i++) {
          const ax = w * (0.28 + i * 0.22);
          g.beginPath(); g.arc(ax, hy + unit * 0.14, unit * 0.09, Math.PI, 0); g.fill();
        }
        // Clock tower
        g.fillStyle = "#2F2B26";
        g.fillRect(w * 0.45, h * 0.24, w * 0.10, hy - h * 0.24);
        g.fillStyle = "#D6CFC0";
        g.beginPath(); g.arc(w * 0.50, h * 0.34, unit * 0.036, 0, Math.PI * 2); g.fill();

        // Subtle film grain & occasional vertical hair scratch
        const gr = rng(fi * 31 + 7);
        g.fillStyle = "rgba(0,0,0,0.09)";
        for (let k = 0; k < 140; k++) {
          g.fillRect(pad + gr() * (w - pad * 2), pad + gr() * (h - pad * 2), 2, 2);
        }
        if (fd.hasScratch) {
          g.strokeStyle = "rgba(255,250,240,0.22)";
          g.lineWidth = 1;
          const sx = pad + fd.scratchX * (w - pad * 2);
          g.beginPath(); g.moveTo(sx, pad); g.lineTo(sx, h - pad); g.stroke();
        }

        // Projector bulb brightness flicker
        if (fd.flick !== 0) {
          g.fillStyle = fd.flick > 0 ? `rgba(255,248,230,${fd.flick})` : `rgba(0,0,0,${-fd.flick})`;
          g.fillRect(pad, pad, w - pad * 2, h - pad * 2);
        }

        // Vignette
        const vig = g.createRadialGradient(w * 0.5, h * 0.5, unit * 0.25, w * 0.5, h * 0.5, Math.max(w, h) * 0.65);
        vig.addColorStop(0, "rgba(0,0,0,0)");
        vig.addColorStop(1, "rgba(0,0,0,0.52)");
        g.fillStyle = vig;
        g.fillRect(pad, pad, w - pad * 2, h - pad * 2);
        g.restore();

        const fs = Math.round(unit * 0.024);
        g.fillStyle = "#D6CFC0";
        g.font = `600 ${fs}px monospace`;
        g.textAlign = "left";
        g.fillText(`GATE WEAVE dx:${fd.dx.toFixed(1)}px dy:${fd.dy.toFixed(1)}px · FLICKER ${(fd.flick * 100).toFixed(1)}%`, pad + 18, pad + fs + 12);
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", fps: fpsFilm };
      }
    };
  }
});
