AVSLook.sample("N1201", {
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
    g.fillStyle = "#f8fafc"; g.font = "11px monospace";
    if (x2 - x1 > 34) g.fillText(c[3], x1 + 5, vY + vH * 0.68);
  });
  aClips.forEach((c) => {
    const x1 = pad + (c[0] / dur) * tw;
    const x2 = pad + (c[1] / dur) * tw;
    g.fillStyle = c[2];
    g.fillRect(x1 + 1, aY, Math.max(2, x2 - x1 - 2), aH);
  });
  g.strokeStyle = "#f43f5e"; g.lineWidth = 1.5;
  cuts.forEach((ct) => {
    const cx = pad + (ct / dur) * tw;
    g.beginPath(); g.moveTo(cx, ty + 6); g.lineTo(cx, h - 6); g.stroke();
  });
  const px = pad + AVSLook.clamp(t / dur, 0, 1) * tw;
  g.strokeStyle = "#facc15"; g.lineWidth = 2;
  g.beginPath(); g.moveTo(px, ty + 4); g.lineTo(px, h - 4); g.stroke();
}

            return {
              seek(t) {
                const showHud = !params || params.showHud !== 0;
                const sh = showHud ? h * 0.83 : h;
                const sc = Math.min(w, sh) * 0.0016;
                const cuts = [1.2, 2.2, 3.1, 4.0];
                let step = 0;
                for (let i = 0; i < cuts.length; i++) if (t >= cuts[i]) step = i + 1;

                // LOCKED-OFF IDENTICAL ROOM BACKGROUND (never moves a single pixel!)
                g.fillStyle = "#19212e"; g.fillRect(0, 0, w, sh * 0.68);
                g.fillStyle = "#3a2e25"; g.fillRect(0, sh * 0.68, w, sh * 0.32);

                // Wall clock jumps forward 1 hour each jump cut!
                const clkX = w * 0.24, clkY = sh * 0.3, cr = 48 * sc;
                g.fillStyle = "#f8fafc"; g.beginPath(); g.arc(clkX, clkY, cr, 0, Math.PI * 2); g.fill();
                g.strokeStyle = "#475569"; g.lineWidth = 4 * sc; g.stroke();
                const hrA = -Math.PI / 2 + (step * 1.15);
                g.strokeStyle = "#0f172a"; g.lineWidth = 4 * sc;
                g.beginPath(); g.moveTo(clkX, clkY); g.lineTo(clkX + Math.cos(hrA) * cr * 0.55, clkY + Math.sin(hrA) * cr * 0.55); g.stroke();

                // Coffee mug on desk: liquid level drops abruptly at each jump cut!
                const mx = w * 0.62, my = sh * 0.68;
                g.strokeStyle = "#e2e8f0"; g.lineWidth = 4 * sc;
                g.strokeRect(mx - 32 * sc, my - 84 * sc, 64 * sc, 82 * sc);
                const fillPct = [0.92, 0.70, 0.46, 0.22, 0.05][step];
                const fh = 76 * sc * fillPct;
                g.fillStyle = "#b45309";
                g.fillRect(mx - 28 * sc, my - 4 * sc - fh, 56 * sc, fh);

                // Stack of finished notes jumps higher each cut!
                const stackH = (12 + step * 18) * sc;
                g.fillStyle = "#f1f5f9";
                g.fillRect(w * 0.38, my - stackH, 92 * sc, stackH);

                g.fillStyle = "rgba(15,23,42,0.84)"; g.fillRect(20, 18, 260, 34);
                g.fillStyle = "#f59e0b"; g.font = "bold 13px monospace";
                g.fillText("JUMP CUT #" + step + "  (SAME ANGLE · +" + step + "h)", 30, 39);

                if (showHud) {
                  drawNLE(g, w, h, t, 5.0,
                    [[0, 1.2, "#0284c7", "T+0h"], [1.2, 2.2, "#0ea5e9", "T+1h"], [2.2, 3.1, "#0284c7", "T+2h"], [3.1, 4.0, "#0ea5e9", "T+3h"], [4.0, 5.0, "#0284c7", "T+4h"]],
                    [[0, 5.0, "#475569", "TRIMMED GAPS"]],
                    cuts
                  );
                }
              }
            };
          }
        });
