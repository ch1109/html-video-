AVSLook.sample("N1187", {
  duration: 5.0,
  create(ctx) {
    const { root, w, h, params } = ctx;
    const cv = AVSLook.el(root, { width: "100%", height: "100%", display: "block" }, null, "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");

    function drawNLE(t, dur, vClips, aClips, cuts) {
      const th = Math.max(82, h * 0.17);
      const ty = h - th;
      const pad = Math.max(16, w * 0.03);
      const tw = w - pad * 2;
      g.fillStyle = "rgba(9,13,22,0.94)"; g.fillRect(0, ty, w, th);
      g.strokeStyle = "rgba(148,163,184,0.28)"; g.lineWidth = 1;
      g.beginPath(); g.moveTo(0, ty); g.lineTo(w, ty); g.stroke();
      const vY = ty + th * 0.22, vH = th * 0.26;
      const aY = ty + th * 0.56, aH = th * 0.28;
      vClips.forEach((c) => {
        const x1 = pad + (c[0] / dur) * tw, x2 = pad + (c[1] / dur) * tw;
        g.fillStyle = c[2]; g.fillRect(x1 + 1, vY, Math.max(2, x2 - x1 - 2), vH);
        g.fillStyle = "#f8fafc"; g.font = "11px monospace";
        if (x2 - x1 > 40) g.fillText(c[3], x1 + 6, vY + vH * 0.68);
      });
      aClips.forEach((c) => {
        const x1 = pad + (c[0] / dur) * tw, x2 = pad + (c[1] / dur) * tw;
        g.fillStyle = c[2]; g.fillRect(x1 + 1, aY, Math.max(2, x2 - x1 - 2), aH);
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

    function drawPortraitBust(px, eyeY, sh, sc, dir, coatCol, hairCol, rimCol) {
      g.save();
      g.translate(px, eyeY);
      g.scale(dir, 1);
      // Shoulders / jacket
      g.fillStyle = coatCol;
      g.beginPath();
      g.moveTo(-105 * sc, sh - eyeY);
      g.quadraticCurveTo(-96 * sc, 96 * sc, -26 * sc, 82 * sc);
      g.lineTo(26 * sc, 82 * sc);
      g.quadraticCurveTo(96 * sc, 96 * sc, 105 * sc, sh - eyeY);
      g.closePath(); g.fill();
      // Neck
      g.fillStyle = "#d9b595";
      g.fillRect(-18 * sc, 48 * sc, 36 * sc, 42 * sc);
      // Profile head facing +X (right)
      g.fillStyle = "#f0cfb2";
      g.beginPath();
      g.ellipse(-4 * sc, 4 * sc, 44 * sc, 54 * sc, 0, 0, Math.PI * 2);
      g.fill();
      // Subtle nose bridge facing +X
      g.beginPath();
      g.moveTo(34 * sc, -8 * sc); g.lineTo(48 * sc, 10 * sc); g.lineTo(35 * sc, 18 * sc);
      g.closePath(); g.fill();
      // Hair cap
      g.fillStyle = hairCol;
      g.beginPath();
      g.arc(-10 * sc, -10 * sc, 46 * sc, Math.PI * 0.62, Math.PI * 1.92);
      g.quadraticCurveTo(18 * sc, -30 * sc, -36 * sc, 20 * sc);
      g.closePath(); g.fill();
      // Clean small eye + brow
      g.fillStyle = "#0f172a";
      g.beginPath(); g.arc(20 * sc, -4 * sc, 4.2 * sc, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "#334155"; g.lineWidth = 2.6 * sc;
      g.beginPath(); g.moveTo(12 * sc, -15 * sc); g.lineTo(28 * sc, -13 * sc); g.stroke();
      // Rim light along facing edge
      g.strokeStyle = rimCol; g.lineWidth = 2.5 * sc;
      g.beginPath(); g.arc(-4 * sc, 4 * sc, 45 * sc, -0.7, 0.7); g.stroke();
      g.restore();
    }

    return {
      duration: 5.0,
      seek(t) {
        const showHud = !params || params.showHud !== 0;
        const sh = showHud ? h * 0.83 : h;
        const sc = Math.min(w, sh) * 0.0017;
        const segIdx = t < 1.5 ? 0 : (t < 2.8 ? 1 : (t < 3.9 ? 2 : 3));
        const isA = segIdx % 2 === 0;
        const eyeY = sh * 0.42;

        // Distinct warm vs cool cafe backdrop with window blinds
        const bg = g.createLinearGradient(0, 0, 0, sh);
        if (isA) { bg.addColorStop(0, "#1e3a5f"); bg.addColorStop(1, "#0f172a"); }
        else { bg.addColorStop(0, "#431407"); bg.addColorStop(1, "#1c1917"); }
        g.fillStyle = bg; g.fillRect(0, 0, w, sh);
        g.fillStyle = isA ? "rgba(186,230,253,0.12)" : "rgba(254,215,170,0.12)";
        g.fillRect(isA ? w * 0.08 : w * 0.62, sh * 0.14, w * 0.28, sh * 0.46);

        // Matched eyeline reference rule across both shots
        g.strokeStyle = "rgba(250,204,21,0.38)";
        g.setLineDash([7, 6]); g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(0, eyeY); g.lineTo(w, eyeY); g.stroke();
        g.setLineDash([]);

        // Active speaker with clear facing direction
        drawPortraitBust(
          isA ? w * 0.34 : w * 0.66, eyeY, sh, sc, isA ? 1 : -1,
          isA ? "#0284c7" : "#ea580c",
          isA ? "#1e293b" : "#3f2718",
          isA ? "#7dd3fc" : "#fdba74"
        );

        // Opposite-side blurred foreground OTS shoulder framing
        const ox = isA ? w * 0.87 : w * 0.13;
        g.fillStyle = isA ? "rgba(28,25,23,0.92)" : "rgba(15,23,42,0.92)";
        g.beginPath(); g.arc(ox, sh, 165 * sc, Math.PI, 0); g.fill();
        g.beginPath(); g.arc(ox, sh - 185 * sc, 68 * sc, 0, Math.PI * 2); g.fill();

        // Sightline arrow badge
        g.fillStyle = "rgba(15,23,42,0.88)"; g.fillRect(20, 18, 260, 34);
        g.fillStyle = isA ? "#38bdf8" : "#fb923c";
        g.font = "bold 13px monospace";
        g.fillText(isA ? "SHOT A · 甲左看右 →" : "SHOT B · ← 乙右看左", 30, 39);

        if (showHud) {
          drawNLE(t, 5.0,
            [[0, 1.5, "#0284c7", "A"], [1.5, 2.8, "#ea580c", "B"], [2.8, 3.9, "#0284c7", "A"], [3.9, 5.0, "#ea580c", "B"]],
            [[0, 1.5, "#0369a1", ""], [1.5, 2.8, "#c2410c", ""], [2.8, 3.9, "#0369a1", ""], [3.9, 5.0, "#c2410c", ""]],
            [1.5, 2.8, 3.9]
          );
        }
      }
    };
  }
});
