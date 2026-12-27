AVSLook.sample("N1211", {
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
                const chunks = [
                  { s: 0.0, e: 1.5, tag: "CHUNK 1 · 条件 (1.5s)", text: "在光线充足时", col: "#38bdf8" },
                  { s: 1.5, e: 3.1, tag: "CHUNK 2 · 动作 (1.6s)", text: "调低两档快门", col: "#f59e0b" },
                  { s: 3.1, e: 5.0, tag: "CHUNK 3 · 结论 (1.9s)", text: "细节依然清晰可读", col: "#34d399" }
                ];
                const idx = t < 1.5 ? 0 : (t < 3.1 ? 1 : 2);
                const c = chunks[idx];

                g.fillStyle = "#111827"; g.fillRect(0, 0, w, sh);

                // Top full sentence semantic bracket map
                g.font = "14px sans-serif"; g.textAlign = "center";
                chunks.forEach((ck, i) => {
                  const bx = w * (0.24 + i * 0.26);
                  g.fillStyle = i === idx ? ck.col : "rgba(148,163,184,0.38)";
                  g.fillText(ck.text, bx, 46);
                  if (i === idx) g.fillRect(bx - 52, 54, 104, 3);
                });

                // Main single-chunk centered display
                g.fillStyle = c.col;
                g.font = "bold " + Math.round(48 * sc) + "px sans-serif";
                g.fillText(c.text, w * 0.5, sh * 0.52);

                // Reading dwell progress bar under current semantic chunk
                const prog = AVSLook.clamp((t - c.s) / (c.e - c.s), 0, 1);
                const bw = Math.min(w * 0.5, 360);
                g.fillStyle = "rgba(148,163,184,0.22)";
                g.fillRect(w * 0.5 - bw * 0.5, sh * 0.64, bw, 6);
                g.fillStyle = c.col;
                g.fillRect(w * 0.5 - bw * 0.5, sh * 0.64, bw * (1 - prog), 6);
                g.fillStyle = "#94a3b8"; g.font = "13px monospace";
                g.fillText(c.tag, w * 0.5, sh * 0.72);
                g.textAlign = "left";

                if (showHud) {
                  drawNLE(g, w, h, t, 5.0,
                    [[0, 1.5, "#0284c7", "条件 1.5s"], [1.5, 3.1, "#d97706", "动作 1.6s"], [3.1, 5.0, "#059669", "结论 1.9s"]],
                    [[0, 5.0, "#334155", "SEMANTIC BOUNDARY CUTS"]],
                    [1.5, 3.1]
                  );
                }
              }
            };
          }
        });
