AVSLook.sample("N925", {
  duration: 4.5,
  create(ctx) {
    const { root, w, h, params } = ctx;
    const cv = AVSLook.el(root, { width: "100%", height: "100%", display: "block" }, "", "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");

    function draw(focalMm) {
      // Pure optical zoom: uniform scaling around center (24mm -> 120mm => 1x -> 5x), ZERO parallax!
      const zoom = focalMm / 24;
      g.save();
      g.fillStyle = "#0f172a";
      g.fillRect(0, 0, w, h);

      // Apply uniform optical magnification around optical center
      g.translate(w * 0.5, h * 0.5);
      g.scale(zoom, zoom);
      g.translate(-w * 0.5, -h * 0.5);

      const cx = w * 0.5, cy = h * 0.5;
      const sc = Math.min(w, h) * 0.0014;

      // Sky & twilight garden
      const sky = g.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#102038");
      sky.addColorStop(0.55, "#26466d");
      sky.addColorStop(0.551, "#122230");
      sky.addColorStop(1, "#0b141e");
      g.fillStyle = sky;
      g.fillRect(0, 0, w, h);

      // Distant hills
      g.fillStyle = "#1b334d";
      g.beginPath();
      g.moveTo(0, cy + 40 * sc);
      g.quadraticCurveTo(w * 0.25, cy - 80 * sc, w * 0.5, cy + 10 * sc);
      g.quadraticCurveTo(w * 0.75, cy - 95 * sc, w, cy + 35 * sc);
      g.lineTo(w, h); g.lineTo(0, h); g.closePath();
      g.fill();

      // Center Pavilion & Lantern (target subject at optical center)
      g.fillStyle = "#2b1d24";
      g.fillRect(cx - 46 * sc, cy - 22 * sc, 92 * sc, 64 * sc);
      // Curved pagoda roof
      g.fillStyle = "#7f1d1d";
      g.beginPath();
      g.moveTo(cx - 72 * sc, cy - 20 * sc);
      g.quadraticCurveTo(cx, cy - 42 * sc, cx + 72 * sc, cy - 20 * sc);
      g.lineTo(cx + 46 * sc, cy - 46 * sc);
      g.lineTo(cx, cy - 66 * sc);
      g.lineTo(cx - 46 * sc, cy - 46 * sc);
      g.closePath();
      g.fill();
      // Glowing red lantern right in center
      const lg = g.createRadialGradient(cx, cy + 2 * sc, 2, cx, cy + 2 * sc, 36 * sc);
      lg.addColorStop(0, "rgba(254,215,170,0.95)");
      lg.addColorStop(0.4, "rgba(239,68,68,0.6)");
      lg.addColorStop(1, "rgba(239,68,68,0)");
      g.fillStyle = lg;
      g.beginPath(); g.arc(cx, cy + 2 * sc, 36 * sc, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#ef4444";
      g.beginPath(); g.ellipse(cx, cy + 2 * sc, 9 * sc, 13 * sc, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#fef08a";
      g.fillRect(cx - 5 * sc, cy - 11 * sc, 10 * sc, 3 * sc);
      g.fillRect(cx - 5 * sc, cy + 13 * sc, 10 * sc, 3 * sc);

      // Pond & reflection
      g.fillStyle = "rgba(56,189,248,0.12)";
      g.fillRect(0, cy + 42 * sc, w, h - cy);
      g.fillStyle = "rgba(239,68,68,0.28)";
      g.fillRect(cx - 10 * sc, cy + 48 * sc, 20 * sc, 55 * sc);

      // Foreground pillars & stone rail (scale IDENTICALLY with pavilion -> proves zero parallax!)
      g.fillStyle = "#0f172a";
      g.fillRect(cx - 260 * sc, 0, 34 * sc, h);
      g.fillRect(cx + 226 * sc, 0, 34 * sc, h);
      g.fillStyle = "#1e293b";
      g.fillRect(0, cy + 145 * sc, w, 18 * sc);
      g.restore();

      // HUD overlay (unscaled)
      const m = Math.min(w, h) * 0.05;
      // Top-left focal badge
      g.fillStyle = "rgba(15,23,42,0.82)";
      g.fillRect(m, m, 182, 54);
      g.strokeStyle = "rgba(148,163,184,0.35)";
      g.strokeRect(m, m, 182, 54);
      g.fillStyle = "#38bdf8";
      g.font = "bold 16px monospace";
      g.fillText(Math.round(focalMm) + "mm  (" + zoom.toFixed(2) + "x)", m + 12, m + 25);
      g.fillStyle = "#94a3b8";
      g.font = "11px monospace";
      g.fillText("ZERO PARALLAX ZOOM", m + 12, m + 43);

      // Bottom-right FOV narrowing diagram
      const rw = 148, rh = 96;
      const rx = w - m - rw, ry = h - m - rh;
      g.fillStyle = "rgba(15,23,42,0.82)";
      g.fillRect(rx, ry, rw, rh);
      g.strokeStyle = "rgba(148,163,184,0.35)";
      g.strokeRect(rx, ry, rw, rh);
      const camX = rx + rw * 0.5, camY = ry + rh - 18;
      const halfAngle = Math.atan(Math.tan(0.62) / zoom);
      g.fillStyle = "rgba(56,189,248,0.25)";
      g.beginPath();
      g.moveTo(camX, camY);
      g.arc(camX, camY, 64, -Math.PI / 2 - halfAngle, -Math.PI / 2 + halfAngle);
      g.closePath();
      g.fill();
      g.strokeStyle = "#38bdf8";
      g.stroke();
      g.fillStyle = "#f59e0b";
      g.beginPath(); g.arc(camX, camY, 4.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#e2e8f0";
      g.font = "11px monospace";
      g.fillText("FOV " + (halfAngle * 2 * 180 / Math.PI).toFixed(0) + "°", rx + 10, ry + 18);
    }

    return {
      seek(t) {
        const spd = (params && params.speed) || 1.0;
        const ts = Math.min(4.5, t * spd);
        const k = AVSLook.seg(ts, 0.7, 3.5, AVSLook.ease.io);
        // Exponential focal curve for perceptually linear zoom speed
        const focal = 24 * Math.pow(5, k);
        draw(focal);
      }
    };
  }
});
