AVSLook.sample("N1180", {
  duration: 4.5,
  create(ctx) {
    const { root, w, h, params } = ctx;
    const cv = AVSLook.el(root, { width: "100%", height: "100%", display: "block" }, "", "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");

    function draw(t) {
      const spd = (params && params.speed) || 1.0;
      const dist = t * spd * 240; // world distance moved right
      const sc = Math.min(w, h) * 0.0014;
      const horizon = h * 0.56;

      // Dusk sky
      const sky = g.createLinearGradient(0, 0, 0, horizon);
      sky.addColorStop(0, "#0f1e36");
      sky.addColorStop(1, "#335375");
      g.fillStyle = sky;
      g.fillRect(0, 0, w, horizon);

      // Far skyline (slow parallax 0.15x)
      g.fillStyle = "#192a42";
      const farSpan = 160 * sc;
      const farOff = -((dist * 0.15) % farSpan);
      for (let x = farOff - farSpan; x < w + farSpan; x += farSpan) {
        g.fillRect(x, horizon - 90 * sc, 54 * sc, 90 * sc);
        g.fillRect(x + 62 * sc, horizon - 135 * sc, 42 * sc, 135 * sc);
        g.fillRect(x + 112 * sc, horizon - 70 * sc, 38 * sc, 70 * sc);
      }

      // Midground trees & lamps (medium parallax 0.65x)
      const midSpan = 220 * sc;
      const midOff = -((dist * 0.65) % midSpan);
      for (let x = midOff - midSpan; x < w + midSpan; x += midSpan) {
        // Lamp post
        g.fillStyle = "#475569";
        g.fillRect(x, horizon - 170 * sc, 6 * sc, 175 * sc);
        g.fillStyle = "#fde68a";
        g.beginPath(); g.arc(x + 12 * sc, horizon - 168 * sc, 7 * sc, 0, Math.PI * 2); g.fill();
        // Tree canopy
        g.fillStyle = "#1e3a3a";
        g.beginPath(); g.arc(x + 110 * sc, horizon - 72 * sc, 46 * sc, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#334155";
        g.fillRect(x + 106 * sc, horizon - 40 * sc, 8 * sc, 45 * sc);
      }

      // Road surface
      g.fillStyle = "#111827";
      g.fillRect(0, horizon, w, h - horizon);
      // Dashed road center markings (1.0x speed matching cyclist)
      const dashSpan = 110 * sc;
      const dashOff = -((dist * 1.15) % dashSpan);
      g.fillStyle = "rgba(251,191,36,0.55)";
      for (let x = dashOff - dashSpan; x < w + dashSpan; x += dashSpan) {
        g.fillRect(x, horizon + 85 * sc, 52 * sc, 6 * sc);
      }

      // Cyclist locked firmly at left-center (constant screen size & position!)
      const bx = w * 0.42;
      const by = horizon + 65 * sc;
      const wheelR = 32 * sc;
      const rot = (dist * 0.045);
      // Shadow
      g.fillStyle = "rgba(0,0,0,0.45)";
      g.beginPath(); g.ellipse(bx, by + wheelR + 4 * sc, 68 * sc, 9 * sc, 0, 0, Math.PI * 2); g.fill();
      // Two spinning wheels
      [-46 * sc, 46 * sc].forEach((dx) => {
        const wx = bx + dx;
        g.strokeStyle = "#cbd5e1";
        g.lineWidth = 4 * sc;
        g.beginPath(); g.arc(wx, by, wheelR, 0, Math.PI * 2); g.stroke();
        g.strokeStyle = "rgba(203,213,225,0.45)";
        g.lineWidth = 1.5 * sc;
        for (let s = 0; s < 4; s++) {
          const a = rot + s * Math.PI / 4;
          g.beginPath();
          g.moveTo(wx - Math.cos(a) * wheelR, by - Math.sin(a) * wheelR);
          g.lineTo(wx + Math.cos(a) * wheelR, by + Math.sin(a) * wheelR);
          g.stroke();
        }
      });
      // Frame
      g.strokeStyle = "#38bdf8";
      g.lineWidth = 5 * sc;
      g.beginPath();
      g.moveTo(bx - 46 * sc, by);
      g.lineTo(bx - 4 * sc, by - 42 * sc);
      g.lineTo(bx + 36 * sc, by - 44 * sc);
      g.lineTo(bx + 46 * sc, by);
      g.moveTo(bx - 4 * sc, by - 42 * sc);
      g.lineTo(bx + 2 * sc, by);
      g.lineTo(bx + 36 * sc, by - 44 * sc);
      g.stroke();
      // Rider silhouette with pedaling leg bob
      const pedal = Math.sin(rot * 1.2) * 8 * sc;
      g.fillStyle = "#f97316";
      g.beginPath();
      g.moveTo(bx - 16 * sc, by - 52 * sc);
      g.lineTo(bx + 18 * sc, by - 88 * sc);
      g.lineTo(bx + 34 * sc, by - 72 * sc);
      g.lineTo(bx + 4 * sc, by - 42 * sc);
      g.closePath();
      g.fill();
      g.fillStyle = "#f8fafc";
      g.beginPath(); g.arc(bx + 28 * sc, by - 102 * sc, 13 * sc, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "#e2e8f0";
      g.lineWidth = 6 * sc;
      g.beginPath();
      g.moveTo(bx - 6 * sc, by - 46 * sc);
      g.lineTo(bx + 6 * sc, by - 18 * sc + pedal);
      g.lineTo(bx + 2 * sc, by + pedal * 0.6);
      g.stroke();

      // Foreground fast-blurring bollards (1.9x speed)
      const fgSpan = 340 * sc;
      const fgOff = -((dist * 1.9) % fgSpan);
      g.fillStyle = "rgba(15,23,42,0.72)";
      for (let x = fgOff - fgSpan; x < w + fgSpan; x += fgSpan) {
        g.fillRect(x, h - 115 * sc, 18 * sc, 125 * sc);
      }

      // Top-down parallel tracking HUD
      const m = Math.min(w, h) * 0.05;
      const rw = 160, rh = 78;
      const rx = w - m - rw, ry = h - m - rh;
      g.fillStyle = "rgba(15,23,42,0.84)";
      g.fillRect(rx, ry, rw, rh);
      g.strokeStyle = "rgba(148,163,184,0.35)";
      g.strokeRect(rx, ry, rw, rh);
      const prog = (t % 4.5) / 4.5;
      const px = AVSLook.lerp(rx + 20, rx + rw - 20, prog);
      // Subject path & camera parallel rail
      g.strokeStyle = "rgba(249,115,22,0.45)";
      g.beginPath(); g.moveTo(rx + 16, ry + 32); g.lineTo(rx + rw - 16, ry + 32); g.stroke();
      g.strokeStyle = "rgba(56,189,248,0.45)";
      g.beginPath(); g.moveTo(rx + 16, ry + 58); g.lineTo(rx + rw - 16, ry + 58); g.stroke();
      // Sightline connecting camera to subject
      g.strokeStyle = "#38bdf8";
      g.setLineDash([3, 3]);
      g.beginPath(); g.moveTo(px, ry + 58); g.lineTo(px, ry + 32); g.stroke();
      g.setLineDash([]);
      g.fillStyle = "#f97316";
      g.beginPath(); g.arc(px, ry + 32, 4.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#38bdf8";
      g.beginPath(); g.arc(px, ry + 58, 4.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#e2e8f0";
      g.font = "11px monospace";
      g.fillText("TRACKING SYNC 1:1", rx + 10, ry + 16);
    }

    return { seek(t) { draw(t); } };
  }
});
