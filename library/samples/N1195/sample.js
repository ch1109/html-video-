AVSLook.sample("N1195", {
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
                const cuts = [1.4, 2.5, 3.3, 3.9, 4.35];
                let idx = 0;
                for (let i = 0; i < cuts.length; i++) if (t >= cuts[i]) idx = i + 1;
                const prog = AVSLook.clamp(t / 4.35, 0, 1);

                if (idx === 5) {
                  // Convergence shot (4.35..5.2s): Both lines meet!
                  g.fillStyle = "#122620"; g.fillRect(0, 0, w, sh);
                  g.fillStyle = "#34d399";
                  g.beginPath(); g.arc(w * 0.5, sh * 0.48, 86 * sc, 0, Math.PI * 2); g.fill();
                  g.fillStyle = "#0f172a"; g.font = "bold 28px sans-serif"; g.textAlign = "center";
                  g.fillText("双线汇合", w * 0.5, sh * 0.48 + 10);
                  g.textAlign = "left";
                } else if (idx % 2 === 0) {
                  // Line A: Cool Blue Runner sprinting toward gate
                  g.fillStyle = "#0f1f38"; g.fillRect(0, 0, w, sh);
                  g.fillStyle = "#172d4d"; g.fillRect(0, sh * 0.72, w, sh * 0.28);
                  const rx = AVSLook.lerp(w * 0.16, w * 0.82, prog);
                  g.fillStyle = "#38bdf8";
                  g.fillRect(rx - 22 * sc, sh * 0.44, 44 * sc, 110 * sc);
                  g.fillStyle = "#f8fafc"; g.beginPath(); g.arc(rx, sh * 0.38, 22 * sc, 0, Math.PI * 2); g.fill();
                  g.fillStyle = "#38bdf8"; g.font = "bold 14px monospace";
                  g.fillText("LINE A: RUNNER TO STATION (" + Math.round(prog * 100) + "%)", 24, 38);
                } else {
                  // Line B: Warm Amber Train Departure Countdown
                  g.fillStyle = "#291410"; g.fillRect(0, 0, w, sh);
                  const rem = Math.max(0, 4.35 - t);
                  g.strokeStyle = "#f59e0b"; g.lineWidth = 8 * sc;
                  g.beginPath(); g.arc(w * 0.5, sh * 0.5, 110 * sc, -Math.PI / 2, -Math.PI / 2 + (1 - prog) * Math.PI * 2); g.stroke();
                  g.fillStyle = "#fde68a"; g.font = "bold " + Math.round(52 * sc) + "px monospace"; g.textAlign = "center";
                  g.fillText("00:0" + rem.toFixed(1), w * 0.5, sh * 0.5 + 18 * sc);
                  g.textAlign = "left";
                  g.fillStyle = "#fb923c"; g.font = "bold 14px monospace";
                  g.fillText("LINE B: TRAIN DOOR COUNTDOWN", 24, 38);
                }

                if (showHud) {
                  drawNLE(g, w, h, t, 5.2,
                    [[0, 1.4, "#0284c7", "A 1.4s"], [1.4, 2.5, "#d97706", "B 1.1s"], [2.5, 3.3, "#0284c7", "A .8s"], [3.3, 3.9, "#d97706", "B .6s"], [3.9, 4.35, "#0284c7", "A"], [4.35, 5.2, "#059669", "MEET"]],
                    [[0, 5.2, "#475569", "ACCELERATING PULSE"]],
                    cuts
                  );
                }
              }
            };
          }
        });
