AVSLook.sample("N1186", {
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
                const cam = t < 1.6 ? 0 : (t < 3.3 ? 1 : 2);
                const gesture = Math.sin(t * 3.8) * 26 * sc; // exact synchronized continuous gesture!
                const cx = w * 0.5, cy = sh * 0.54;

                g.fillStyle = "#111827";
                g.fillRect(0, 0, w, sh);

                if (cam === 0) {
                  // CAM A: Wide studio desk with mic
                  g.fillStyle = "#1e293b"; g.fillRect(w * 0.12, sh * 0.14, w * 0.76, sh * 0.52);
                  g.fillStyle = "#334155"; g.fillRect(0, sh * 0.68, w, sh * 0.32);
                  // Host centered wide
                  g.fillStyle = "#38bdf8"; g.beginPath(); g.arc(cx, sh * 0.7, 74 * sc, Math.PI, 0); g.fill();
                  g.fillStyle = "#e2c7a8"; g.beginPath(); g.arc(cx, sh * 0.42, 34 * sc, 0, Math.PI * 2); g.fill();
                  g.strokeStyle = "#e2c7a8"; g.lineWidth = 10 * sc; g.lineCap = "round";
                  g.beginPath(); g.moveTo(cx + 38 * sc, sh * 0.58); g.lineTo(cx + 76 * sc, sh * 0.52 + gesture * 0.6); g.stroke();
                  // Desk mic
                  g.fillStyle = "#0f172a"; g.fillRect(cx - 6 * sc, sh * 0.56, 12 * sc, 42 * sc);
                } else if (cam === 1) {
                  // CAM B: Front Tight Close-Up
                  g.fillStyle = "#1b2638"; g.fillRect(0, 0, w, sh);
                  g.fillStyle = "#38bdf8"; g.beginPath(); g.arc(cx, sh * 0.94, 150 * sc, Math.PI, 0); g.fill();
                  g.fillStyle = "#e2c7a8"; g.beginPath(); g.arc(cx, sh * 0.44, 72 * sc, 0, Math.PI * 2); g.fill();
                  g.strokeStyle = "#e2c7a8"; g.lineWidth = 16 * sc; g.lineCap = "round";
                  g.beginPath(); g.moveTo(cx + 84 * sc, sh * 0.76); g.lineTo(cx + 128 * sc, sh * 0.62 + gesture); g.stroke();
                  g.fillStyle = "#0f172a"; g.fillRect(cx - 12 * sc, sh * 0.72, 24 * sc, 90 * sc);
                } else {
                  // CAM C: 50-degree Side Angle (30-degree rule satisfied)
                  g.fillStyle = "#182230"; g.fillRect(0, 0, w, sh);
                  // Warm studio rim light on right
                  const rg = g.createRadialGradient(w * 0.82, sh * 0.26, 8, w * 0.82, sh * 0.26, 180 * sc);
                  rg.addColorStop(0, "rgba(251,191,36,0.35)"); rg.addColorStop(1, "rgba(251,191,36,0)");
                  g.fillStyle = rg; g.fillRect(0, 0, w, sh);
                  g.fillStyle = "#38bdf8"; g.beginPath(); g.arc(cx - 40 * sc, sh * 0.92, 130 * sc, Math.PI, 0); g.fill();
                  g.fillStyle = "#e2c7a8"; g.beginPath(); g.arc(cx - 32 * sc, sh * 0.44, 66 * sc, 0, Math.PI * 2); g.fill();
                  g.strokeStyle = "#e2c7a8"; g.lineWidth = 15 * sc; g.lineCap = "round";
                  g.beginPath(); g.moveTo(cx + 22 * sc, sh * 0.72); g.lineTo(cx + 96 * sc, sh * 0.58 + gesture); g.stroke();
                }

                // Sync timecode badge
                const tc = "00:00:0" + Math.floor(t) + ":" + String(Math.floor((t % 1) * 24)).padStart(2, "0");
                g.fillStyle = "rgba(15,23,42,0.86)";
                g.fillRect(20, 18, 250, 34);
                g.fillStyle = ["#38bdf8", "#34d399", "#fbbf24"][cam];
                g.font = "bold 13px monospace";
                g.fillText(["CAM A (WIDE)", "CAM B (FRONT CU)", "CAM C (50° SIDE)"][cam] + "  " + tc, 30, 39);

                if (showHud) {
                  drawNLE(g, w, h, t, 5.0,
                    [[0, 1.6, "#0284c7", "CAM A"], [1.6, 3.3, "#059669", "CAM B"], [3.3, 5.0, "#d97706", "CAM C"]],
                    [[0, 5.0, "#0f766e", "MASTER AUDIO SYNC"]],
                    [1.6, 3.3]
                  );
                }
              }
            };
          }
        });
