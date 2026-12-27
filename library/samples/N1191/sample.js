AVSLook.sample("N1191", {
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
                const idx = t < 1.4 ? 0 : (t < 2.7 ? 1 : (t < 3.8 ? 2 : 3));
                const isA = idx % 2 === 0;
                const inOverlap = (t >= 1.15 && t <= 1.45) || (t >= 2.45 && t <= 2.75) || (t >= 3.55 && t <= 3.85);

                g.fillStyle = isA ? "#111f36" : "#2b1518";
                g.fillRect(0, 0, w, sh);

                const cx = isA ? w * 0.36 : w * 0.64;
                g.fillStyle = isA ? "#0284c7" : "#e11d48";
                g.beginPath(); g.arc(cx, sh * 0.88, 120 * sc, Math.PI, 0); g.fill();
                g.fillStyle = "#f1d2b6";
                g.beginPath(); g.arc(cx, sh * 0.44, 62 * sc, 0, Math.PI * 2); g.fill();
                // Rapid animated speech bubble
                const bx = isA ? w * 0.64 : w * 0.36;
                g.fillStyle = inOverlap ? "#facc15" : "rgba(248,250,252,0.9)";
                g.fillRect(bx - 115 * sc, sh * 0.34, 230 * sc, 54 * sc);
                g.fillStyle = "#0f172a";
                g.font = "bold 16px sans-serif";
                g.textAlign = "center";
                const lines = ["“你听我先把话说——”", "“别解释了直接看数据——”", "“数据昨天就改过——”", "“改完怎么不通知！”"];
                g.fillText(lines[idx], bx, sh * 0.34 + 34 * sc);
                g.textAlign = "left";

                g.fillStyle = "rgba(15,23,42,0.84)";
                g.fillRect(20, 18, 260, 34);
                g.fillStyle = inOverlap ? "#facc15" : "#e2e8f0";
                g.font = "bold 13px monospace";
                g.fillText(inOverlap ? "OVERLAP INTERRUPT (0.25s)" : (isA ? "SPEAKER A" : "SPEAKER B"), 30, 39);

                if (showHud) {
                  drawNLE(g, w, h, t, 5.0,
                    [[0, 1.4, "#0284c7", "A"], [1.4, 2.7, "#e11d48", "B"], [2.7, 3.8, "#0284c7", "A"], [3.8, 5.0, "#e11d48", "B"]],
                    [[0, 1.45, "#0369a1", ""], [1.15, 2.75, "#be123c", ""], [2.45, 3.85, "#0369a1", ""], [3.55, 5.0, "#be123c", ""]],
                    [1.4, 2.7, 3.8]
                  );
                }
              }
            };
          }
        });
