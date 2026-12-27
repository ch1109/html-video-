AVSLook.sample("N1202", {
  duration: 5.0,
  create(ctx) {
    const { root, w, h, params } = ctx;
    const cv = AVSLook.el(root, { width: "100%", height: "100%", display: "block" }, "", "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");

    // Smooth speed profile v(t): 4.0x (0..1.4) -> smooth ramp down -> 0.2x (1.8..3.2) -> smooth ramp up -> 4.0x (3.6..5.0)
    function speedAt(tt) {
      const down = AVSLook.seg(tt, 1.2, 1.8, AVSLook.ease.io);
      const up = AVSLook.seg(tt, 3.2, 3.8, AVSLook.ease.io);
      return 4.0 - 3.8 * down + 3.8 * up;
    }
    // Pre-integrate normalized arc progress deterministically (zero jump!)
    const N = 250;
    const cum = [0];
    for (let i = 1; i <= N; i++) {
      const tt = ((i - 0.5) / N) * 5.0;
      cum.push(cum[i - 1] + speedAt(tt) * (5.0 / N));
    }
    const totalInt = cum[N];
    function progressAt(tt) {
      const f = AVSLook.clamp(tt / 5.0, 0, 1) * N;
      const i0 = Math.min(N - 1, Math.floor(f));
      return AVSLook.lerp(cum[i0], cum[i0 + 1], f - i0) / totalInt;
    }

    return {
      seek(t) {
        const sh = h * 0.76;
        const sc = Math.min(w, sh) * 0.0016;
        const p = progressAt(t);
        const spd = speedAt(t);
        const isSlow = spd < 0.8;

        g.fillStyle = "#101724"; g.fillRect(0, 0, w, sh);
        // Arc trajectory guide
        g.strokeStyle = "rgba(148,163,184,0.22)"; g.lineWidth = 2;
        g.beginPath();
        for (let i = 0; i <= 60; i++) {
          const u = i / 60;
          const ax = w * (0.08 + u * 0.84);
          const ay = sh * 0.78 - Math.sin(u * Math.PI) * sh * 0.52;
          if (i === 0) g.moveTo(ax, ay); else g.lineTo(ax, ay);
        }
        g.stroke();

        // Motion trails scale with current speed!
        const bx = w * (0.08 + p * 0.84);
        const by = sh * 0.78 - Math.sin(p * Math.PI) * sh * 0.52;
        const trailCount = isSlow ? 1 : 6;
        for (let k = trailCount; k >= 1; k--) {
          const pk = Math.max(0, p - k * 0.012 * (spd / 2));
          const tx = w * (0.08 + pk * 0.84);
          const ty = sh * 0.78 - Math.sin(pk * Math.PI) * sh * 0.52;
          g.fillStyle = "rgba(56,189,248," + (0.28 - k * 0.038).toFixed(2) + ")";
          g.beginPath(); g.arc(tx, ty, 24 * sc, 0, Math.PI * 2); g.fill();
        }
        // Core leaping orb
        g.fillStyle = isSlow ? "#f59e0b" : "#38bdf8";
        g.beginPath(); g.arc(bx, by, 28 * sc, 0, Math.PI * 2); g.fill();
        if (isSlow) {
          g.strokeStyle = "rgba(251,191,36,0.55)"; g.lineWidth = 3 * sc;
          g.beginPath(); g.arc(bx, by, 44 * sc, 0, Math.PI * 2); g.stroke();
        }

        g.fillStyle = "rgba(15,23,42,0.84)"; g.fillRect(20, 18, 240, 34);
        g.fillStyle = isSlow ? "#f59e0b" : "#38bdf8"; g.font = "bold 14px monospace";
        g.fillText("SPEED: " + spd.toFixed(2) + "x" + (isSlow ? "  (SLOW FOCUS)" : "  (FAST)"), 30, 40);

        // Bottom Speed Curve Graph
        const gy = sh, gh = h - sh;
        const pad = Math.max(20, w * 0.04), tw = w - pad * 2;
        g.fillStyle = "#090d16"; g.fillRect(0, gy, w, gh);
        g.strokeStyle = "#38bdf8"; g.lineWidth = 2.5;
        g.beginPath();
        for (let i = 0; i <= 100; i++) {
          const tt = (i / 100) * 5.0;
          const gx = pad + (i / 100) * tw;
          const yv = gy + gh - 14 - (speedAt(tt) / 4.5) * (gh - 28);
          if (i === 0) g.moveTo(gx, yv); else g.lineTo(gx, yv);
        }
        g.stroke();
        const px = pad + (t / 5.0) * tw;
        g.strokeStyle = "#facc15"; g.lineWidth = 2;
        g.beginPath(); g.moveTo(px, gy + 4); g.lineTo(px, h - 4); g.stroke();
      }
    };
  }
});
