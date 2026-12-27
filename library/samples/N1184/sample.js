AVSLook.sample("N1184", {
          duration: 5.0,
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
                const isInsert = t >= 1.6 && t < 3.4;
                const cx = w * 0.5, cy = sh * 0.5;

                if (!isInsert) {
                  // Main Medium Shot: Watchmaker at workbench
                  g.fillStyle = "#161d29";
                  g.fillRect(0, 0, w, sh);
                  // Workbench
                  g.fillStyle = "#3b2c22";
                  g.fillRect(0, sh * 0.68, w, sh * 0.32);
                  // Watchmaker torso & head
                  g.fillStyle = "#334155";
                  g.beginPath(); g.arc(cx, sh * 0.72, 105 * sc, Math.PI, 0); g.fill();
                  g.fillStyle = "#e2c7a8";
                  g.beginPath(); g.arc(cx, sh * 0.36, 46 * sc, 0, Math.PI * 2); g.fill();
                  // Small watch on desk
                  g.fillStyle = "#f59e0b";
                  g.beginPath(); g.arc(cx, sh * 0.76, 18 * sc, 0, Math.PI * 2); g.fill();
                  g.fillStyle = "#fef3c7";
                  g.beginPath(); g.arc(cx, sh * 0.76, 13 * sc, 0, Math.PI * 2); g.fill();
                } else {
                  // Tight Insert Close-Up (1.6..3.4s): Macro golden watch gears & tweezers!
                  g.fillStyle = "#1c1610";
                  g.fillRect(0, 0, w, sh);
                  const ang = (t - 1.6) * 2.4;
                  // Large watch casing ring
                  g.strokeStyle = "#b45309"; g.lineWidth = 14 * sc;
                  g.beginPath(); g.arc(cx, cy, 165 * sc, 0, Math.PI * 2); g.stroke();
                  // Interlocking rotating gears
                  [[cx - 48 * sc, cy - 12 * sc, 64 * sc, ang, "#f59e0b"], [cx + 58 * sc, cy + 28 * sc, 46 * sc, -ang * 1.4, "#fbbf24"]].forEach(([gx, gy, gr, ga, col]) => {
                    g.save(); g.translate(gx, gy); g.rotate(ga);
                    g.strokeStyle = col; g.lineWidth = 10 * sc;
                    g.beginPath(); g.arc(0, 0, gr, 0, Math.PI * 2); g.stroke();
                    for (let i = 0; i < 10; i++) {
                      const a = i * Math.PI / 5;
                      g.fillStyle = col;
                      g.fillRect(Math.cos(a) * (gr + 2 * sc) - 5 * sc, Math.sin(a) * (gr + 2 * sc) - 5 * sc, 10 * sc, 10 * sc);
                    }
                    g.restore();
                  });
                  // Fine steel tweezers pointing to center pin
                  const twOff = Math.sin((t - 1.6) * 4) * 6 * sc;
                  g.strokeStyle = "#e2e8f0"; g.lineWidth = 5 * sc;
                  g.beginPath();
                  g.moveTo(cx + 190 * sc, cy - 120 * sc + twOff); g.lineTo(cx + 14 * sc, cy - 8 * sc);
                  g.moveTo(cx + 198 * sc, cy - 104 * sc + twOff); g.lineTo(cx + 14 * sc, cy - 4 * sc);
                  g.stroke();
                }

                g.fillStyle = "rgba(15,23,42,0.84)";
                g.fillRect(20, 18, 224, 34);
                g.fillStyle = isInsert ? "#fbbf24" : "#38bdf8";
                g.font = "bold 13px monospace";
                g.fillText(isInsert ? "V2 INSERT: MACRO GEARS" : "V1 MASTER: WORKBENCH", 32, 39);

                if (showHud) {
                  drawNLE(g, w, h, t, 5.0,
                    [[0, 1.6, "#0284c7", "V1 MAIN"], [1.6, 3.4, "#d97706", "V2 INSERT CU"], [3.4, 5.0, "#0284c7", "V1 MAIN"]],
                    [[0, 5.0, "#0f766e", "A1"]],
                    [1.6, 3.4]
                  );
                }
              }
            };
          }
        });
