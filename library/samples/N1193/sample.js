AVSLook.sample("N1193", {
  duration: 5.0,
  create(ctx) {
    const { root, w, h, params } = ctx;
    const cv = AVSLook.el(root, { width: "100%", height: "100%", display: "block" }, "", "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");
    return {
      seek(t) {
        const sh = h * 0.78;
        const sc = Math.min(w, sh) * 0.0016;
        // Beats at 1.0, 2.0, 3.0, 4.0. Cuts at 1.0 (ON), 2.0 (ON), skip 3.0 (HOLD!), cut at 3.5 (OFF-BEAT REVEAL)!
        const state = t < 1.0 ? 0 : (t < 2.0 ? 1 : (t < 3.5 ? 2 : 3));
        const bgCols = ["#162033", "#1b2b3d", "#241d2e", "#2b1c0a"];
        g.fillStyle = bgCols[state]; g.fillRect(0, 0, w, sh);

        const cx = w * 0.5, cy = sh * 0.48;
        if (state < 3) {
          // Anticipation cards 1, 2, 3 (card 3 holds past 3.0s beat with suspense tension!)
          const inHold = t >= 3.0 && t < 3.5;
          g.strokeStyle = inHold ? "#f43f5e" : "#38bdf8";
          g.lineWidth = 5 * sc;
          g.strokeRect(cx - 120 * sc, cy - 120 * sc, 240 * sc, 240 * sc);
          g.fillStyle = inHold ? "#f43f5e" : "#f8fafc";
          g.font = "bold " + Math.round(78 * sc) + "px monospace";
          g.textAlign = "center";
          g.fillText(inHold ? "..." : String(state + 1), cx, cy + 28 * sc);
          g.font = "15px monospace";
          g.fillStyle = "#cbd5e1";
          g.fillText(inHold ? "BEAT 3 SKIPPED · HOLDING 0.5s" : "ON-BEAT CUT " + (state + 1), cx, cy + 158 * sc);
        } else {
          // 3.5s Off-Beat Delayed Reveal: Golden Starburst Card!
          const dt = t - 3.5;
          const s = 1 + 0.14 * Math.exp(-dt * 9);
          g.save(); g.translate(cx, cy); g.scale(s, s);
          g.fillStyle = "#f59e0b";
          g.fillRect(-140 * sc, -110 * sc, 280 * sc, 220 * sc);
          g.fillStyle = "#0f172a";
          g.font = "bold " + Math.round(52 * sc) + "px sans-serif";
          g.textAlign = "center";
          g.fillText("底牌揭晓", 0, 18 * sc);
          g.restore();
          g.fillStyle = "#fde68a";
          g.font = "15px monospace";
          g.textAlign = "center";
          g.fillText("OFF-BEAT REVEAL AT 3.5s (+0.5s DELAY)", cx, cy + 155 * sc);
        }
        g.textAlign = "left";

        // Bottom Beat Ruler
        const ry = sh, rh = h - sh;
        const pad = Math.max(24, w * 0.05), tw = w - pad * 2;
        g.fillStyle = "#090d16"; g.fillRect(0, ry, w, rh);
        [1.0, 2.0, 3.0, 4.0].forEach((b, idx) => {
          const bx = pad + (b / 5.0) * tw;
          const active = Math.abs(t - b) < 0.14;
          g.fillStyle = idx === 2 ? "#f43f5e" : (active ? "#facc15" : "#475569");
          g.beginPath(); g.arc(bx, ry + rh * 0.52, active ? 10 : 7, 0, Math.PI * 2); g.fill();
          g.fillStyle = "#94a3b8"; g.font = "11px monospace"; g.textAlign = "center";
          g.fillText("B" + (idx + 1), bx, ry + rh * 0.85);
        });
        // Off-beat cut marker at 3.5s
        const offX = pad + (3.5 / 5.0) * tw;
        g.strokeStyle = "#f59e0b"; g.lineWidth = 3;
        g.beginPath(); g.moveTo(offX, ry + 8); g.lineTo(offX, h - 8); g.stroke();
        g.fillStyle = "#f59e0b"; g.fillText("3.5s", offX, ry + 20);
        g.textAlign = "left";
        // Playhead
        const px = pad + (t / 5.0) * tw;
        g.strokeStyle = "#facc15"; g.lineWidth = 2;
        g.beginPath(); g.moveTo(px, ry); g.lineTo(px, h); g.stroke();
      }
    };
  }
});
