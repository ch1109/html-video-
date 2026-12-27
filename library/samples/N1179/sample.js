AVSLook.sample("N1179", {
  duration: 4.5,
  create(ctx) {
    const { root, w, h, params } = ctx;
    const cv = AVSLook.el(root, { width: "100%", height: "100%", display: "block" }, "", "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");

    function draw(k) {
      // Crane rises from 1.1m to 7.5m with genuine depth-based vertical parallax!
      const camH = AVSLook.lerp(1.1, 7.5, k);
      const pitchDown = AVSLook.lerp(0.0, 0.32, k);
      const sc = Math.min(w, h) * 0.0014;
      const cx = w * 0.5;

      // Horizon shifts UP as camera pitches down
      const horizonY = h * (0.48 - pitchDown * 0.55);

      // Sky
      const sky = g.createLinearGradient(0, 0, 0, horizonY);
      sky.addColorStop(0, "#15253d");
      sky.addColorStop(1, "#3b658c");
      g.fillStyle = sky;
      g.fillRect(0, 0, w, horizonY + 4);

      // Courtyard ground plane (expands dramatically as camera rises!)
      const gnd = g.createLinearGradient(0, horizonY, 0, h);
      gnd.addColorStop(0, "#23303d");
      gnd.addColorStop(1, "#121a24");
      g.fillStyle = gnd;
      g.fillRect(0, horizonY, w, h - horizonY);

      // Project a 3D point (wx, wy, wz) -> screen (sx, sy)
      const f = Math.min(w, h) * 0.92;
      function proj(wx, wy, wz) {
        const dy = wy - camH;
        const dz = wz;
        // Rotate by pitchDown around X
        const c = Math.cos(pitchDown), s = Math.sin(pitchDown);
        const ry = dy * c + dz * s;
        const rz = -dy * s + dz * c;
        if (rz < 0.4) return null;
        return [cx + (wx / rz) * f, h * 0.5 - (ry / rz) * f, f / rz];
      }

      // Draw courtyard reflection pool (z = 10..18, y = 0)
      const p1 = proj(-4.5, 0, 10), p2 = proj(4.5, 0, 10), p3 = proj(4.5, 0, 18), p4 = proj(-4.5, 0, 18);
      if (p1 && p2 && p3 && p4) {
        g.fillStyle = "#1d4e68";
        g.beginPath();
        g.moveTo(p1[0], p1[1]); g.lineTo(p2[0], p2[1]);
        g.lineTo(p3[0], p3[1]); g.lineTo(p4[0], p4[1]);
        g.closePath();
        g.fill();
        g.strokeStyle = "#64748b";
        g.lineWidth = 2;
        g.stroke();
      }

      // Zigzag bridge across pool (z = 13.5..14.5)
      const b1 = proj(-4.6, 0.15, 13.5), b2 = proj(4.6, 0.15, 13.5), b3 = proj(4.6, 0.15, 14.6), b4 = proj(-4.6, 0.15, 14.6);
      if (b1 && b2 && b3 && b4) {
        g.fillStyle = "#b45309";
        g.beginPath();
        g.moveTo(b1[0], b1[1]); g.lineTo(b2[0], b2[1]);
        g.lineTo(b3[0], b3[1]); g.lineTo(b4[0], b4[1]);
        g.closePath();
        g.fill();
      }

      // Midground Pavilion at z = 19, y = 0..4.2
      const pvB1 = proj(-3.2, 0, 19), pvB2 = proj(3.2, 0, 19);
      const pvT1 = proj(-3.2, 3.2, 19), pvT2 = proj(3.2, 3.2, 19);
      const pvPeak = proj(0, 4.9, 19);
      if (pvB1 && pvB2 && pvT1 && pvT2 && pvPeak) {
        g.fillStyle = "#334155";
        g.fillRect(pvB1[0], pvT1[1], pvB2[0] - pvB1[0], pvB1[1] - pvT1[1]);
        // Glowing warm interior
        g.fillStyle = "#fbbf24";
        g.globalAlpha = 0.72;
        g.fillRect(pvB1[0] + (pvB2[0] - pvB1[0]) * 0.25, pvT1[1] + (pvB1[1] - pvT1[1]) * 0.28, (pvB2[0] - pvB1[0]) * 0.5, (pvB1[1] - pvT1[1]) * 0.72);
        g.globalAlpha = 1;
        // Roof
        g.fillStyle = "#991b1b";
        g.beginPath();
        g.moveTo(pvT1[0] - 26 * sc, pvT1[1]);
        g.lineTo(pvPeak[0], pvPeak[1]);
        g.lineTo(pvT2[0] + 26 * sc, pvT2[1]);
        g.closePath();
        g.fill();
      }

      // Foreground stone balustrade at z = 4.2, y = 0..1.75 (drops rapidly out of frame as crane rises!)
      const rTopL = proj(-6, 1.75, 4.2), rTopR = proj(6, 1.75, 4.2);
      const rBotL = proj(-6, 0, 4.2);
      if (rTopL && rTopR && rBotL) {
        const topY = rTopL[1];
        const botY = Math.max(h + 20, rBotL[1]);
        if (topY < h + 40) {
          g.fillStyle = "#1e293b";
          g.fillRect(0, topY, w, botY - topY);
          g.fillStyle = "#475569";
          g.fillRect(0, topY, w, 14 * sc);
          // Baluster cutouts
          g.fillStyle = "#0f172a";
          for (let bx = -4.5; bx <= 4.5; bx += 1.0) {
            const bp = proj(bx, 1.45, 4.2);
            if (bp) g.fillRect(bp[0] - 12 * sc, bp[1], 24 * sc, 56 * sc);
          }
        }
      }

      // Side-elevation Crane HUD (bottom-right)
      const m = Math.min(w, h) * 0.05;
      const rw = 148, rh = 96;
      const rx = w - m - rw, ry = h - m - rh;
      g.fillStyle = "rgba(15,23,42,0.84)";
      g.fillRect(rx, ry, rw, rh);
      g.strokeStyle = "rgba(148,163,184,0.35)";
      g.strokeRect(rx, ry, rw, rh);
      const pivotX = rx + 20, pivotY = ry + rh - 14;
      const headX = rx + 54, headY = AVSLook.lerp(ry + rh - 22, ry + 26, k);
      // Crane arm
      g.strokeStyle = "#94a3b8";
      g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(pivotX, pivotY); g.lineTo(headX, headY); g.stroke();
      // Foreground wall icon
      g.fillStyle = "#475569";
      g.fillRect(rx + 74, ry + rh - 34, 6, 20);
      // Sightline
      g.strokeStyle = "#38bdf8";
      g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(headX, headY); g.lineTo(rx + rw - 14, ry + rh - 18); g.stroke();
      g.fillStyle = "#f59e0b";
      g.beginPath(); g.arc(headX, headY, 4.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#e2e8f0";
      g.font = "11px monospace";
      g.fillText("CRANE H " + camH.toFixed(1) + "m", rx + 10, ry + 16);
    }

    return {
      seek(t) {
        const spd = (params && params.speed) || 1.0;
        const ts = Math.min(4.5, t * spd);
        const k = AVSLook.seg(ts, 0.6, 3.8, AVSLook.ease.io);
        draw(k);
      }
    };
  }
});
