AVSLook.sample("N1198", {
          duration: 5.2,
          create(ctx) {
            const { root, w, h, params } = ctx;
            const cv = AVSLook.el(root, { width: "100%", height: "100%", display: "block" }, "", "canvas");
            cv.width = w; cv.height = h;
            const g = cv.getContext("2d");

function drawNLE(g, w, h, t, dur, vClips, aClips, cuts) {
  const th = Math.max(82, h * 0.17);
  const ty = h - th;
  const pad = Math.max(16, w * 0.03);
  const tw = w - pad * 2;
  g.fillStyle = "rgba(9,13,22,0.92)";
  g.fillRect(0, ty, w, th);
  g.strokeStyle = "rgba(148,163,184,0.28)";
  g.lineWidth = 1;
  g.beginPath(); g.moveTo(0, ty); g.lineTo(w, ty); g.stroke();

  const vY = ty + th * 0.22, vH = th * 0.26;
  const aY = ty + th * 0.56, aH = th * 0.28;
  vClips.forEach((c) => {
    const x1 = pad + (c[0] / dur) * tw;
    const x2 = pad + (c[1] / dur) * tw;
    g.fillStyle = c[2];
    g.fillRect(x1 + 1, vY, Math.max(2, x2 - x1 - 2), vH);
    g.fillStyle = "#f8fafc";
    g.font = "11px monospace";
    if (x2 - x1 > 40) g.fillText(c[3], x1 + 6, vY + vH * 0.68);
  });
  aClips.forEach((c) => {
    const x1 = pad + (c[0] / dur) * tw;
    const x2 = pad + (c[1] / dur) * tw;
    g.fillStyle = c[2];
    g.fillRect(x1 + 1, aY, Math.max(2, x2 - x1 - 2), aH);
    // Deterministic waveform bars inside audio clip
    g.fillStyle = "rgba(255,255,255,0.45)";
    const bars = Math.max(4, Math.floor((x2 - x1) / 5));
    for (let i = 0; i < bars; i++) {
      const bx = x1 + 3 + i * 5;
      if (bx > x2 - 3) break;
      const amp = (0.25 + 0.65 * Math.abs(Math.sin(i * 1.7 + c[0] * 3))) * (aH - 4);
      g.fillRect(bx, aY + (aH - amp) * 0.5, 2.5, amp);
    }
  });
  // Cut markers
  g.strokeStyle = "#f43f5e";
  g.lineWidth = 1.5;
  cuts.forEach((ct) => {
    const cx = pad + (ct / dur) * tw;
    g.beginPath(); g.moveTo(cx, ty + 6); g.lineTo(cx, h - 6); g.stroke();
  });
  // Playhead
  const px = pad + (AVSLook.clamp(t / dur, 0, 1)) * tw;
  g.strokeStyle = "#facc15";
  g.lineWidth = 2;
  g.beginPath(); g.moveTo(px, ty + 4); g.lineTo(px, h - 4); g.stroke();
  g.fillStyle = "#facc15";
  g.beginPath(); g.moveTo(px - 5, ty + 4); g.lineTo(px + 5, ty + 4); g.lineTo(px, ty + 11); g.closePath(); g.fill();
}

            return {
              seek(t) {
                const showHud = !params || params.showHud !== 0;
                const sh = showHud ? h * 0.83 : h;
                const sc = Math.min(w, sh) * 0.0016;
                const seg = t < 1.5 ? 0 : (t < 3.1 ? 1 : 2);
                const cx = w * 0.5, cy = sh * 0.5;

                if (seg !== 1) {
                  // IDENTICAL neutral face (pixel-identical between seg 0 and seg 2!)
                  g.fillStyle = "#181d26"; g.fillRect(0, 0, w, sh);
                  g.fillStyle = "#334155"; g.beginPath(); g.arc(cx, sh * 0.92, 125 * sc, Math.PI, 0); g.fill();
                  g.fillStyle = "#e2c7a8"; g.beginPath(); g.arc(cx, cy - 16 * sc, 74 * sc, 0, Math.PI * 2); g.fill();
                  // Completely flat neutral brows, eyes, mouth
                  g.strokeStyle = "#1e293b"; g.lineWidth = 4 * sc;
                  g.beginPath();
                  g.moveTo(cx - 38 * sc, cy - 42 * sc); g.lineTo(cx - 12 * sc, cy - 42 * sc);
                  g.moveTo(cx + 12 * sc, cy - 42 * sc); g.lineTo(cx + 38 * sc, cy - 42 * sc);
                  g.stroke();
                  g.fillStyle = "#0f172a";
                  g.beginPath(); g.arc(cx - 24 * sc, cy - 26 * sc, 5.5 * sc, 0, Math.PI * 2); g.fill();
                  g.beginPath(); g.arc(cx + 24 * sc, cy - 26 * sc, 5.5 * sc, 0, Math.PI * 2); g.fill();
                  g.strokeStyle = "#7c2d12"; g.lineWidth = 3.5 * sc;
                  g.beginPath(); g.moveTo(cx - 18 * sc, cy + 14 * sc); g.lineTo(cx + 18 * sc, cy + 14 * sc); g.stroke();
                } else {
                  // Shot B (1.5..3.1s): Steaming warm soup bowl trigger!
                  g.fillStyle = "#261812"; g.fillRect(0, 0, w, sh);
                  // Rising steam curls
                  g.strokeStyle = "rgba(254,243,199,0.5)"; g.lineWidth = 4 * sc; g.lineCap = "round";
                  for (let i = -1; i <= 1; i++) {
                    g.beginPath();
                    const sx = cx + i * 38 * sc;
                    for (let k = 0; k < 20; k++) {
                      const sy = cy - 28 * sc - k * 6 * sc;
                      const dx = Math.sin(k * 0.45 - t * 5 + i) * 10 * sc;
                      if (k === 0) g.moveTo(sx + dx, sy); else g.lineTo(sx + dx, sy);
                    }
                    g.stroke();
                  }
                  // Bowl & warm broth
                  g.fillStyle = "#f59e0b";
                  g.beginPath(); g.ellipse(cx, cy + 8 * sc, 108 * sc, 28 * sc, 0, 0, Math.PI * 2); g.fill();
                  g.fillStyle = "#e2e8f0";
                  g.beginPath(); g.arc(cx, cy + 8 * sc, 114 * sc, 0, Math.PI); g.fill();
                }

                g.fillStyle = "rgba(15,23,42,0.84)";
                g.fillRect(20, 18, 295, 34);
                g.fillStyle = seg === 1 ? "#f59e0b" : (seg === 2 ? "#34d399" : "#94a3b8");
                g.font = "bold 13px monospace";
                g.fillText(seg === 0 ? "A: NEUTRAL FACE (0 EXPRESSION)" : (seg === 1 ? "B: STEAMING SOUP TRIGGER" : "A: SAME FACE -> READS AS HUNGRY"), 30, 39);

                if (showHud) {
                  drawNLE(g, w, h, t, 5.2,
                    [[0, 1.5, "#475569", "NEUTRAL FACE"], [1.5, 3.1, "#d97706", "TRIGGER OBJECT"], [3.1, 5.2, "#475569", "SAME FACE (+2.1s HOLD)"]],
                    [[0, 5.2, "#334155", "LOW AMBIENT"]],
                    [1.5, 3.1]
                  );
                }
              }
            };
          }
        });
