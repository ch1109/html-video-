AVSLook.sample("N901", {
  duration: 4.6,
  create(ctx) {
    const { root, w, h, params } = ctx;
    const cv = AVSLook.el(root, { width: "100%", height: "100%", display: "block" }, "", "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");

    function draw(k) {
      // Drone flies forward over dark mountain ridge (k=0..0.48), crests ridge, pitches down to reveal valley & coast
      const crestK = AVSLook.clamp((k - 0.32) / 0.68, 0, 1);
      const pitch = AVSLook.ease.io(crestK);
      const horizonY = AVSLook.lerp(h * 0.44, h * 0.24, pitch);

      // Golden dawn sky
      const sky = g.createLinearGradient(0, 0, 0, horizonY + 40);
      sky.addColorStop(0, "#10203a");
      sky.addColorStop(0.65, "#3b5678");
      sky.addColorStop(1, "#f59e0b");
      g.fillStyle = sky;
      g.fillRect(0, 0, w, horizonY + 40);

      // Distant sea & valley floor
      const valley = g.createLinearGradient(0, horizonY, 0, h);
      valley.addColorStop(0, "#24435c");
      valley.addColorStop(0.45, "#193647");
      valley.addColorStop(1, "#0f222e");
      g.fillStyle = valley;
      g.fillRect(0, horizonY, w, h - horizonY);

      // Winding sunlit river in the revealed valley
      g.strokeStyle = "rgba(253,224,71,0.55)";
      g.lineWidth = Math.max(3, w * 0.012);
      g.beginPath();
      const ryStart = horizonY + (h - horizonY) * 0.08;
      g.moveTo(w * 0.56, ryStart);
      g.bezierCurveTo(w * 0.34, ryStart + h * 0.16, w * 0.72, ryStart + h * 0.34, w * 0.42, h + 20);
      g.stroke();

      // Distant mountain ranges (subtle forward scale expansion)
      const farScale = 1 + k * 0.22;
      g.fillStyle = "#1c334a";
      g.beginPath();
      g.moveTo(0, horizonY + 25);
      for (let i = 0; i <= 12; i++) {
        const px = (i / 12) * w;
        const py = horizonY + 12 - Math.sin(i * 1.15) * 26 * farScale - Math.cos(i * 2.3) * 14;
        g.lineTo(px, py);
      }
      g.lineTo(w, horizonY + 80); g.lineTo(0, horizonY + 80); g.closePath();
      g.fill();

      // Town warm lights clustered along river bend
      const rand = AVSLook.rng(704);
      for (let i = 0; i < 42; i++) {
        const lx = w * (0.36 + rand() * 0.28);
        const ly = horizonY + (h - horizonY) * (0.18 + rand() * 0.42);
        g.fillStyle = i % 3 === 0 ? "rgba(254,240,138,0.85)" : "rgba(251,146,60,0.75)";
        g.beginPath(); g.arc(lx, ly, 1.8 + rand() * 1.8, 0, Math.PI * 2); g.fill();
      }

      // Foreground mountain ridge silhouette that sweeps DOWN and OUT as drone flies over crest!
      const ridgeDrop = AVSLook.lerp(h * 0.34, h * 1.18, AVSLook.ease.in(AVSLook.clamp(k * 1.12, 0, 1)));
      const ridgeSpread = 1 + k * 0.65;
      g.fillStyle = "#0b111c";
      g.beginPath();
      g.moveTo(0, h + 40);
      for (let i = 0; i <= 16; i++) {
        const u = i / 16 - 0.5;
        const sx = w * 0.5 + u * w * ridgeSpread;
        const peak = Math.cos(u * 4.2) * 52 + Math.sin(u * 9.5) * 18;
        g.lineTo(sx, ridgeDrop - peak);
      }
      g.lineTo(w + 100, h + 40);
      g.closePath();
      g.fill();

      // Subtle golden rim highlight along ridge crest
      g.strokeStyle = "rgba(251,191,36,0.45)";
      g.lineWidth = 2;
      g.beginPath();
      for (let i = 0; i <= 16; i++) {
        const u = i / 16 - 0.5;
        const sx = w * 0.5 + u * w * ridgeSpread;
        const peak = Math.cos(u * 4.2) * 52 + Math.sin(u * 9.5) * 18;
        if (i === 0) g.moveTo(sx, ridgeDrop - peak);
        else g.lineTo(sx, ridgeDrop - peak);
      }
      g.stroke();

      // Elevation Flight Profile HUD (bottom-right)
      const m = Math.min(w, h) * 0.05;
      const rw = 154, rh = 92;
      const rx = w - m - rw, ry = h - m - rh;
      g.fillStyle = "rgba(15,23,42,0.84)";
      g.fillRect(rx, ry, rw, rh);
      g.strokeStyle = "rgba(148,163,184,0.35)";
      g.strokeRect(rx, ry, rw, rh);
      // Mini mountain profile
      g.fillStyle = "#334155";
      g.beginPath();
      g.moveTo(rx + 8, ry + rh - 10);
      g.lineTo(rx + 62, ry + 42);
      g.lineTo(rx + 96, ry + rh - 14);
      g.lineTo(rx + rw - 8, ry + rh - 10);
      g.closePath();
      g.fill();
      // Drone dot flying left-to-right over crest
      const dx = AVSLook.lerp(rx + 18, rx + rw - 24, k);
      const dy = ry + 28;
      const pitchRad = AVSLook.lerp(0.08, 0.52, pitch);
      g.strokeStyle = "#38bdf8";
      g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(dx, dy); g.lineTo(dx + Math.cos(pitchRad) * 44, dy + Math.sin(pitchRad) * 44); g.stroke();
      g.fillStyle = "#f59e0b";
      g.beginPath(); g.arc(dx, dy, 4, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#e2e8f0";
      g.font = "11px monospace";
      g.fillText("ALT 120m  PITCH -" + Math.round(AVSLook.lerp(4, 28, pitch)) + "°", rx + 8, ry + 16);
    }

    return {
      seek(t) {
        const spd = (params && params.speed) || 1.0;
        const ts = Math.min(4.6, t * spd);
        const k = AVSLook.seg(ts, 0.4, 4.2, AVSLook.ease.io);
        draw(k);
      }
    };
  }
});
