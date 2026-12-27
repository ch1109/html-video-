AVSLook.sample("N907", {
  duration: 4.6,
  create(ctx) {
    const { root, w, h, params } = ctx;
    const cv = AVSLook.el(root, { width: "100%", height: "100%", display: "block" }, "", "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");

    function draw(k) {
      // Locked-off STATIC camera (0 movement). Actor B walks from deep background right to foreground right!
      const sc = Math.min(w, h) * 0.0014;
      const horizon = h * 0.48;

      // Static room architecture (never moves a single pixel!)
      g.fillStyle = "#141a24";
      g.fillRect(0, 0, w, horizon);
      g.fillStyle = "#1c2432";
      g.fillRect(0, horizon, w, h - horizon);
      // Perspective room walls
      g.strokeStyle = "rgba(148,163,184,0.18)";
      g.lineWidth = 2;
      g.strokeRect(w * 0.22, h * 0.14, w * 0.56, horizon - h * 0.14);
      g.beginPath();
      g.moveTo(0, 0); g.lineTo(w * 0.22, h * 0.14);
      g.moveTo(w, 0); g.lineTo(w * 0.78, h * 0.14);
      g.moveTo(0, h); g.lineTo(w * 0.22, horizon);
      g.moveTo(w, h); g.lineTo(w * 0.78, horizon);
      g.stroke();

      // Back window
      g.fillStyle = "#2b4560";
      g.fillRect(w * 0.42, h * 0.2, w * 0.16, h * 0.18);

      // Actor A (cool blue) starts dominant at midground-left, steps slightly back-left as B advances
      const aScale = AVSLook.lerp(1.05, 0.86, k);
      const ax = w * AVSLook.lerp(0.32, 0.28, k);
      const ay = horizon + 120 * sc * aScale;
      g.fillStyle = "#3b82f6";
      g.beginPath();
      g.moveTo(ax - 54 * sc * aScale, ay + 120 * sc * aScale);
      g.lineTo(ax - 44 * sc * aScale, ay - 35 * sc * aScale);
      g.lineTo(ax + 44 * sc * aScale, ay - 35 * sc * aScale);
      g.lineTo(ax + 54 * sc * aScale, ay + 120 * sc * aScale);
      g.closePath();
      g.fill();
      g.fillStyle = "#cbd5e1";
      g.beginPath(); g.arc(ax, ay - 68 * sc * aScale, 28 * sc * aScale, 0, Math.PI * 2); g.fill();

      // Actor B (warm crimson) walks from deep background right (scale 0.45) to foreground close-up (scale 1.65)!
      const bScale = AVSLook.lerp(0.45, 1.65, k);
      const bx = w * AVSLook.lerp(0.58, 0.68, k);
      const by = AVSLook.lerp(horizon + 24 * sc, h * 0.72, k);
      const walkBob = Math.sin(k * Math.PI * 7) * 6 * sc * (k > 0.02 && k < 0.98 ? 1 : 0);
      g.fillStyle = "#ef4444";
      g.beginPath();
      g.moveTo(bx - 58 * sc * bScale, by + 150 * sc * bScale + walkBob);
      g.lineTo(bx - 48 * sc * bScale, by - 36 * sc * bScale + walkBob);
      g.lineTo(bx + 48 * sc * bScale, by - 36 * sc * bScale + walkBob);
      g.lineTo(bx + 58 * sc * bScale, by + 150 * sc * bScale + walkBob);
      g.closePath();
      g.fill();
      g.fillStyle = "#fde68a";
      g.beginPath(); g.arc(bx, by - 70 * sc * bScale + walkBob, 28 * sc * bScale, 0, Math.PI * 2); g.fill();

      // Role dominance badge (top-left)
      const m = Math.min(w, h) * 0.05;
      g.fillStyle = "rgba(15,23,42,0.84)";
      g.fillRect(m, m, 206, 52);
      g.strokeStyle = "rgba(148,163,184,0.35)";
      g.strokeRect(m, m, 206, 52);
      g.fillStyle = k < 0.5 ? "#38bdf8" : "#f87171";
      g.font = "bold 13px monospace";
      g.fillText(k < 0.5 ? "DOMINANT: A (LEFT)" : "DOMINANT: B (FG RIGHT)", m + 12, m + 23);
      g.fillStyle = "#94a3b8";
      g.font = "11px monospace";
      g.fillText("CAMERA LOCKED STATIC", m + 12, m + 42);

      // Top-down blocking HUD (bottom-right)
      const rw = 148, rh = 96;
      const rx = w - m - rw, ry = h - m - rh;
      g.fillStyle = "rgba(15,23,42,0.84)";
      g.fillRect(rx, ry, rw, rh);
      g.strokeStyle = "rgba(148,163,184,0.35)";
      g.strokeRect(rx, ry, rw, rh);
      // Fixed camera at bottom center
      const camX = rx + rw * 0.5, camY = ry + rh - 14;
      g.fillStyle = "rgba(148,163,184,0.16)";
      g.beginPath();
      g.moveTo(camX, camY);
      g.lineTo(rx + 18, ry + 18);
      g.lineTo(rx + rw - 18, ry + 18);
      g.closePath();
      g.fill();
      g.fillStyle = "#f59e0b";
      g.fillRect(camX - 5, camY - 4, 10, 8);
      // Actor A dot
      g.fillStyle = "#3b82f6";
      g.beginPath(); g.arc(rx + 46, AVSLook.lerp(ry + 52, ry + 42, k), 5, 0, Math.PI * 2); g.fill();
      // Actor B path + dot moving toward camera
      g.strokeStyle = "rgba(239,68,68,0.5)";
      g.beginPath(); g.moveTo(rx + 88, ry + 26); g.lineTo(rx + 96, ry + 68); g.stroke();
      g.fillStyle = "#ef4444";
      g.beginPath(); g.arc(AVSLook.lerp(rx + 88, rx + 96, k), AVSLook.lerp(ry + 26, ry + 68, k), 5.5, 0, Math.PI * 2); g.fill();
    }

    return {
      seek(t) {
        const spd = (params && params.speed) || 1.0;
        const ts = Math.min(4.6, t * spd);
        const k = AVSLook.seg(ts, 0.9, 3.6, AVSLook.ease.io);
        draw(k);
      }
    };
  }
});
