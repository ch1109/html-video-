AVSLook.sample("N1182", {
  duration: 4.6,
  create(ctx) {
    const { root, w, h, params } = ctx;
    const cv = AVSLook.el(root, { width: "100%", height: "100%", display: "block" }, null, "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");

    function draw(k) {
      const passK = AVSLook.clamp(k / 0.56, 0, 1);
      const turnK = AVSLook.ease.io(AVSLook.clamp((k - 0.36) / 0.64, 0, 1));
      const cx = w * 0.5, cy = h * 0.5;

      // Bright sunlit gallery atrium behind the doorway
      const atr = g.createLinearGradient(0, 0, 0, h);
      atr.addColorStop(0, "#1e3a8a");
      atr.addColorStop(0.56, "#60a5fa");
      atr.addColorStop(0.561, "#cbd5e1");
      atr.addColorStop(1, "#64748b");
      g.fillStyle = atr; g.fillRect(0, 0, w, h);

      const panShift = -turnK * w * 0.28;
      const depthScale = AVSLook.lerp(0.75, 1.28, k);
      g.save();
      g.translate(cx + panShift, cy);
      g.scale(depthScale, depthScale);

      // Floor perspective grid inside atrium
      g.strokeStyle = "rgba(15,23,42,0.18)"; g.lineWidth = 1.5;
      for (let i = -5; i <= 5; i++) {
        g.beginPath(); g.moveTo(i * w * 0.08, h * 0.06); g.lineTo(i * w * 0.22, h * 0.55); g.stroke();
      }
      for (let r = 1; r <= 4; r++) {
        const y = h * (0.06 + r * 0.11);
        g.beginPath(); g.moveTo(-w * 0.9, y); g.lineTo(w * 0.9, y); g.stroke();
      }
      // Tall sunlit skylight arches
      g.fillStyle = "rgba(254,249,195,0.42)";
      for (let i = -1; i <= 2; i++) {
        const ax = i * w * 0.24 - w * 0.12;
        g.beginPath(); g.roundRect(ax, -h * 0.36, w * 0.16, h * 0.40, [w * 0.08, w * 0.08, 0, 0]); g.fill();
      }
      // Focal gallery pedestal + warm bronze sculpture
      g.fillStyle = "#f8fafc"; g.fillRect(w * 0.08, h * 0.02, w * 0.14, h * 0.22);
      g.fillStyle = "#cbd5e1"; g.fillRect(w * 0.08, h * 0.02, w * 0.035, h * 0.22);
      g.fillStyle = "#d97706";
      g.beginPath(); g.arc(w * 0.15, -h * 0.06, Math.min(w, h) * 0.065, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "#fde68a"; g.lineWidth = 3;
      g.beginPath(); g.arc(w * 0.15, -h * 0.06, Math.min(w, h) * 0.085, -0.4, Math.PI * 1.3); g.stroke();
      g.restore();

      // Foreground corridor walls & wooden doorframe gliding past camera
      const doorScale = AVSLook.lerp(0.56, 2.55, AVSLook.ease.in(passK));
      const dw = w * 0.50 * doorScale;
      const dh = h * 0.72 * doorScale;
      const dx = cx + panShift * 0.35 - dw * 0.5;
      const dy = cy - dh * 0.46;

      if (passK < 0.98) {
        g.fillStyle = "#1e293b";
        g.fillRect(0, 0, Math.max(0, dx), h);
        g.fillRect(dx + dw, 0, Math.max(0, w - (dx + dw)), h);
        g.fillRect(dx, 0, dw, Math.max(0, dy));
        // Subtle vertical wall paneling & warm sconces
        g.fillStyle = "#f59e0b";
        if (dx > 50) { g.beginPath(); g.arc(dx * 0.55, h * 0.42, 8, 0, Math.PI * 2); g.fill(); }
        if (w - (dx + dw) > 50) { g.beginPath(); g.arc(dx + dw + (w - dx - dw) * 0.45, h * 0.42, 8, 0, Math.PI * 2); g.fill(); }
        g.strokeStyle = "#92400e"; g.lineWidth = Math.max(6, 14 * doorScale);
        g.strokeRect(dx, dy, dw, dh);
      }

      // Locked 0.0° horizon crosshair
      g.strokeStyle = "rgba(52,211,153,0.85)"; g.lineWidth = 2;
      g.beginPath();
      g.moveTo(cx - 56, cy); g.lineTo(cx - 18, cy);
      g.moveTo(cx + 18, cy); g.lineTo(cx + 56, cy);
      g.stroke();

      // Floorplan S-curve trajectory HUD
      const m = Math.min(w, h) * 0.04;
      const rw = 166, rh = 96;
      const rx = w - m - rw, ry = h - m - rh;
      g.fillStyle = "rgba(15,23,42,0.88)"; g.fillRect(rx, ry, rw, rh);
      g.strokeStyle = "rgba(148,163,184,0.45)"; g.strokeRect(rx, ry, rw, rh);
      g.strokeStyle = "#94a3b8"; g.lineWidth = 2;
      g.beginPath(); g.moveTo(rx + 74, ry + 22); g.lineTo(rx + 74, ry + 42); g.moveTo(rx + 74, ry + 64); g.lineTo(rx + 74, ry + rh - 8); g.stroke();
      g.strokeStyle = "#34d399"; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(rx + 18, ry + 54); g.bezierCurveTo(rx + 68, ry + 54, rx + 92, ry + 54, rx + 134, ry + 30); g.stroke();
      g.fillStyle = "#34d399";
      g.beginPath(); g.arc(AVSLook.lerp(rx + 18, rx + 134, k), AVSLook.lerp(ry + 54, ry + 30, turnK), 4.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#e2e8f0"; g.font = "11px monospace";
      g.fillText("GIMBAL LOCK 0.0°", rx + 12, ry + 16);
    }

    return {
      duration: 4.6,
      seek(t) {
        const spd = (params && params.speed) || 1.0;
        const ts = Math.min(4.6, t * spd);
        const k = AVSLook.seg(ts, 0.15, 4.45, AVSLook.ease.io);
        draw(k);
      }
    };
  }
});
