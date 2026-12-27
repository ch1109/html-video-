AVSLook.sample("N900", {
  duration: 4.5,
  create(ctx) {
    const { root, w, h, params } = ctx;
    const cv = AVSLook.el(root, { width: "100%", height: "100%", display: "block" }, "", "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");

    function draw(pitchDeg) {
      // Pitch from -6 deg (base steps) to +42 deg (clock tower spire)
      const fovV = 44;
      const pxPerDeg = h / fovV;
      const yOf = (elevDeg) => h * 0.5 - (elevDeg - pitchDeg) * pxPerDeg;
      const sc = Math.min(w, h) * 0.0014;

      // Sky gradient shifting smoothly with pitch
      const sky = g.createLinearGradient(0, yOf(58), 0, yOf(-14));
      sky.addColorStop(0, "#0c1b33");
      sky.addColorStop(0.55, "#1e3a5f");
      sky.addColorStop(0.85, "#475569");
      sky.addColorStop(1, "#1e293b");
      g.fillStyle = sky;
      g.fillRect(0, 0, w, h);

      // Clouds near upper sky (+34 to +48 deg)
      g.fillStyle = "rgba(226,232,240,0.16)";
      [[0.22, 42, 95], [0.76, 38, 115], [0.35, 50, 80]].forEach(([xr, deg, rad]) => {
        const cy = yOf(deg);
        g.beginPath(); g.ellipse(w * xr, cy, rad * sc, rad * 0.34 * sc, 0, 0, Math.PI * 2); g.fill();
      });

      // Ground plaza (-14 to -2 deg)
      const gy = yOf(-2);
      g.fillStyle = "#1f2937";
      g.fillRect(0, gy, w, h - gy + 200);
      // Plaza steps
      for (let i = 0; i < 4; i++) {
        const sy = yOf(-2 - i * 1.4);
        g.fillStyle = i % 2 === 0 ? "#334155" : "#475569";
        g.fillRect(w * 0.5 - (170 + i * 24) * sc, sy, (340 + i * 48) * sc, 12 * sc);
      }

      // Tall bell tower body (-2 deg to +36 deg) with slight upward perspective taper
      const baseW = 240 * sc;
      const topW = 164 * sc;
      const yBase = yOf(-2);
      const yTop = yOf(36);
      const cx = w * 0.5;
      g.fillStyle = "#3b4252";
      g.beginPath();
      g.moveTo(cx - baseW / 2, yBase);
      g.lineTo(cx - topW / 2, yTop);
      g.lineTo(cx + topW / 2, yTop);
      g.lineTo(cx + baseW / 2, yBase);
      g.closePath();
      g.fill();

      // Lit right side face of tower
      g.fillStyle = "#4c566a";
      g.beginPath();
      g.moveTo(cx + baseW * 0.12, yBase);
      g.lineTo(cx + topW * 0.12, yTop);
      g.lineTo(cx + topW / 2, yTop);
      g.lineTo(cx + baseW / 2, yBase);
      g.closePath();
      g.fill();

      // Arched doorway at bottom (-2 to +6 deg)
      const doorTop = yOf(6);
      g.fillStyle = "#0f172a";
      g.beginPath();
      g.moveTo(cx - 38 * sc, yBase);
      g.lineTo(cx - 38 * sc, doorTop + 34 * sc);
      g.arc(cx, doorTop + 34 * sc, 38 * sc, Math.PI, 0);
      g.lineTo(cx + 38 * sc, yBase);
      g.closePath();
      g.fill();
      // Warm lantern light in doorway
      const lg = g.createRadialGradient(cx, yOf(2), 4, cx, yOf(2), 55 * sc);
      lg.addColorStop(0, "rgba(251,191,36,0.65)");
      lg.addColorStop(1, "rgba(251,191,36,0)");
      g.fillStyle = lg;
      g.fillRect(cx - 60 * sc, doorTop, 120 * sc, yBase - doorTop);

      // Mid-tower arched windows (+12, +19, +26 deg)
      [12, 19, 26].forEach((deg) => {
        const wy = yOf(deg);
        const frac = (deg + 2) / 38;
        const wSpan = AVSLook.lerp(baseW, topW, frac) * 0.22;
        [-1, 1].forEach((side) => {
          const wx = cx + side * wSpan;
          g.fillStyle = "#f59e0b";
          g.globalAlpha = 0.72;
          g.beginPath();
          g.arc(wx, wy - 14 * sc, 14 * sc, Math.PI, 0);
          g.lineTo(wx + 14 * sc, wy + 18 * sc);
          g.lineTo(wx - 14 * sc, wy + 18 * sc);
          g.closePath();
          g.fill();
          g.globalAlpha = 1;
        });
        // Cornice band
        const bw = AVSLook.lerp(baseW, topW, frac) * 1.06;
        g.fillStyle = "#64748b";
        g.fillRect(cx - bw / 2, wy + 26 * sc, bw, 7 * sc);
      });

      // Illuminated Clock Face at +32 deg
      const cly = yOf(32);
      g.fillStyle = "#fef3c7";
      g.beginPath(); g.arc(cx, cly, 34 * sc, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "#f59e0b";
      g.lineWidth = 4 * sc;
      g.stroke();
      g.strokeStyle = "#1e293b";
      g.lineWidth = 3 * sc;
      g.beginPath();
      g.moveTo(cx, cly); g.lineTo(cx, cly - 22 * sc);
      g.moveTo(cx, cly); g.lineTo(cx + 16 * sc, cly + 8 * sc);
      g.stroke();

      // Spire (+36 to +47 deg)
      const ySpire = yOf(47);
      g.fillStyle = "#1e293b";
      g.beginPath();
      g.moveTo(cx - topW * 0.56, yTop);
      g.lineTo(cx, ySpire);
      g.lineTo(cx + topW * 0.56, yTop);
      g.closePath();
      g.fill();
      g.strokeStyle = "#fbbf24";
      g.lineWidth = 3 * sc;
      g.beginPath(); g.moveTo(cx, ySpire); g.lineTo(cx, yOf(50)); g.stroke();

      // Side-view Tilt HUD (bottom-right)
      const m = Math.min(w, h) * 0.05;
      const rw = 148, rh = 96;
      const rx = w - m - rw, ry = h - m - rh;
      g.fillStyle = "rgba(15,23,42,0.82)";
      g.fillRect(rx, ry, rw, rh);
      g.strokeStyle = "rgba(148,163,184,0.35)";
      g.strokeRect(rx, ry, rw, rh);
      const camX = rx + 26, camY = ry + rh - 22;
      const rad = -pitchDeg * Math.PI / 180;
      g.fillStyle = "rgba(251,191,36,0.22)";
      g.beginPath();
      g.moveTo(camX, camY);
      g.arc(camX, camY, 72, rad - 0.22, rad + 0.22);
      g.closePath();
      g.fill();
      g.strokeStyle = "#fbbf24";
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(camX, camY);
      g.lineTo(camX + Math.cos(rad) * 70, camY + Math.sin(rad) * 70);
      g.stroke();
      // Mini tower silhouette on right of HUD
      g.fillStyle = "#64748b";
      g.fillRect(rx + rw - 24, ry + 14, 10, rh - 34);
      // Fixed tripod
      g.fillStyle = "#38bdf8";
      g.beginPath(); g.arc(camX, camY, 4.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#e2e8f0";
      g.font = "11px monospace";
      g.fillText("TILT " + (pitchDeg >= 0 ? "+" : "") + pitchDeg.toFixed(1) + "°", rx + 10, ry + 18);
      g.fillStyle = "#94a3b8";
      g.fillText("H FIXED (1.5m)", rx + 10, ry + rh - 6);
    }

    return {
      seek(t) {
        const spd = (params && params.speed) || 1.0;
        const ts = Math.min(4.5, t * spd);
        const k = AVSLook.seg(ts, 0.7, 3.6, AVSLook.ease.io);
        draw(AVSLook.lerp(-6, 42, k));
      }
    };
  }
});
