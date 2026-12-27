AVSLook.sample("N1068", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const fixAmt = AVSLook.ease.io(AVSLook.seg(p, 0.35, 0.70));

      // Full-bleed background visual (allowed to touch edges)
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, "#1E293B");
      grad.addColorStop(1, "#0F172A");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Decorative diagonal full-bleed background grid
      ctx.strokeStyle = "rgba(148,163,184,0.12)";
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 48) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      }

      // 90% Action-safe & 80% Title-safe boxes
      const actX = Math.round(w * 0.05), actY = Math.round(h * 0.05), actW = w - actX * 2, actH = h - actY * 2;
      const titX = Math.round(w * 0.10), titY = Math.round(h * 0.10), titW = w - titX * 2, titH = h - titY * 2;

      // Danger bleed zone tint
      ctx.fillStyle = "rgba(239,68,68,0.12)";
      ctx.fillRect(0, 0, w, actY);
      ctx.fillRect(0, h - actY, w, actY);
      ctx.fillRect(0, actY, actX, actH);
      ctx.fillRect(w - actX, actY, actX, actH);

      // Social UI exclusion zones on 9:16 portrait
      const botGuardH = wide ? Math.round(h * 0.10) : Math.round(h * 0.22);
      const rightGuardW = wide ? Math.round(w * 0.10) : Math.round(w * 0.16);
      if (!wide) {
        ctx.fillStyle = "rgba(245,158,11,0.18)";
        ctx.fillRect(0, h - botGuardH, w, botGuardH);
        ctx.fillRect(w - rightGuardW, h * 0.38, rightGuardW, h * 0.40);
      }

      // Action-safe stroke (90%)
      ctx.save();
      ctx.strokeStyle = "#F59E0B";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([7, 5]);
      ctx.strokeRect(actX, actY, actW, actH);

      // Title-safe stroke (80%)
      ctx.strokeStyle = "#22C55E";
      ctx.lineWidth = 2;
      ctx.setLineDash([]);
      ctx.strokeRect(titX, titY, titW, titH);
      ctx.restore();

      const fs = Math.max(11, Math.round(Math.min(w, h) * 0.023));
      ctx.fillStyle = "#F59E0B";
      ctx.font = `700 ${Math.round(fs * 0.8)}px monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("ACTION SAFE 90%", actX + 6, actY + 4);

      ctx.fillStyle = "#22C55E";
      ctx.fillText("TITLE SAFE 80%", titX + 6, titY + 4);

      // Corner bug logo animating from clipped corner -> inside title-safe
      const bugX = AVSLook.lerp(w - 64, titX + titW - 84, fixAmt);
      const bugY = AVSLook.lerp(12, titY + 12, fixAmt);
      ctx.fillStyle = fixAmt > 0.5 ? "#22C55E" : "#EF4444";
      ctx.fillRect(bugX, bugY, 72, 26);
      ctx.fillStyle = "#0F172A";
      ctx.font = "800 11px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("LOGO", bugX + 36, bugY + 13);

      // Main headline safely centered
      ctx.fillStyle = "#F8FAFC";
      ctx.font = `800 ${Math.round(fs * 1.45)}px "PingFang SC", sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText("标题与字幕严守安全内框", w / 2, h * 0.46);

      // Subtitle bar animating from bottom clipped zone -> safe lifted baseline
      const subY = AVSLook.lerp(h - 24, h - botGuardH - 28, fixAmt);
      const subW = Math.round(titW * 0.84);
      ctx.fillStyle = fixAmt > 0.5 ? "rgba(15,23,42,0.88)" : "rgba(185,28,28,0.85)";
      ctx.fillRect((w - subW) / 2, subY - 18, subW, 36);
      ctx.strokeStyle = fixAmt > 0.5 ? "#22C55E" : "#EF4444";
      ctx.lineWidth = 1.5;
      ctx.strokeRect((w - subW) / 2, subY - 18, subW, 36);
      ctx.fillStyle = "#FFFFFF";
      ctx.font = `700 ${Math.round(fs * 0.88)}px "PingFang SC", sans-serif`;
      ctx.fillText(fixAmt > 0.5 ? "安全抬升字幕：全终端完整可见" : "越界警告：将被底栏遮挡", w / 2, subY);
    }

    draw(0);
    return { seek: draw };
  }
});
