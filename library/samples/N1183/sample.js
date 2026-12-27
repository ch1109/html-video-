AVSLook.sample("N1183", {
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
                const isReaction = t >= 1.8;
                // Background
                g.fillStyle = isReaction ? "#1f1a18" : "#121b2b";
                g.fillRect(0, 0, w, sh);

                const cx = w * 0.5, cy = sh * 0.52;
                if (!isReaction) {
                  // Shot A: Speaker talking (0..1.8s)
                  g.fillStyle = "#1e3a5f";
                  g.beginPath(); g.arc(cx, cy + 120 * sc, 110 * sc, Math.PI, 0); g.fill();
                  g.fillStyle = "#cbd5e1";
                  g.beginPath(); g.arc(cx, cy - 30 * sc, 64 * sc, 0, Math.PI * 2); g.fill();
                  // Talking mouth animation
                  const talk = Math.abs(Math.sin(t * 16)) * 12 * sc + 3 * sc;
                  g.fillStyle = "#0f172a";
                  g.beginPath(); g.ellipse(cx + 12 * sc, cy - 8 * sc, 14 * sc, talk, 0, 0, Math.PI * 2); g.fill();
                  g.fillStyle = "#0f172a";
                  g.beginPath(); g.arc(cx + 16 * sc, cy - 42 * sc, 5 * sc, 0, Math.PI * 2); g.fill();
                  // Speech waves
                  g.strokeStyle = "#38bdf8"; g.lineWidth = 3 * sc;
                  for (let i = 1; i <= 3; i++) {
                    const r = (24 + i * 18 + (t * 40 % 18)) * sc;
                    g.globalAlpha = 1 - i * 0.25;
                    g.beginPath(); g.arc(cx + 52 * sc, cy - 12 * sc, r, -0.5, 0.5); g.stroke();
                  }
                  g.globalAlpha = 1;
                } else {
                  // Shot B: Listener silent close-up reacting (1.8..5.0s), delayed reaction starts at t=2.3s
                  const reactK = AVSLook.seg(t, 2.3, 3.1, AVSLook.ease.io);
                  g.fillStyle = "#7c2d12";
                  g.beginPath(); g.arc(cx, cy + 145 * sc, 135 * sc, Math.PI, 0); g.fill();
                  g.fillStyle = "#f1d2b6";
                  g.beginPath(); g.arc(cx, cy - 26 * sc, 78 * sc, 0, Math.PI * 2); g.fill();
                  // Eyebrows lift from tense to relieved
                  const browY = AVSLook.lerp(0, -10 * sc, reactK);
                  g.strokeStyle = "#1e293b"; g.lineWidth = 5 * sc; g.lineCap = "round";
                  g.beginPath();
                  g.moveTo(cx - 42 * sc, cy - 52 * sc + browY); g.lineTo(cx - 12 * sc, cy - 55 * sc + browY * 0.4);
                  g.moveTo(cx + 12 * sc, cy - 55 * sc + browY * 0.4); g.lineTo(cx + 42 * sc, cy - 52 * sc + browY);
                  g.stroke();
                  // Eyes
                  g.fillStyle = "#0f172a";
                  g.beginPath(); g.arc(cx - 26 * sc, cy - 35 * sc, 6 * sc, 0, Math.PI * 2); g.fill();
                  g.beginPath(); g.arc(cx + 26 * sc, cy - 35 * sc, 6 * sc, 0, Math.PI * 2); g.fill();
                  // Mouth softens into gentle smile
                  g.strokeStyle = "#7c2d12"; g.lineWidth = 4 * sc;
                  g.beginPath();
                  g.moveTo(cx - 22 * sc, cy + 8 * sc);
                  g.quadraticCurveTo(cx, cy + 8 * sc + reactK * 18 * sc, cx + 22 * sc, cy + 8 * sc);
                  g.stroke();
                }

                // Top shot tag & subtitle bar (off-screen voice continues past cut!)
                g.fillStyle = "rgba(15,23,42,0.82)";
                g.fillRect(20, 18, 220, 34);
                g.fillStyle = isReaction ? "#fb923c" : "#38bdf8";
                g.font = "bold 13px monospace";
                g.fillText(isReaction ? "SHOT B: LISTENER REACTION" : "SHOT A: SPEAKER", 32, 39);

                if (t < 3.6) {
                  g.fillStyle = "rgba(15,23,42,0.75)";
                  g.fillRect(w * 0.18, sh - 54, w * 0.64, 34);
                  g.fillStyle = "#f8fafc";
                  g.font = "15px sans-serif";
                  g.textAlign = "center";
                  g.fillText(t < 1.8 ? "“其实这一次，结果已经出来了……”" : "“……我们全票通过了你的方案。” (画外音)", w * 0.5, sh - 32);
                  g.textAlign = "left";
                }

                if (showHud) {
                  drawNLE(g, w, h, t, 5.0,
                    [[0, 1.8, "#0284c7", "V1 SPEAKER"], [1.8, 5.0, "#ea580c", "V1 REACTION (CLOSE-UP)"]],
                    [[0, 3.6, "#0f766e", "A1"]],
                    [1.8]
                  );
                }
              }
            };
          }
        });
