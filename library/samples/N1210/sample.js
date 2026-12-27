AVSLook.sample("N1210", {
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
                // Clean beige backdrop
                g.fillStyle = "#f5f1e8"; g.fillRect(0, 0, w, sh);

                const isClear = (t >= 1.6 && t < 1.8) || (t >= 3.4 && t < 3.6);
                const idx = t < 1.6 ? 0 : (t < 3.4 ? 1 : 2);
                const cards = [
                  { col: "#0284c7", title: "一查设备电量", shape: "battery" },
                  { col: "#d97706", title: "二看户外天气", shape: "sun" },
                  { col: "#059669", title: "三备备用存储", shape: "card" }
                ];

                // Top-right 3 progress dots (fixed layout anchor)
                for (let d = 0; d < 3; d++) {
                  g.fillStyle = (!isClear && d === idx) ? "#1e293b" : "#cbd5e1";
                  g.beginPath(); g.arc(w - 92 + d * 24, 34, 6, 0, Math.PI * 2); g.fill();
                }

                if (!isClear) {
                  const c = cards[idx];
                  const cx = w * 0.5, cy = sh * 0.44;
                  g.fillStyle = c.col;
                  if (c.shape === "battery") {
                    g.fillRect(cx - 56 * sc, cy - 32 * sc, 106 * sc, 64 * sc);
                    g.fillRect(cx + 50 * sc, cy - 14 * sc, 12 * sc, 28 * sc);
                  } else if (c.shape === "sun") {
                    g.beginPath(); g.arc(cx, cy, 42 * sc, 0, Math.PI * 2); g.fill();
                  } else {
                    g.fillRect(cx - 42 * sc, cy - 52 * sc, 84 * sc, 104 * sc);
                  }
                  g.fillStyle = "#1e293b";
                  g.font = "bold " + Math.round(36 * sc) + "px sans-serif";
                  g.textAlign = "center";
                  g.fillText(c.title, cx, sh * 0.72);
                  g.textAlign = "left";
                } else {
                  g.fillStyle = "#94a3b8"; g.font = "13px monospace"; g.textAlign = "center";
                  g.fillText("CLEAR BEAT (0.2s)", w * 0.5, sh * 0.5);
                  g.textAlign = "left";
                }

                if (showHud) {
                  drawNLE(g, w, h, t, 5.2,
                    [[0, 1.6, "#0284c7", "IDEA 1"], [1.8, 3.4, "#d97706", "IDEA 2"], [3.6, 5.2, "#059669", "IDEA 3"]],
                    [[0, 5.2, "#475569", "0.2s CLEAR GAPS BETWEEN CARDS"]],
                    [1.6, 1.8, 3.4, 3.6]
                  );
                }
              }
            };
          }
        });
