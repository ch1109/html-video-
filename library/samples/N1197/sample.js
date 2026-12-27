AVSLook.sample("N1197", {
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
                const midX = w * 0.5;
                const horizon = sh * 0.58;

                // Left Panel: Cool architectural studio
                g.fillStyle = "#122136"; g.fillRect(0, 0, midX - 2, horizon);
                g.fillStyle = "#1b2b42"; g.fillRect(0, horizon, midX - 2, sh - horizon);
                // Right Panel: Warm sunset coastline (exact aligned horizon!)
                const rSky = g.createLinearGradient(0, 0, 0, horizon);
                rSky.addColorStop(0, "#431407"); rSky.addColorStop(1, "#ea580c");
                g.fillStyle = rSky; g.fillRect(midX + 2, 0, midX - 2, horizon);
                g.fillStyle = "#291810"; g.fillRect(midX + 2, horizon, midX - 2, sh - horizon);

                // Shared horizon guide line
                g.strokeStyle = "rgba(255,255,255,0.2)"; g.setLineDash([5, 5]);
                g.beginPath(); g.moveTo(0, horizon); g.lineTo(w, horizon); g.stroke();
                g.setLineDash([]);

                // Flying bright orange disc crosses exact center seam at t=2.4s!
                const bx = AVSLook.lerp(w * 0.08, w * 0.92, AVSLook.clamp(t / 4.8, 0, 1));
                const by = sh * 0.44 - Math.sin((t / 4.8) * Math.PI) * 58 * sc;
                // Motion trail
                for (let k = 1; k <= 5; k++) {
                  g.fillStyle = "rgba(251,146,60," + (0.28 - k * 0.045).toFixed(2) + ")";
                  g.beginPath(); g.ellipse(bx - k * 14 * sc, by, 26 * sc, 9 * sc, 0, 0, Math.PI * 2); g.fill();
                }
                g.fillStyle = "#fb923c";
                g.beginPath(); g.ellipse(bx, by, 30 * sc, 11 * sc, 0, 0, Math.PI * 2); g.fill();
                g.strokeStyle = "#fef08a"; g.lineWidth = 2.5 * sc; g.stroke();

                // Center split divider + seam crossover flash at t=2.4s
                const seamDist = Math.abs(t - 2.4);
                g.fillStyle = seamDist < 0.16 ? "#facc15" : "#f8fafc";
                g.fillRect(midX - 2.5, 0, 5, sh);
                if (seamDist < 0.25) {
                  g.strokeStyle = "rgba(250,204,21," + (1 - seamDist / 0.25).toFixed(2) + ")";
                  g.lineWidth = 3;
                  g.beginPath(); g.arc(midX, by, (0.25 - seamDist) * 180 * sc + 16, 0, Math.PI * 2); g.stroke();
                }

                g.fillStyle = "#e2e8f0"; g.font = "bold 12px monospace";
                g.fillText("PANEL A: STUDIO", 18, 28);
                g.fillText("PANEL B: COAST (SEAM RELAY 2.4s)", midX + 18, 28);

                if (showHud) {
                  drawNLE(g, w, h, t, 5.0,
                    [[0, 2.4, "#0284c7", "LEFT PANEL THROW"], [2.4, 5.0, "#ea580c", "RIGHT PANEL CATCH"]],
                    [[0, 5.0, "#0f766e", "CONTINUOUS WHOOSH"]],
                    [2.4]
                  );
                }
              }
            };
          }
        });
