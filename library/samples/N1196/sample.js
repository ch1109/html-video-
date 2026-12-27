AVSLook.sample("N1196", {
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
                const synced = t >= 2.6;
                const lookK = AVSLook.seg(t, 2.6, 2.95, AVSLook.ease.out);
                const gap = 6;
                const pw = (w - gap * 3) / 2;
                const ph = (sh - gap * 3) / 2;
                g.fillStyle = "#090d16"; g.fillRect(0, 0, w, sh);

                const cells = [
                  { x: gap, y: gap, bg: "#1b2838", col: "#38bdf8", freq: 5.2, tag: "01 READING" },
                  { x: gap * 2 + pw, y: gap, bg: "#261f2e", col: "#c084fc", freq: 6.8, tag: "02 BREWING" },
                  { x: gap, y: gap * 2 + ph, bg: "#1c2b26", col: "#34d399", freq: 4.5, tag: "03 DRAWING" },
                  { x: gap * 2 + pw, y: gap * 2 + ph, bg: "#2b2118", col: "#fb923c", freq: 7.4, tag: "04 TUNING" }
                ];
                cells.forEach((c) => {
                  g.fillStyle = c.bg; g.fillRect(c.x, c.y, pw, ph);
                  if (synced) {
                    // Unified warm flash glow across all 4 panels at t=2.6s!
                    const glow = 0.25 + 0.12 * Math.sin((t - 2.6) * 4);
                    g.fillStyle = "rgba(251,191,36," + glow.toFixed(2) + ")";
                    g.fillRect(c.x, c.y, pw, ph * 0.35);
                  }
                  const cx = c.x + pw * 0.5, cy = c.y + ph * 0.56;
                  const r = Math.min(pw, ph) * 0.2;
                  // Independent busy hand motion freezes at EXACTLY t=2.6s!
                  const handShift = synced ? 0 : Math.sin(t * c.freq) * r * 0.65;
                  g.fillStyle = c.col;
                  g.beginPath(); g.arc(cx, cy + r * 1.4, r * 1.25, Math.PI, 0); g.fill();
                  g.fillStyle = "#f1d2b6";
                  g.beginPath(); g.arc(cx, cy - lookK * r * 0.25, r * 0.72, 0, Math.PI * 2); g.fill();
                  // Eyes shift upward in unison!
                  g.fillStyle = "#0f172a";
                  const ey = cy - lookK * r * 0.55;
                  g.beginPath(); g.arc(cx - r * 0.24, ey, 3.5, 0, Math.PI * 2); g.fill();
                  g.beginPath(); g.arc(cx + r * 0.24, ey, 3.5, 0, Math.PI * 2); g.fill();
                  // Busy hand dot
                  g.fillStyle = "#fde68a";
                  g.beginPath(); g.arc(cx + handShift, cy + r * 0.95, r * 0.22, 0, Math.PI * 2); g.fill();
                  g.fillStyle = "rgba(248,250,252,0.72)"; g.font = "11px monospace";
                  g.fillText(synced ? c.tag + " · SYNC" : c.tag, c.x + 10, c.y + 20);
                });

                if (showHud) {
                  drawNLE(g, w, h, t, 5.0,
                    [[0, 2.6, "#334155", "4 PANELS INDEPENDENT"], [2.6, 5.0, "#d97706", "ALL 4 SYNC FREEZE + LOOK UP"]],
                    [[0, 2.6, "#475569", ""], [2.6, 5.0, "#0f766e", ""]],
                    [2.6]
                  );
                }
              }
            };
          }
        });
