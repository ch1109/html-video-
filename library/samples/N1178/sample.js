AVSLook.sample("N1178", {
  duration: 4.5,
  create(ctx) {
    const { root, w, h, params } = ctx;
    const cv = AVSLook.el(root, { width: "100%", height: "100%", display: "block" }, "", "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");

    function drawScene(panDeg) {
      // Pure cylindrical/planar yaw pan: zero parallax between elements!
      const fov = 56;
      const pxPerDeg = w / fov;
      const centerDeg = panDeg; // -34 to +34
      const xOf = (worldDeg) => w * 0.5 + (worldDeg - centerDeg) * pxPerDeg;
      const horizon = h * 0.56;

      // Gallery background gradient
      const bg = g.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#121722");
      bg.addColorStop(0.56, "#1b2434");
      bg.addColorStop(0.561, "#13171f");
      bg.addColorStop(1, "#0b0e14");
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);

      // Subtle wall paneling verticals (strictly rigid angular positions -> zero parallax)
      g.strokeStyle = "rgba(148,163,184,0.12)";
      g.lineWidth = 1;
      for (let d = -80; d <= 80; d += 10) {
        const x = xOf(d);
        g.beginPath(); g.moveTo(x, h * 0.12); g.lineTo(x, horizon); g.stroke();
      }
      // Floor reflection line
      g.strokeStyle = "rgba(226,232,240,0.16)";
      g.beginPath(); g.moveTo(0, horizon); g.lineTo(w, horizon); g.stroke();

      // Left Anchor (-34 deg): Bronze sculpture on plinth
      const sx = xOf(-34);
      const sc = Math.min(w, h) * 0.0014;
      // Spotlight cone
      const sp1 = g.createRadialGradient(sx, horizon - 120 * sc, 10, sx, horizon - 80 * sc, 210 * sc);
      sp1.addColorStop(0, "rgba(251,191,36,0.22)");
      sp1.addColorStop(1, "rgba(251,191,36,0)");
      g.fillStyle = sp1;
      g.fillRect(sx - 220 * sc, h * 0.08, 440 * sc, horizon - h * 0.08 + 80 * sc);
      // Plinth
      g.fillStyle = "#263042";
      g.fillRect(sx - 44 * sc, horizon - 75 * sc, 88 * sc, 130 * sc);
      g.fillStyle = "#334155";
      g.fillRect(sx - 48 * sc, horizon - 82 * sc, 96 * sc, 12 * sc);
      // Abstract bronze torus/form
      g.strokeStyle = "#f59e0b";
      g.lineWidth = 14 * sc;
      g.beginPath(); g.arc(sx, horizon - 140 * sc, 42 * sc, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = "#fde68a";
      g.lineWidth = 4 * sc;
      g.beginPath(); g.arc(sx - 6 * sc, horizon - 146 * sc, 36 * sc, -2.4, -0.5); g.stroke();

      // Middle paintings (-12, 0, +12 deg)
      [-12, 0, 12].forEach((deg, idx) => {
        const fx = xOf(deg);
        const fw = 92 * sc, fh = 116 * sc;
        g.fillStyle = "#0f172a";
        g.fillRect(fx - fw / 2, horizon - 195 * sc, fw, fh);
        g.strokeStyle = "#64748b";
        g.lineWidth = 3 * sc;
        g.strokeRect(fx - fw / 2, horizon - 195 * sc, fw, fh);
        g.fillStyle = idx === 1 ? "#38bdf8" : (idx === 0 ? "#fb7185" : "#34d399");
        g.globalAlpha = 0.72;
        g.beginPath();
        g.arc(fx, horizon - 137 * sc, 24 * sc, 0, Math.PI * 2);
        g.fill();
        g.globalAlpha = 1;
      });

      // Foreground stanchion at -20 deg & +18 deg — moves with EXACT same angular speed (no parallax!)
      [-20, 18].forEach((deg) => {
        const px = xOf(deg);
        g.fillStyle = "#475569";
        g.fillRect(px - 4 * sc, horizon - 50 * sc, 8 * sc, 155 * sc);
        g.fillStyle = "#94a3b8";
        g.beginPath(); g.arc(px, horizon - 50 * sc, 7 * sc, 0, Math.PI * 2); g.fill();
      });

      // Right Anchor (+34 deg): Tall arched window + visitor silhouette
      const wx = xOf(34);
      const ww = 160 * sc, wh = 250 * sc;
      const winGrad = g.createLinearGradient(wx, horizon - wh, wx, horizon);
      winGrad.addColorStop(0, "#38bdf8");
      winGrad.addColorStop(0.65, "#bae6fd");
      winGrad.addColorStop(1, "#fde68a");
      g.fillStyle = winGrad;
      g.beginPath();
      g.moveTo(wx - ww / 2, horizon);
      g.lineTo(wx - ww / 2, horizon - wh + ww / 2);
      g.arc(wx, horizon - wh + ww / 2, ww / 2, Math.PI, 0);
      g.lineTo(wx + ww / 2, horizon);
      g.closePath();
      g.fill();
      // Window mullions
      g.strokeStyle = "#1e293b";
      g.lineWidth = 4 * sc;
      g.beginPath();
      g.moveTo(wx, horizon - wh); g.lineTo(wx, horizon);
      g.moveTo(wx - ww / 2, horizon - wh * 0.45); g.lineTo(wx + ww / 2, horizon - wh * 0.45);
      g.stroke();
      // Visitor silhouette standing by window
      g.fillStyle = "#0f172a";
      g.beginPath(); g.arc(wx - 22 * sc, horizon - 115 * sc, 16 * sc, 0, Math.PI * 2); g.fill();
      g.beginPath();
      g.moveTo(wx - 44 * sc, horizon + 45 * sc);
      g.lineTo(wx - 38 * sc, horizon - 94 * sc);
      g.lineTo(wx - 6 * sc, horizon - 94 * sc);
      g.lineTo(wx + 2 * sc, horizon + 45 * sc);
      g.closePath();
      g.fill();

      // Viewfinder frame + center reticle
      const m = Math.min(w, h) * 0.05;
      g.strokeStyle = "rgba(248,250,252,0.4)";
      g.lineWidth = 1.5;
      const cLen = 18;
      [[m, m, 1, 1], [w - m, m, -1, 1], [m, h - m, 1, -1], [w - m, h - m, -1, -1]].forEach(([cx, cy, dx, dy]) => {
        g.beginPath(); g.moveTo(cx + dx * cLen, cy); g.lineTo(cx, cy); g.lineTo(cx, cy + dy * cLen); g.stroke();
      });
      g.beginPath();
      g.moveTo(w / 2 - 10, h / 2); g.lineTo(w / 2 + 10, h / 2);
      g.moveTo(w / 2, h / 2 - 10); g.lineTo(w / 2, h / 2 + 10);
      g.stroke();

      // Top-down tripod radar HUD (bottom-right)
      const rw = 148, rh = 96;
      const rx = w - m - rw, ry = h - m - rh;
      g.fillStyle = "rgba(15,23,42,0.82)";
      g.fillRect(rx, ry, rw, rh);
      g.strokeStyle = "rgba(148,163,184,0.35)";
      g.strokeRect(rx, ry, rw, rh);
      const camX = rx + rw * 0.5, camY = ry + rh * 0.78;
      const rad = (panDeg - 90) * Math.PI / 180;
      const halfFov = 22 * Math.PI / 180;
      g.fillStyle = "rgba(56,189,248,0.22)";
      g.beginPath();
      g.moveTo(camX, camY);
      g.arc(camX, camY, 54, rad - halfFov, rad + halfFov);
      g.closePath();
      g.fill();
      g.strokeStyle = "#38bdf8";
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(camX, camY);
      g.lineTo(camX + Math.cos(rad) * 52, camY + Math.sin(rad) * 52);
      g.stroke();
      // Fixed tripod dot
      g.fillStyle = "#f59e0b";
      g.beginPath(); g.arc(camX, camY, 4.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#e2e8f0";
      g.font = "11px monospace";
      g.fillText("PAN " + (panDeg >= 0 ? "+" : "") + panDeg.toFixed(1) + "°", rx + 10, ry + 18);
      g.fillStyle = "#94a3b8";
      g.fillText("POS FIXED (0m)", rx + 10, ry + rh - 8);
    }

    return {
      seek(t) {
        const spd = (params && params.speed) || 1.0;
        const tScaled = Math.min(4.5, t * spd);
        const k = AVSLook.seg(tScaled, 0.8, 3.6, AVSLook.ease.io);
        const panDeg = AVSLook.lerp(-34, 34, k);
        drawScene(panDeg);
      }
    };
  }
});
