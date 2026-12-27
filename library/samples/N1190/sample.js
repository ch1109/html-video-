AVSLook.sample("N1190", {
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
                const isStation = t >= 2.5;

                if (!isStation) {
                  // Quiet dark bedroom (0..2.5s), train sound bridge fades in from 1.2s
                  g.fillStyle = "#0f1522"; g.fillRect(0, 0, w, sh);
                  g.fillStyle = "#1e293b"; g.fillRect(w * 0.14, sh * 0.18, w * 0.26, sh * 0.44);
                  // Warm bedside lamp
                  const lg = g.createRadialGradient(w * 0.72, sh * 0.56, 6, w * 0.72, sh * 0.56, 140 * sc);
                  lg.addColorStop(0, "rgba(251,191,36,0.45)"); lg.addColorStop(1, "rgba(251,191,36,0)");
                  g.fillStyle = lg; g.fillRect(0, 0, w, sh);
                  g.fillStyle = "#fde68a"; g.fillRect(w * 0.70, sh * 0.52, 28 * sc, 22 * sc);
                } else {
                  // Dawn railway platform (2.5..5.0s) with passing train matching the continuous bridge sound!
                  const sky = g.createLinearGradient(0, 0, 0, sh * 0.65);
                  sky.addColorStop(0, "#1e3a5f"); sky.addColorStop(1, "#f59e0b");
                  g.fillStyle = sky; g.fillRect(0, 0, w, sh * 0.65);
                  g.fillStyle = "#1e293b"; g.fillRect(0, sh * 0.65, w, sh * 0.35);
                  // Moving train silhouette with warm windows
                  const tx = w * 0.9 - (t - 2.5) * 260;
                  g.fillStyle = "#0f172a"; g.fillRect(tx, sh * 0.42, 480 * sc, 110 * sc);
                  g.fillStyle = "#fef08a";
                  for (let i = 0; i < 7; i++) g.fillRect(tx + 24 * sc + i * 62 * sc, sh * 0.47, 42 * sc, 28 * sc);
                }

                // Sound bridge visual pulse arc when bridge is active (1.2..4.0s)
                if (t >= 1.2 && t <= 4.0) {
                  const bEnv = Math.sin(((t - 1.2) / 2.8) * Math.PI);
                  g.strokeStyle = "rgba(52,211,153," + (0.25 + bEnv * 0.55).toFixed(2) + ")";
                  g.lineWidth = 3;
                  g.beginPath();
                  for (let x = 0; x <= w; x += 12) {
                    const y = sh - 32 + Math.sin(x * 0.045 - t * 14) * 14 * bEnv;
                    if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
                  }
                  g.stroke();
                }

                g.fillStyle = "rgba(15,23,42,0.84)";
                g.fillRect(20, 18, 285, 34);
                g.fillStyle = t >= 1.2 && t <= 4.0 ? "#34d399" : "#94a3b8";
                g.font = "bold 13px monospace";
                g.fillText(isStation ? "SCENE B: STATION (BRIDGE ACTIVE)" : (t >= 1.2 ? "SCENE A: BEDROOM + SOUND BRIDGE" : "SCENE A: BEDROOM"), 30, 39);

                if (showHud) {
                  drawNLE(g, w, h, t, 5.0,
                    [[0, 2.5, "#334155", "V1 BEDROOM"], [2.5, 5.0, "#d97706", "V1 PLATFORM"]],
                    [[1.2, 4.0, "#059669", "SOUND BRIDGE (TRAIN)"]],
                    [2.5]
                  );
                }
              }
            };
          }
        });
