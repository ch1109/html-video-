AVSLook.sample("N1207", {
          duration: 5.4,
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
                const cuts = [0.6, 1.2, 1.8, 2.4];
                const isHold = t >= 2.4;
                const cx = w * 0.5, cy = sh * 0.5;

                if (!isHold) {
                  const i = Math.min(3, Math.floor(t / 0.6));
                  const bgs = ["#231a15", "#1c2430", "#261f18", "#2b1616"];
                  const labels = ["01 揉泥 (0.6s)", "02 拉坯 (0.6s)", "03 上釉 (0.6s)", "04 窑火 (0.6s)"];
                  const cols = ["#d97706", "#38bdf8", "#a78bfa", "#ef4444"];
                  g.fillStyle = bgs[i]; g.fillRect(0, 0, w, sh);
                  g.strokeStyle = cols[i]; g.lineWidth = 8 * sc;
                  g.beginPath(); g.arc(cx, cy, (70 + (t % 0.6) * 65) * sc, 0, Math.PI * 2); g.stroke();
                  g.fillStyle = "#f8fafc"; g.font = "bold " + Math.round(36 * sc) + "px sans-serif"; g.textAlign = "center";
                  g.fillText(labels[i], cx, cy + 12 * sc);
                } else {
                  // 3.0s Serene Long Take Hold on finished celadon vessel!
                  g.fillStyle = "#121a19"; g.fillRect(0, 0, w, sh);
                  g.fillStyle = "#1f2b29"; g.fillRect(0, sh * 0.72, w, sh * 0.28);
                  // Soft warm rim light
                  const rg = g.createRadialGradient(cx, cy, 12, cx, cy, 180 * sc);
                  rg.addColorStop(0, "rgba(110,231,183,0.18)"); rg.addColorStop(1, "rgba(110,231,183,0)");
                  g.fillStyle = rg; g.fillRect(0, 0, w, sh);
                  // Calm ceramic bowl (completely still!)
                  g.fillStyle = "#5eead4";
                  g.beginPath(); g.arc(cx, sh * 0.54, 96 * sc, 0, Math.PI); g.fill();
                  g.fillStyle = "#99f6e4";
                  g.beginPath(); g.ellipse(cx, sh * 0.54, 96 * sc, 20 * sc, 0, 0, Math.PI * 2); g.fill();
                  g.fillStyle = "#a7f3d0"; g.font = "15px monospace"; g.textAlign = "center";
                  g.fillText("LONG TAKE HOLD · " + (t - 2.4).toFixed(1) + "s / 3.0s  (NO CUTS)", cx, sh * 0.85);
                }
                g.textAlign = "left";

                if (showHud) {
                  drawNLE(g, w, h, t, 5.4,
                    [[0, 0.6, "#d97706", ""], [0.6, 1.2, "#0284c7", ""], [1.2, 1.8, "#7c3aed", ""], [1.8, 2.4, "#dc2626", ""], [2.4, 5.4, "#0d9488", "SERENE LONG HOLD (3.0s = 5x)"]],
                    [[0, 2.4, "#991b1b", ""], [2.4, 5.4, "#115e59", ""]],
                    cuts
                  );
                }
              }
            };
          }
        });
