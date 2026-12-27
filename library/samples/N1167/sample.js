AVSLook.sample("N1167", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, seg, ease } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#0E131E";
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        const tableY = h * 0.76;
        const leftRest = { x: w * 0.26, y: tableY - 24 };
        const midMeet = { x: w * 0.50, y: h * 0.44 };
        const rightRest = { x: w * 0.74, y: tableY - 24 };

        // Left hand trajectory: approach(0..0.9) -> carry(0.9..2.3) -> retract(2.3..3.3)
        const lhX = t < 0.9
          ? w * 0.12 + (leftRest.x - w * 0.12) * seg(t, 0.1, 0.9, ease.io)
          : t < 2.3
            ? leftRest.x + (midMeet.x - leftRest.x) * seg(t, 1.0, 2.25, ease.io)
            : midMeet.x + (w * 0.12 - midMeet.x) * seg(t, 2.45, 3.3, ease.io);
        const lhY = t < 0.9
          ? h * 0.36 + (leftRest.y - h * 0.36) * seg(t, 0.1, 0.9, ease.io)
          : t < 2.3
            ? leftRest.y + (midMeet.y - leftRest.y) * seg(t, 1.0, 2.25, ease.io)
            : midMeet.y + (h * 0.36 - midMeet.y) * seg(t, 2.45, 3.3, ease.io);

        // Right hand trajectory: approach mid(1.5..2.3) -> carry to right desk(2.3..3.8) -> retract(3.8..4.6)
        const rhX = t < 2.3
          ? w * 0.88 + (midMeet.x - w * 0.88) * seg(t, 1.45, 2.25, ease.io)
          : t < 3.8
            ? midMeet.x + (rightRest.x - midMeet.x) * seg(t, 2.45, 3.75, ease.io)
            : rightRest.x + (w * 0.88 - rightRest.x) * seg(t, 3.9, 4.65, ease.io);
        const rhY = t < 2.3
          ? h * 0.36 + (midMeet.y - h * 0.36) * seg(t, 1.45, 2.25, ease.io)
          : t < 3.8
            ? midMeet.y + (rightRest.y - midMeet.y) * seg(t, 2.45, 3.75, ease.io)
            : rightRest.y + (h * 0.36 - rightRest.y) * seg(t, 3.9, 4.65, ease.io);

        // Hard 1-frame parent space switches at t=0.95, t=2.30, t=3.80
        let parent = "桌面 (WORLD)";
        let propX = leftRest.x, propY = leftRest.y, pCol = "#94A3B8";
        if (t >= 0.95 && t < 2.30) {
          parent = "左手空间 (HAND_L)";
          propX = lhX; propY = lhY; pCol = "#38BDF8";
        } else if (t >= 2.30 && t < 3.80) {
          parent = "右手空间 (HAND_R)";
          propX = rhX; propY = rhY; pCol = "#34D399";
        } else if (t >= 3.80) {
          parent = "桌面 (WORLD)";
          propX = rightRest.x; propY = rightRest.y; pCol = "#94A3B8";
        }

        // Table
        g.fillStyle = "#1E293B";
        g.fillRect(w * 0.10, tableY, w * 0.80, 14);

        // Arms
        g.strokeStyle = "#38BDF8";
        g.lineWidth = 10;
        g.lineCap = "round";
        g.beginPath(); g.moveTo(0, h * 0.42); g.lineTo(lhX, lhY); g.stroke();
        g.fillStyle = "#38BDF8";
        g.beginPath(); g.arc(lhX, lhY, 16, 0, Math.PI * 2); g.fill();

        g.strokeStyle = "#34D399";
        g.beginPath(); g.moveTo(w, h * 0.42); g.lineTo(rhX, rhY); g.stroke();
        g.fillStyle = "#34D399";
        g.beginPath(); g.arc(rhX, rhY, 16, 0, Math.PI * 2); g.fill();

        // Prop block (brass cube)
        const bs = Math.max(36, unit * 0.068);
        g.fillStyle = "#F59E0B";
        g.strokeStyle = pCol;
        g.lineWidth = 4;
        g.beginPath(); g.roundRect(propX - bs * 0.5, propY - bs * 0.5, bs, bs, 8); g.fill(); g.stroke();

        // Timeline bar with 3 hard-switch markers
        const tx0 = w * 0.12, tw = w * 0.76, ty = h * 0.88;
        g.strokeStyle = "rgba(255,255,255,0.2)";
        g.lineWidth = 4;
        g.beginPath(); g.moveTo(tx0, ty); g.lineTo(tx0 + tw, ty); g.stroke();
        for (const st of [0.95, 2.30, 3.80]) {
          const sx = tx0 + (st / 5.0) * tw;
          g.fillStyle = "#F43F5E";
          g.fillRect(sx - 3, ty - 12, 6, 24);
        }
        const curX = tx0 + (t / 5.0) * tw;
        g.fillStyle = "#FFFFFF";
        g.beginPath(); g.arc(curX, ty, 7, 0, Math.PI * 2); g.fill();

        const fs = Math.round(unit * 0.026);
        g.fillStyle = pCol;
        g.font = `700 ${fs}px "Noto Sans SC", sans-serif`;
        g.textAlign = "left";
        g.fillText(`当前父级：${parent} · 交接坐标误差 0.0px`, w * 0.10, h * 0.11);
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", switchPoints: [0.95, 2.3, 3.8] };
      }
    };
  }
});
