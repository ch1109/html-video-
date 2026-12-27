AVSLook.sample("N1194", {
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
                const cuts = [0.8, 1.5, 2.2, 2.9, 3.6];
                let step = 0;
                for (let i = 0; i < cuts.length; i++) if (t >= cuts[i]) step = i + 1;
                const cx = w * 0.5, cy = sh * 0.48;
                const cols = ["#172130", "#1e293b", "#1b2b34", "#242236", "#2a201b", "#102421"];
                g.fillStyle = cols[step]; g.fillRect(0, 0, w, sh);

                if (step < 5) {
                  // Fast 0.7s assembly cut steps 1..5
                  g.strokeStyle = "#38bdf8"; g.lineWidth = 4 * sc;
                  g.beginPath(); g.arc(cx, cy, (55 + step * 18) * sc, 0, Math.PI * 2); g.stroke();
                  g.fillStyle = "#f59e0b";
                  for (let k = 0; k <= step; k++) {
                    const a = k * (Math.PI * 2 / 5) - Math.PI / 2;
                    g.beginPath(); g.arc(cx + Math.cos(a) * 95 * sc, cy + Math.sin(a) * 95 * sc, 18 * sc, 0, Math.PI * 2); g.fill();
                  }
                  g.fillStyle = "#e2e8f0"; g.font = "bold 18px monospace"; g.textAlign = "center";
                  g.fillText("FAST CUT STEP " + (step + 1) + " / 5", cx, cy + 165 * sc);
                } else {
                  // Step 6 (3.6..5.0s): Calm locked finished assembly aligned with phrase end!
                  g.fillStyle = "#34d399";
                  g.beginPath(); g.arc(cx, cy, 108 * sc, 0, Math.PI * 2); g.fill();
                  g.fillStyle = "#0f172a";
                  g.font = "bold " + Math.round(42 * sc) + "px sans-serif"; g.textAlign = "center";
                  g.fillText("成品定格", cx, cy + 15 * sc);
                  g.fillStyle = "#a7f3d0"; g.font = "15px monospace";
                  g.fillText("VOICE & PICTURE LOCKED AT 3.6s", cx, cy + 165 * sc);
                }
                g.textAlign = "left";

                if (showHud) {
                  drawNLE(g, w, h, t, 5.0,
                    [[0, 0.8, "#0284c7", "1"], [0.8, 1.5, "#0ea5e9", "2"], [1.5, 2.2, "#0284c7", "3"], [2.2, 2.9, "#0ea5e9", "4"], [2.9, 3.6, "#0284c7", "5"], [3.6, 5.0, "#059669", "FINAL HOLD"]],
                    [[0, 5.0, "#0f766e", "STEADY CALM VOICEOVER"]],
                    cuts
                  );
                }
              }
            };
          }
        });
