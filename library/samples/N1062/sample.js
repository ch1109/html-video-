AVSLook.sample("N1062", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    const states = [
      { key: "SUCCESS", title: "提交成功 · 已同步云端", bg: "#ECFDF5", fg: "#166534", bar: "#15803D", grayBg: "#F1F1F1", grayFg: "#2E2E2E", icon: "check", ratio: "7.4:1" },
      { key: "WARNING", title: "容量预警 · 剩余不足 10%", bg: "#FFFBEB", fg: "#92400E", bar: "#D97706", grayBg: "#F4F4F4", grayFg: "#3A3A3A", icon: "tri", ratio: "6.9:1" },
      { key: "ERROR",   title: "校验失败 · 账号格式错误", bg: "#FEF2F2", fg: "#991B1B", bar: "#DC2626", grayBg: "#EFEFEF", grayFg: "#262626", icon: "cross", ratio: "7.8:1" },
      { key: "INFO",    title: "系统提示 · 新版本已就绪", bg: "#EFF6FF", fg: "#1E40AF", bar: "#2563EB", grayBg: "#F0F0F0", grayFg: "#2B2B2B", icon: "info", ratio: "8.1:1" }
    ];

    function drawIcon(cx, cy, r, type, color) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 2.5;
      if (type === "check") {
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx - r * 0.45, cy); ctx.lineTo(cx - r * 0.1, cy + r * 0.38); ctx.lineTo(cx + r * 0.5, cy - r * 0.36); ctx.stroke();
      } else if (type === "tri") {
        ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy + r * 0.82); ctx.lineTo(cx - r, cy + r * 0.82); ctx.closePath(); ctx.stroke();
        ctx.fillRect(cx - 1.5, cy - r * 0.35, 3, r * 0.65);
        ctx.fillRect(cx - 1.5, cy + r * 0.42, 3, 3);
      } else if (type === "cross") {
        ctx.strokeRect(cx - r * 0.85, cy - r * 0.85, r * 1.7, r * 1.7);
        ctx.beginPath();
        ctx.moveTo(cx - r * 0.42, cy - r * 0.42); ctx.lineTo(cx + r * 0.42, cy + r * 0.42);
        ctx.moveTo(cx + r * 0.42, cy - r * 0.42); ctx.lineTo(cx - r * 0.42, cy + r * 0.42);
        ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
        ctx.fillRect(cx - 1.5, cy - r * 0.45, 3, 3);
        ctx.fillRect(cx - 1.5, cy - r * 0.1, 3, r * 0.58);
      }
      ctx.restore();
    }

    function renderPass(grayscale) {
      ctx.fillStyle = grayscale ? "#E8E8E8" : "#F8FAFC";
      ctx.fillRect(0, 0, w, h);

      const padX = Math.round(w * 0.06);
      const topY = Math.round(h * 0.14);
      const gap = Math.round(h * 0.032);
      const rowH = Math.round((h * 0.74 - gap * 3) / 4);
      const fs = Math.max(12, Math.round(Math.min(w, h) * 0.026));

      ctx.fillStyle = "#1E293B";
      ctx.font = `800 ${fs}px "PingFang SC", sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(grayscale ? "灰度模拟 · 形状与文字仍清晰" : "无障碍语义状态色 · 双重编码", padX, Math.round(h * 0.05));

      states.forEach((s, i) => {
        const ry = topY + i * (rowH + gap);
        const rw = w - padX * 2;
        ctx.fillStyle = grayscale ? s.grayBg : s.bg;
        ctx.fillRect(padX, ry, rw, rowH);
        ctx.strokeStyle = grayscale ? "#A3A3A3" : s.bar;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(padX, ry, rw, rowH);
        ctx.fillStyle = grayscale ? s.grayFg : s.bar;
        ctx.fillRect(padX, ry, 7, rowH);

        const iconR = Math.min(rowH * 0.28, 16);
        drawIcon(padX + 34, ry + rowH / 2, iconR, s.icon, grayscale ? s.grayFg : s.fg);

        ctx.fillStyle = grayscale ? s.grayFg : s.fg;
        ctx.font = `800 ${Math.round(fs * 0.92)}px "PingFang SC", sans-serif`;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(s.title, padX + 64, ry + rowH * 0.42);

        ctx.font = `700 ${Math.max(10, Math.round(fs * 0.68))}px monospace`;
        ctx.fillText(`${s.key}  ·  CONTRAST ${s.ratio} (WCAG AA)`, padX + 64, ry + rowH * 0.72);
      });
    }

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      // Wipe from right to left to show grayscale legibility, then settle at 50% split
      const splitRatio = 1 - 0.55 * AVSLook.ease.io(AVSLook.seg(p, 0.20, 0.55)) + 0.08 * Math.sin(p * Math.PI * 2);
      const splitX = Math.round(w * AVSLook.clamp(splitRatio, 0.35, 0.95));

      renderPass(false);

      ctx.save();
      ctx.beginPath();
      ctx.rect(splitX, 0, w - splitX, h);
      ctx.clip();
      renderPass(true);
      ctx.restore();

      // Divider handle
      ctx.fillStyle = "#0F172A";
      ctx.fillRect(splitX - 1.5, 0, 3, h);
      ctx.fillStyle = "#0F172A";
      ctx.fillRect(splitX - 42, Math.round(h * 0.91), 84, 24);
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "700 11px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("COLOR | GRAY", splitX, Math.round(h * 0.91) + 12);
    }

    draw(0);
    return { seek: draw };
  }
});
