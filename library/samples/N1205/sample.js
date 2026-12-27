AVSLook.sample("N1205", {
  duration: 5.0,
  create(ctx) {
    const { root, w, h, params } = ctx;
    const cv = AVSLook.el(root, { width: "100%", height: "100%", display: "block" }, "", "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");
    return {
      seek(t) {
        // Constant 60x continuous time-lapse from 06:00 -> 20:00 (14 hours in 5.0s, zero hard cuts!)
        const u = AVSLook.clamp(t / 5.0, 0, 1);
        const horizon = h * 0.64;
        const sc = Math.min(w, h) * 0.0015;

        // Sky shifts smoothly: dawn -> midday blue -> amber dusk -> indigo night
        const topCol = u < 0.5 ? "#1d4ed8" : "#0f172a";
        const botCol = u < 0.25 ? "#fb923c" : (u < 0.7 ? "#7dd3fc" : (u < 0.88 ? "#f97316" : "#1e1b4b"));
        const sky = g.createLinearGradient(0, 0, 0, horizon);
        sky.addColorStop(0, topCol); sky.addColorStop(1, botCol);
        g.fillStyle = sky; g.fillRect(0, 0, w, horizon);

        // Sun arcing smoothly across sky
        const sunAng = Math.PI * (1 - u);
        const sx = w * 0.5 + Math.cos(sunAng) * w * 0.42;
        const sy = horizon - Math.sin(sunAng) * h * 0.48;
        g.fillStyle = "#fef08a";
        g.beginPath(); g.arc(sx, sy, 26 * sc, 0, Math.PI * 2); g.fill();

        // Fast streaking clouds (constant 60x horizontal drift)
        g.fillStyle = "rgba(255,255,255,0.22)";
        for (let i = 0; i < 6; i++) {
          const cx = ((i * 230 + t * 180) % (w + 260)) - 130;
          g.fillRect(cx, h * (0.14 + (i % 3) * 0.1), 150 * sc, 16 * sc);
        }

        // Plaza ground & rotating obelisk shadow!
        g.fillStyle = u > 0.82 ? "#0f172a" : "#334155";
        g.fillRect(0, horizon, w, h - horizon);
        const ox = w * 0.5, oy = horizon + 45 * sc;
        const shLen = AVSLook.lerp(-220, 220, u) * sc;
        g.fillStyle = "rgba(0,0,0,0.42)";
        g.beginPath();
        g.moveTo(ox - 16 * sc, oy); g.lineTo(ox + 16 * sc, oy);
        g.lineTo(ox + shLen + 8 * sc, oy + 78 * sc); g.lineTo(ox + shLen - 8 * sc, oy + 78 * sc);
        g.closePath(); g.fill();
        // Obelisk monument
        g.fillStyle = "#cbd5e1";
        g.beginPath();
        g.moveTo(ox - 16 * sc, oy); g.lineTo(ox - 9 * sc, oy - 145 * sc);
        g.lineTo(ox, oy - 168 * sc); g.lineTo(ox + 9 * sc, oy - 145 * sc); g.lineTo(ox + 16 * sc, oy);
        g.closePath(); g.fill();

        // Digital clock HUD showing rapid 60x elapsed time
        const totalMins = Math.floor(360 + u * 840);
        const hh = String(Math.floor(totalMins / 60)).padStart(2, "0");
        const mm = String(totalMins % 60).padStart(2, "0");
        g.fillStyle = "rgba(15,23,42,0.84)"; g.fillRect(20, 20, 224, 40);
        g.fillStyle = "#facc15"; g.font = "bold 16px monospace";
        g.fillText("60x TIMELAPSE  " + hh + ":" + mm, 32, 46);
      }
    };
  }
});
