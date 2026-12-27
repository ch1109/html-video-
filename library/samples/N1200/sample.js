AVSLook.sample("N1200", {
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
        g.fillStyle = "rgba(255,255,255,0.45)";
        const bars = Math.max(4, Math.floor((x2 - x1) / 5));
        for (let i = 0; i < bars; i++) {
          const bx = x1 + 3 + i * 5; if (bx > x2 - 3) break;
          const amp = (0.25 + 0.65 * Math.abs(Math.sin(i * 1.7 + c[0] * 3))) * (aH - 4);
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

    function drawDay(sh, scroll) {
      const bg = g.createLinearGradient(0, 0, 0, sh);
      bg.addColorStop(0, "#0ea5e9"); bg.addColorStop(0.62, "#bae6fd");
      bg.addColorStop(0.621, "#e2e8f0"); bg.addColorStop(1, "#94a3b8");
      g.fillStyle = bg; g.fillRect(0, 0, w, sh);
      g.fillStyle = "rgba(254,240,138,0.85)";
      g.beginPath(); g.arc(w * 0.22 - scroll * 0.08, sh * 0.20, 36, 0, Math.PI * 2); g.fill();
      for (let i = -1; i < 6; i++) {
        const bx = i * 260 - (scroll * 0.45) % 260;
        const bh = sh * (0.34 + ((i + 6) % 3) * 0.08);
        g.fillStyle = i % 2 === 0 ? "#cbd5e1" : "#94a3b8";
        g.fillRect(bx, sh * 0.62 - bh, 190, bh);
        g.fillStyle = "#38bdf8";
        for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
          g.fillRect(bx + 22 + c * 52, sh * 0.62 - bh + 24 + r * 44, 34, 28);
        }
      }
      g.fillStyle = "#f59e0b";
      g.fillRect(0, sh * 0.62, w, 6);
    }

    function drawNight(sh, scroll) {
      const bg = g.createLinearGradient(0, 0, 0, sh);
      bg.addColorStop(0, "#0b1120"); bg.addColorStop(0.62, "#1e1b4b");
      bg.addColorStop(0.621, "#0f172a"); bg.addColorStop(1, "#020617");
      g.fillStyle = bg; g.fillRect(0, 0, w, sh);
      g.fillStyle = "rgba(248,250,252,0.8)";
      g.beginPath(); g.arc(w * 0.78 - scroll * 0.06, sh * 0.20, 26, 0, Math.PI * 2); g.fill();
      for (let i = -1; i < 6; i++) {
        const bx = i * 260 - (scroll * 0.45) % 260;
        const bh = sh * (0.36 + ((i + 6) % 3) * 0.07);
        g.fillStyle = i % 2 === 0 ? "#1e293b" : "#111827";
        g.fillRect(bx, sh * 0.62 - bh, 190, bh);
        for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
          g.fillStyle = (i + r + c) % 2 === 0 ? "#fbbf24" : "#f472b6";
          g.fillRect(bx + 22 + c * 52, sh * 0.62 - bh + 24 + r * 44, 34, 28);
        }
      }
      g.fillStyle = "#ec4899";
      g.fillRect(0, sh * 0.62, w, 6);
    }

    return {
      duration: 5.0,
      seek(t) {
        const showHud = !params || params.showHud !== 0;
        const sh = showHud ? h * 0.83 : h;
        const scroll = t * w * 0.40;
        // Foreground pillar wipes left-to-right across screen; seam sits behind pillar center!
        const pillarW = w * 0.26;
        const pillarX = w * 0.5 + (2.5 - t) * w * 1.15;

        g.save();
        g.beginPath();
        g.rect(0, 0, Math.max(0, Math.min(w, pillarX)), sh);
        g.clip();
        drawNight(sh, scroll);
        g.restore();

        g.save();
        g.beginPath();
        g.rect(Math.max(0, Math.min(w, pillarX)), 0, w - Math.max(0, Math.min(w, pillarX)), sh);
        g.clip();
        drawDay(sh, scroll);
        g.restore();

        // Foreground architectural stone column with bevel highlights
        const colLeft = pillarX - pillarW * 0.5;
        const cg = g.createLinearGradient(colLeft, 0, colLeft + pillarW, 0);
        cg.addColorStop(0, "#0f172a");
        cg.addColorStop(0.28, "#334155");
        cg.addColorStop(0.55, "#1e293b");
        cg.addColorStop(1, "#020617");
        g.fillStyle = cg;
        g.fillRect(colLeft, 0, pillarW, sh);
        g.strokeStyle = "#f43f5e";
        g.setLineDash([8, 6]);
        g.lineWidth = 2;
        g.beginPath(); g.moveTo(pillarX, 0); g.lineTo(pillarX, sh); g.stroke();
        g.setLineDash([]);

        g.fillStyle = "rgba(15,23,42,0.88)";
        g.fillRect(20, 18, 360, 34);
        g.fillStyle = "#f8fafc";
        g.font = "bold 13px monospace";
        g.fillText("OCCLUSION WIPE · 隐形遮挡接缝（左夜右昼）", 30, 39);

        if (showHud) {
          drawNLE(t, 5.0,
            [[0, 2.5, "#0284c7", "TAKE 1 (DAY)"], [2.5, 5.0, "#be185d", "TAKE 2 (NIGHT)"]],
            [[0, 5.0, "#0f766e", "CROSSFADED AMBIENCE"]],
            [2.5]
          );
        }
      }
    };
  }
});
