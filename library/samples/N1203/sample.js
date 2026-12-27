AVSLook.sample("N1203", {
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
                const cuts = [1.4, 2.4, 3.1, 3.6, 3.95, 4.2];
                const durs = ["1.40s", "1.00s", "0.70s", "0.50s", "0.35s", "0.25s", "1.00s HOLD"];
                let idx = 0;
                for (let i = 0; i < cuts.length; i++) if (t >= cuts[i]) idx = i + 1;

                const isRelease = idx === 6;
                g.fillStyle = isRelease ? "#0f241f" : "#141824";
                g.fillRect(0, 0, w, sh);

                const cx = w * 0.5, cy = sh * 0.48;
                if (!isRelease) {
                  const cols = ["#38bdf8", "#60a5fa", "#818cf8", "#f59e0b", "#fb7185", "#ef4444"];
                  const lbl = "SHOT " + (idx + 1) + " · " + durs[idx];
                  const fSize = Math.round((32 + idx * 5) * sc);
                  g.font = "bold " + fSize + "px monospace";
                  const textW = g.measureText(lbl).width;
                  const fw = Math.max(textW + 84 * sc, (340 + idx * 36) * sc);
                  const fh = Math.max(fSize + 86 * sc, (165 + idx * 14) * sc);
                  g.fillStyle = "rgba(30,41,59,0.45)";
                  g.fillRect(cx - fw * 0.5, cy - fh * 0.5, fw, fh);
                  g.strokeStyle = cols[idx];
                  g.lineWidth = (5 + idx * 1.5) * sc;
                  g.strokeRect(cx - fw * 0.5, cy - fh * 0.5, fw, fh);
                  g.fillStyle = cols[idx];
                  g.textAlign = "center";
                  g.textBaseline = "middle";
                  g.fillText(lbl, cx, cy);
                  g.textBaseline = "alphabetic";
                } else {
                  // Calm wide release hold
                  g.fillStyle = "#34d399";
                  g.font = "bold " + Math.round(46 * sc) + "px sans-serif";
                  g.textAlign = "center";
                  g.fillText("节奏释放 · 稳停", cx, cy + 14 * sc);
                }
                g.textAlign = "left";

                if (showHud) {
                  drawNLE(g, w, h, t, 5.2,
                    [[0, 1.4, "#0284c7", "1.4s"], [1.4, 2.4, "#2563eb", "1.0s"], [2.4, 3.1, "#4f46e5", ".7s"], [3.1, 3.6, "#d97706", ".5s"], [3.6, 3.95, "#e11d48", ""], [3.95, 4.2, "#dc2626", ""], [4.2, 5.2, "#059669", "HOLD"]],
                    [[0, 4.2, "#991b1b", ""], [4.2, 5.2, "#065f46", ""]],
                    cuts
                  );
                }
              }
            };
          }
        });
