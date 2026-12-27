AVSLook.sample("N1189", {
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
        g.fillStyle = "rgba(255,255,255,0.48)";
        const bars = Math.max(4, Math.floor((x2 - x1) / 5));
        for (let i = 0; i < bars; i++) {
          const bx = x1 + 3 + i * 5; if (bx > x2 - 3) break;
          const amp = (0.28 + 0.62 * Math.abs(Math.sin(i * 1.7 + c[0] * 3))) * (aH - 4);
          g.fillRect(bx, aY + (aH - amp) * 0.5, 2.5, amp);
        }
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
      duration: 5.0,
      seek(t) {
        const showHud = !params || params.showHud !== 0;
        const sh = showHud ? h * 0.83 : h;
        const sc = Math.min(w, sh) * 0.0016;
        const isSceneB = t >= 2.0;
        const hasTail = isSceneB && t < 3.6;

        g.save();
        g.beginPath(); g.rect(0, 0, w, sh); g.clip();

        if (!isSceneB) {
          // Scene A: Warm studio interview
          const bg = g.createLinearGradient(0, 0, w, sh);
          bg.addColorStop(0, "#451a03"); bg.addColorStop(1, "#7c2d12");
          g.fillStyle = bg; g.fillRect(0, 0, w, sh);
          g.fillStyle = "rgba(253,186,116,0.18)";
          g.fillRect(w * 0.12, sh * 0.14, w * 0.24, sh * 0.52);
          g.fillStyle = "#ea580c"; g.beginPath(); g.arc(w * 0.55, sh * 0.94, 150 * sc, Math.PI, 0); g.fill();
          g.fillStyle = "#f1c9a5"; g.beginPath(); g.arc(w * 0.55, sh * 0.44, 62 * sc, 0, Math.PI * 2); g.fill();
          g.fillStyle = "#1e293b";
          g.beginPath(); g.arc(w * 0.53, sh * 0.41, 6 * sc, 0, Math.PI * 2); g.fill();
          const mo = Math.abs(Math.sin(t * 14)) * 8 * sc + 3 * sc;
          g.beginPath(); g.ellipse(w * 0.52, sh * 0.51, 10 * sc, mo, 0, 0, Math.PI * 2); g.fill();
        } else {
          // Scene B: Clear twilight rainy avenue with streetlights & safe-margin vehicles
          const bg = g.createLinearGradient(0, 0, 0, sh);
          bg.addColorStop(0, "#1e3a8a"); bg.addColorStop(0.55, "#1d4ed8");
          bg.addColorStop(0.551, "#1e293b"); bg.addColorStop(1, "#0f172a");
          g.fillStyle = bg; g.fillRect(0, 0, w, sh);
          // Street buildings
          [0.06, 0.24, 0.64, 0.80].forEach((bx, i) => {
            const bw = w * 0.14, bh = sh * (0.28 + (i % 2) * 0.10);
            g.fillStyle = "#0f172a"; g.fillRect(w * bx, sh * 0.55 - bh, bw, bh);
            g.fillStyle = "#fde68a";
            for (let r = 0; r < 3; r++) g.fillRect(w * bx + 16, sh * 0.55 - bh + 18 + r * 36, bw - 32, 16);
          });
          // Wet road reflection stripes & streetlights
          g.fillStyle = "rgba(56,189,248,0.22)";
          g.fillRect(0, sh * 0.66, w, 6);
          g.fillStyle = "rgba(250,204,21,0.75)";
          g.beginPath(); g.arc(w * 0.38, sh * 0.36, 10 * sc, 0, Math.PI * 2); g.fill();
          g.beginPath(); g.arc(w * 0.62, sh * 0.36, 10 * sc, 0, Math.PI * 2); g.fill();
          // Centered wet road vehicle lights (strictly inside viewport)
          const laneX = w * (0.30 + 0.40 * ((t - 2.0) / 3.0));
          g.fillStyle = "#f43f5e";
          g.beginPath(); g.arc(laneX - 18, sh * 0.63, 9 * sc, 0, Math.PI * 2); g.fill();
          g.beginPath(); g.arc(laneX + 18, sh * 0.63, 9 * sc, 0, Math.PI * 2); g.fill();
          // Rain streaks clipped cleanly inside sh
          g.strokeStyle = "rgba(186,230,253,0.42)"; g.lineWidth = 1.6;
          for (let i = 0; i < 32; i++) {
            const rx = 24 + ((i * 73) % (w - 48));
            const ry = ((t * 240 + i * 53) % (sh - 24));
            g.beginPath(); g.moveTo(rx, ry); g.lineTo(rx - 5, ry + 18); g.stroke();
          }
          // Overlay live Scene A voice wave badge when L-cut overhangs
          if (hasTail) {
            const wx = w * 0.5 - 150, wy = sh * 0.16;
            g.fillStyle = "rgba(234,88,12,0.88)";
            g.beginPath(); g.roundRect(wx, wy, 300, 48, 24); g.fill();
            g.fillStyle = "#fff";
            g.font = "bold 14px 'Noto Sans SC', sans-serif";
            g.textAlign = "center"; g.textBaseline = "middle";
            g.fillText("前镜 A 人声尾音仍在继续（L-Cut）", w * 0.5, wy + 24);
            g.textAlign = "left"; g.textBaseline = "alphabetic";
          }
        }
        g.restore();

        g.fillStyle = "rgba(15,23,42,0.88)"; g.fillRect(20, 18, 300, 34);
        g.fillStyle = hasTail ? "#facc15" : (isSceneB ? "#38bdf8" : "#fb923c");
        g.font = "bold 13px monospace";
        g.fillText(t < 2.0 ? "VIDEO A + AUDIO A" : (hasTail ? "VIDEO B + AUDIO A (L-OVERHANG)" : "VIDEO B + AUDIO B"), 30, 39);

        if (showHud) {
          drawNLE(t, 5.0,
            [[0, 2.0, "#ea580c", "V1 SCENE A"], [2.0, 5.0, "#0284c7", "V1 SCENE B"]],
            [[0, 3.6, "#c2410c", "A1 SCENE A (L-TAIL)"], [3.6, 5.0, "#0369a1", "A1 B"]],
            [2.0]
          );
        }
      }
    };
  }
});
