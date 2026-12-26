/* E125 拖放吸附演示样片：温润纸面工作室底色，左侧待归类卡片、右侧合法槽位与错区槽位。
 * 每一帧完全由 seek(t) 决定，预览与导出像素一致。
 */
AVSLook.sample("E125", {
  duration: 4.8,
  create({ root, w, h, params: p, tall }) {
    const { el, clamp } = AVSLook;
    root.style.background = p.paper || "#F4F1EA";
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    const g = cv.getContext("2d");
    cv.width = w;
    cv.height = h;
    const minSide = Math.min(w, h);
    const cardW = tall ? w * 0.56 : Math.min(w * 0.25, 420);
    const cardH = Math.round(cardW * 0.42);
    const slotW = cardW + 32;
    const slotH = cardH + 30;
    const start = tall ? { x: w * 0.5, y: h * 0.26 } : { x: w * 0.26, y: h * 0.54 };
    const okZone = tall ? { x: w * 0.5, y: h * 0.54 } : { x: w * 0.72, y: h * 0.39 };
    const badZone = tall ? { x: w * 0.5, y: h * 0.77 } : { x: w * 0.72, y: h * 0.69 };
    const fx = AVSLook.effects.E125.create({ start, okZone, badZone, snapRadius: p.snap || 55 });
    const accent = p.accent || "#2563EB";
    const warn = "#DC2626";
    const okCol = "#0F766E";
    const ink = "#18181B";
    const muted = "#52525B";
    const fontBig = Math.round(minSide * 0.044);
    const fontMid = Math.round(minSide * 0.030);
    const fontSm = Math.round(minSide * 0.020);

    function rrect(x, y, rw, rh, r) {
      g.beginPath();
      g.roundRect(x, y, rw, rh, r);
    }

    function drawSlot(pos, label, sub, hot, color, dashed, done) {
      const sx = pos.x - slotW / 2, sy = pos.y - slotH / 2;
      g.save();
      rrect(sx, sy, slotW, slotH, 18);
      g.fillStyle = hot > 0.05 ? `${color}14` : done > 0.05 ? `${okCol}12` : "#FFFFFFAA";
      g.fill();
      g.lineWidth = hot > 0.05 ? 3.5 : 2;
      if (dashed) g.setLineDash([12, 8]);
      g.strokeStyle = hot > 0.05 ? color : done > 0.05 ? okCol : "#CBD5E1";
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = hot > 0.05 ? color : muted;
      g.font = `900 ${fontMid}px "Noto Sans SC"`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(label, pos.x, pos.y - (done > 0.5 ? fontSm * 0.25 : 0));
      g.font = `400 ${fontSm}px "Noto Sans SC"`;
      g.fillStyle = hot > 0.05 ? color : "#71717A";
      g.fillText(sub, pos.x, sy + slotH + fontSm * 1.15);
      g.restore();
    }

    function drawArrow(t) {
      g.save();
      g.strokeStyle = "#CBD5E1";
      g.lineWidth = 2.5;
      g.setLineDash([6, 8]);
      g.beginPath();
      g.moveTo(start.x, start.y);
      g.quadraticCurveTo((start.x + okZone.x) / 2, Math.min(start.y, okZone.y) - 46, okZone.x, okZone.y);
      g.stroke();
      g.setLineDash([]);
      g.restore();
    }

    return {
      seek(t) {
        const s = fx.sample(t);
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, w, h);
        // 细密建筑参考格
        g.save();
        g.strokeStyle = "rgba(24,24,27,0.045)";
        g.lineWidth = 1;
        const step = Math.round(minSide / 14);
        for (let gx = step; gx < w; gx += step) { g.beginPath(); g.moveTo(gx, 0); g.lineTo(gx, h); g.stroke(); }
        for (let gy = step; gy < h; gy += step) { g.beginPath(); g.moveTo(0, gy); g.lineTo(w, gy); g.stroke(); }
        g.restore();

        // 顶部状态条
        g.save();
        g.fillStyle = ink;
        g.font = `900 ${fontBig}px "Noto Sans SC"`;
        g.textAlign = "left";
        g.textBaseline = "middle";
        const padX = Math.round(w * 0.06);
        const topY = Math.round(h * (tall ? 0.08 : 0.12));
        g.fillText("拖放吸附 · 状态预览", padX, topY);
        const chipCol = s.state === "error" ? warn : s.state === "dropped" ? okCol : s.state === "hover" ? accent : ink;
        g.font = `900 ${fontSm}px "Noto Sans SC"`;
        const bw = g.measureText(s.badge).width + fontSm * 1.8;
        const bh = fontSm * 2.1;
        rrect(w - padX - bw, topY - bh / 2, bw, bh, bh / 2);
        g.fillStyle = `${chipCol}18`;
        g.fill();
        g.strokeStyle = `${chipCol}55`;
        g.lineWidth = 2;
        g.stroke();
        g.fillStyle = chipCol;
        g.textAlign = "center";
        g.fillText(s.badge, w - padX - bw / 2, topY + 1);
        g.restore();

        // 起点底座
        drawSlot(start, "", "起点位置", 0, "#94A3B8", true, 0);
        drawArrow(t);
        drawSlot(okZone, p.zoneRight || "画面轨", "接收：视频素材", s.okHot, accent, s.okDone < 0.5, s.okDone);
        drawSlot(badZone, p.zoneWrong || "音频轨", "仅收：音频素材（错区）", s.badHot, warn, true, 0);

        // 卡片本体
        const scale = 1 + s.lift * 0.06;
        g.save();
        g.translate(s.x, s.y);
        g.rotate((s.rot * Math.PI) / 180);
        g.scale(scale, scale);
        g.shadowColor = "rgba(15,23,42," + clamp(0.14 + s.lift * 0.14).toFixed(3) + ")";
        g.shadowBlur = 12 + s.lift * 28;
        g.shadowOffsetY = 5 + s.lift * 18;
        rrect(-cardW / 2, -cardH / 2, cardW, cardH, 16);
        g.fillStyle = "#FFFFFF";
        g.fill();
        g.shadowColor = "transparent";
        g.lineWidth = s.state === "error" ? 3.5 : s.state === "dropped" ? 3 : 2;
        g.strokeStyle = s.state === "error" ? warn : s.state === "dropped" ? okCol : s.state === "hover" ? accent : "#18181B22";
        g.stroke();

        // 左侧色条与文字
        rrect(-cardW / 2 + 16, -cardH / 2 + 16, 10, cardH - 32, 5);
        g.fillStyle = s.state === "error" ? warn : s.state === "dropped" ? okCol : accent;
        g.fill();
        g.fillStyle = ink;
        g.font = `900 ${fontMid}px "Noto Sans SC"`;
        g.textAlign = "left";
        g.textBaseline = "middle";
        g.fillText(p.cardTitle || "主镜头片段", -cardW / 2 + 44, -fontSm * 0.72, cardW - 68);
        g.fillStyle = muted;
        g.font = `400 ${fontSm}px "Noto Sans SC"`;
        g.fillText("视频素材 · 拖入匹配轨道", -cardW / 2 + 44, fontSm * 0.95, cardW - 68);
        g.restore();

        // 指针光标指示（只在拖动相关态显示）
        if (s.state !== "idle" && s.state !== "dropped") {
          const px = s.x + cardW * 0.24, py = s.y + cardH * 0.18;
          g.save();
          g.translate(px, py);
          g.fillStyle = "#111827";
          g.strokeStyle = "#FFFFFF";
          g.lineWidth = 2.5;
          g.beginPath();
          g.moveTo(0, 0);
          g.lineTo(0, 26);
          g.lineTo(7, 20);
          g.lineTo(13, 31);
          g.lineTo(17, 29);
          g.lineTo(11, 18);
          g.lineTo(20, 17);
          g.closePath();
          g.fill();
          g.stroke();
          g.restore();
        }
      },
      facts: () => ({ interactive: true, states: 6 }),
    };
  },
});
