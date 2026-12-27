AVSLook.sample("N1188", {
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
                const isCutaway = t >= 1.6 && t < 3.4;
                const cx = w * 0.5, cy = sh * 0.5;

                if (!isCutaway) {
                  // Main Shot: Writer at desk; after cutaway (t>=3.4) page stack visibly taller!
                  g.fillStyle = "#171c26"; g.fillRect(0, 0, w, sh);
                  g.fillStyle = "#3b2f26"; g.fillRect(0, sh * 0.68, w, sh * 0.32);
                  // Writer
                  g.fillStyle = "#475569"; g.beginPath(); g.arc(w * 0.42, sh * 0.72, 92 * sc, Math.PI, 0); g.fill();
                  g.fillStyle = "#e2c7a8"; g.beginPath(); g.arc(w * 0.42, sh * 0.38, 42 * sc, 0, Math.PI * 2); g.fill();
                  // Paper stack (grows after cutaway time compression!)
                  const pages = t < 1.6 ? 12 * sc : 38 * sc;
                  g.fillStyle = "#f8fafc";
                  g.fillRect(w * 0.58, sh * 0.68 - pages, 78 * sc, pages);
                  g.fillStyle = "#94a3b8";
                  g.font = "12px monospace";
                  g.fillText(t < 1.6 ? "DRAFT: 20%" : "DRAFT: 90%", w * 0.58, sh * 0.68 - pages - 10);
                } else {
                  // Cutaway (1.6..3.4s): Rainy window & ticking wall clock OUTSIDE main framing
                  g.fillStyle = "#101b29"; g.fillRect(0, 0, w, sh);
                  // Window pane with falling rain streaks
                  g.fillStyle = "#1b334f";
                  g.fillRect(w * 0.16, sh * 0.14, w * 0.34, sh * 0.66);
                  g.strokeStyle = "rgba(186,230,253,0.45)"; g.lineWidth = 2;
                  for (let i = 0; i < 16; i++) {
                    const rx = w * (0.18 + (i * 0.021) % 0.3);
                    const ry = sh * 0.16 + ((t * 160 + i * 37) % (sh * 0.62));
                    g.beginPath(); g.moveTo(rx, ry); g.lineTo(rx - 5, ry + 18); g.stroke();
                  }
                  // Wall clock on right ticking forward
                  const clkX = w * 0.72, clkY = sh * 0.46, cr = 72 * sc;
                  g.fillStyle = "#f8fafc"; g.beginPath(); g.arc(clkX, clkY, cr, 0, Math.PI * 2); g.fill();
                  g.strokeStyle = "#475569"; g.lineWidth = 6 * sc; g.stroke();
                  const minA = -Math.PI / 2 + (t - 1.6) * 1.4;
                  g.strokeStyle = "#0f172a"; g.lineWidth = 4 * sc;
                  g.beginPath(); g.moveTo(clkX, clkY); g.lineTo(clkX + Math.cos(minA) * cr * 0.65, clkY + Math.sin(minA) * cr * 0.65); g.stroke();
                }

                g.fillStyle = "rgba(15,23,42,0.84)";
                g.fillRect(20, 18, 240, 34);
                g.fillStyle = isCutaway ? "#34d399" : "#38bdf8";
                g.font = "bold 13px monospace";
                g.fillText(isCutaway ? "CUTAWAY: RAIN & WALL CLOCK" : "MAIN SCENE: WRITER DESK", 30, 39);

                if (showHud) {
                  drawNLE(g, w, h, t, 5.0,
                    [[0, 1.6, "#0284c7", "MAIN"], [1.6, 3.4, "#059669", "CUTAWAY (B-ROLL)"], [3.4, 5.0, "#0284c7", "MAIN (+TIME)"]],
                    [[0, 5.0, "#0f766e", "CONTINUOUS ROOM TONE"]],
                    [1.6, 3.4]
                  );
                }
              }
            };
          }
        });
