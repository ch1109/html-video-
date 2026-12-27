AVSLook.sample("N1206", {
          duration: 4.8,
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
                const cuts = [0.4, 0.8, 1.2, 1.6, 2.0, 2.4, 2.8, 3.2];
                const words = ["快", "准", "稳", "燃", "破", "界", "即", "刻"];
                const bgs = ["#dc2626", "#111827", "#facc15", "#f8fafc", "#2563eb", "#111827", "#ea580c", "#f8fafc"];
                const fgs = ["#ffffff", "#facc15", "#111827", "#111827", "#ffffff", "#38bdf8", "#ffffff", "#dc2626"];

                if (t < 3.2) {
                  const i = Math.min(7, Math.floor(t / 0.4));
                  const localT = t - i * 0.4;
                  const scale = 1 + 0.18 * Math.exp(-localT * 18);
                  g.fillStyle = bgs[i]; g.fillRect(0, 0, w, sh);
                  g.save(); g.translate(w * 0.5, sh * 0.52); g.scale(scale, scale);
                  g.fillStyle = fgs[i];
                  g.font = "900 " + Math.round(Math.min(w, sh) * 0.42) + "px sans-serif";
                  g.textAlign = "center";
                  g.fillText(words[i], 0, Math.round(Math.min(w, sh) * 0.14));
                  g.restore();
                } else {
                  // Calm landing hold (3.2..4.8s)
                  g.fillStyle = "#0f172a"; g.fillRect(0, 0, w, sh);
                  g.fillStyle = "#f8fafc";
                  g.font = "bold " + Math.round(Math.min(w, sh) * 0.13) + "px sans-serif";
                  g.textAlign = "center";
                  g.fillText("全速出发", w * 0.5, sh * 0.54);
                }
                g.textAlign = "left";

                if (showHud) {
                  drawNLE(g, w, h, t, 4.8,
                    [[0, 0.4, "#dc2626", ""], [0.4, 0.8, "#334155", ""], [0.8, 1.2, "#ca8a04", ""], [1.2, 1.6, "#94a3b8", ""], [1.6, 2.0, "#2563eb", ""], [2.0, 2.4, "#334155", ""], [2.4, 2.8, "#ea580c", ""], [2.8, 3.2, "#94a3b8", ""], [3.2, 4.8, "#059669", "FINAL HOLD (1.6s)"]],
                    [[0, 3.2, "#be123c", ""], [3.2, 4.8, "#065f46", ""]],
                    cuts
                  );
                }
              }
            };
          }
        });
