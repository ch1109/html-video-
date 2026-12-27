AVSLook.sample("N1185", {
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
                const isShot2 = t >= 2.4;
                const floorY = sh * 0.72;

                if (!isShot2) {
                  // Shot 1: Warm indoor corridor, subject exits RIGHT at t=2.4s
                  g.fillStyle = "#261d19";
                  g.fillRect(0, 0, w, floorY);
                  g.fillStyle = "#171210";
                  g.fillRect(0, floorY, w, sh - floorY);
                  // Corridor doorway frames
                  g.strokeStyle = "rgba(251,191,36,0.22)"; g.lineWidth = 3;
                  for (let i = 1; i <= 4; i++) g.strokeRect(w * i * 0.2 - 30, sh * 0.18, 60, floorY - sh * 0.18);
                } else {
                  // Shot 2: Cool outdoor street, subject enters from LEFT at t=2.4s moving RIGHT!
                  g.fillStyle = "#102238";
                  g.fillRect(0, 0, w, floorY);
                  g.fillStyle = "#16202e";
                  g.fillRect(0, floorY, w, sh - floorY);
                  g.fillStyle = "#1d3552";
                  for (let i = 0; i < 6; i++) g.fillRect(w * (0.08 + i * 0.17), sh * 0.28, w * 0.11, floorY - sh * 0.28);
                }

                // Continuous Left->Right runner across the 2.4s cut!
                const rx = !isShot2
                  ? AVSLook.lerp(w * 0.14, w + 28 * sc, t / 2.4)
                  : AVSLook.lerp(-28 * sc, w * 0.86, (t - 2.4) / 2.6);
                const bob = Math.abs(Math.sin(t * 11)) * 12 * sc;
                // Runner body facing RIGHT
                g.fillStyle = "#ef4444";
                g.beginPath();
                g.moveTo(rx - 18 * sc, floorY - 35 * sc - bob);
                g.lineTo(rx + 6 * sc, floorY - 110 * sc - bob);
                g.lineTo(rx + 28 * sc, floorY - 102 * sc - bob);
                g.lineTo(rx + 6 * sc, floorY - 35 * sc - bob);
                g.closePath();
                g.fill();
                g.fillStyle = "#f8fafc";
                g.beginPath(); g.arc(rx + 20 * sc, floorY - 128 * sc - bob, 16 * sc, 0, Math.PI * 2); g.fill();
                // Directional vector arrow above runner
                g.strokeStyle = "#facc15"; g.lineWidth = 3 * sc;
                g.beginPath();
                g.moveTo(rx - 22 * sc, floorY - 160 * sc); g.lineTo(rx + 42 * sc, floorY - 160 * sc);
                g.lineTo(rx + 30 * sc, floorY - 170 * sc);
                g.moveTo(rx + 42 * sc, floorY - 160 * sc); g.lineTo(rx + 30 * sc, floorY - 150 * sc);
                g.stroke();

                g.fillStyle = "rgba(15,23,42,0.84)";
                g.fillRect(20, 18, 250, 34);
                g.fillStyle = "#facc15";
                g.font = "bold 13px monospace";
                g.fillText(isShot2 ? "SHOT 2: ENTER LEFT -> RIGHT" : "SHOT 1: EXIT RIGHT ->", 32, 39);

                if (showHud) {
                  drawNLE(g, w, h, t, 5.0,
                    [[0, 2.4, "#b45309", "SHOT 1 (L->R EXIT)"], [2.4, 5.0, "#0284c7", "SHOT 2 (L->R ENTER)"]],
                    [[0, 5.0, "#0f766e", "A1"]],
                    [2.4]
                  );
                }
              }
            };
          }
        });
