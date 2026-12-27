AVSLook.sample("N1204", {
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
                const frozen = t >= 1.5 && t < 3.6;
                // Continuous motion timeline pauses at EXACTLY motionT=1.5 during 1.5..3.6s!
                const motionT = t < 1.5 ? t : (t < 3.6 ? 1.5 : t - 2.1);
                const u = AVSLook.clamp(motionT / 2.9, 0, 1);

                g.fillStyle = frozen ? "#231d16" : "#111a29";
                g.fillRect(0, 0, w, sh);
                g.fillStyle = "#1f2937"; g.fillRect(0, sh * 0.76, w, sh * 0.24);

                // Leaping figure along parabolic arc
                const lx = w * (0.14 + u * 0.72);
                const ly = sh * 0.72 - Math.sin(u * Math.PI) * sh * 0.42;
                g.fillStyle = "#38bdf8";
                g.beginPath(); g.arc(lx, ly - 38 * sc, 20 * sc, 0, Math.PI * 2); g.fill();
                g.fillStyle = "#f97316";
                g.fillRect(lx - 18 * sc, ly - 16 * sc, 36 * sc, 52 * sc);

                if (frozen) {
                  // Crisp freeze-frame callout box & annotation line!
                  const pop = AVSLook.seg(t, 1.5, 1.85, AVSLook.ease.out);
                  g.strokeStyle = "#facc15"; g.lineWidth = 3 * sc;
                  g.strokeRect(lx - 48 * sc, ly - 74 * sc, 96 * sc, 128 * sc);
                  g.beginPath();
                  g.moveTo(lx + 48 * sc, ly - 32 * sc);
                  g.lineTo(lx + (48 + 65 * pop) * sc, ly - 68 * sc);
                  g.stroke();
                  if (pop > 0.4) {
                    g.fillStyle = "#facc15";
                    g.fillRect(lx + 112 * sc, ly - 92 * sc, 170 * sc, 48 * sc);
                    g.fillStyle = "#0f172a"; g.font = "bold 15px sans-serif";
                    g.fillText("定格瞬间 · 最高点", lx + 126 * sc, ly - 62 * sc);
                  }
                }

                g.fillStyle = "rgba(15,23,42,0.84)"; g.fillRect(20, 18, 250, 34);
                g.fillStyle = frozen ? "#facc15" : "#38bdf8"; g.font = "bold 13px monospace";
                g.fillText(frozen ? "FREEZE FRAME HOLD (2.1s)" : "LIVE MOTION PLAYBACK", 30, 39);

                if (showHud) {
                  drawNLE(g, w, h, t, 5.0,
                    [[0, 1.5, "#0284c7", "MOTION"], [1.5, 3.6, "#ca8a04", "FREEZE FRAME (0x)"], [3.6, 5.0, "#0284c7", "UNFREEZE"]],
                    [[0, 1.5, "#0f766e", ""], [1.5, 3.6, "#a16207", ""], [3.6, 5.0, "#0f766e", ""]],
                    [1.5, 3.6]
                  );
                }
              }
            };
          }
        });
