AVSLook.sample("N1199", {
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
                const isMetaphor = t >= 1.8 && t < 2.9;

                if (!isMetaphor) {
                  // Realistic commuter row marching uniformly
                  g.fillStyle = "#161d29"; g.fillRect(0, 0, w, sh);
                  g.fillStyle = "#0f1520"; g.fillRect(0, sh * 0.72, w, sh * 0.28);
                  const stepOff = (t * 85) % (92 * sc);
                  for (let x = -92 * sc + stepOff; x < w + 92 * sc; x += 92 * sc) {
                    const bob = Math.abs(Math.sin(t * 7)) * 6 * sc;
                    g.fillStyle = "#475569";
                    g.fillRect(x - 16 * sc, sh * 0.42 - bob, 32 * sc, 96 * sc);
                    g.fillStyle = "#94a3b8";
                    g.beginPath(); g.arc(x, sh * 0.36 - bob, 14 * sc, 0, Math.PI * 2); g.fill();
                  }
                } else {
                  // Non-diegetic 1.1s Metaphor Cut: Cold interlocking clockwork gears!
                  g.fillStyle = "#1c1214"; g.fillRect(0, 0, w, sh);
                  const ang = t * 2.6;
                  [[w * 0.36, sh * 0.5, 92 * sc, ang, "#e11d48"], [w * 0.62, sh * 0.5, 92 * sc, -ang + 0.3, "#f43f5e"]].forEach(([gx, gy, gr, ga, col]) => {
                    g.save(); g.translate(gx, gy); g.rotate(ga);
                    g.strokeStyle = col; g.lineWidth = 14 * sc;
                    g.beginPath(); g.arc(0, 0, gr, 0, Math.PI * 2); g.stroke();
                    for (let i = 0; i < 12; i++) {
                      const a = i * Math.PI / 6;
                      g.fillStyle = col;
                      g.fillRect(Math.cos(a) * (gr + 6 * sc) - 8 * sc, Math.sin(a) * (gr + 6 * sc) - 8 * sc, 16 * sc, 16 * sc);
                    }
                    g.restore();
                  });
                }

                g.fillStyle = "rgba(15,23,42,0.84)";
                g.fillRect(20, 18, 280, 34);
                g.fillStyle = isMetaphor ? "#f43f5e" : "#38bdf8";
                g.font = "bold 13px monospace";
                g.fillText(isMetaphor ? "NON-DIEGETIC METAPHOR: GEARS" : "REALISTIC SCENE: COMMUTERS", 30, 39);

                if (showHud) {
                  drawNLE(g, w, h, t, 5.0,
                    [[0, 1.8, "#0284c7", "REALISM"], [1.8, 2.9, "#e11d48", "METAPHOR (1.1s)"], [2.9, 5.0, "#0284c7", "REALISM"]],
                    [[0, 5.0, "#475569", "MARCHING CADENCE"]],
                    [1.8, 2.9]
                  );
                }
              }
            };
          }
        });
