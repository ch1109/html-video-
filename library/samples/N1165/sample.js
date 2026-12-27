AVSLook.sample("N1165", {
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
        g.fillStyle = "#101624";
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        const cx = w * 0.5;
        const deskY = h * 0.76;
        const sc = unit * (wide ? 0.52 : 0.44);

        // Primary action: confident head nod & torso lean (0.4..1.4 and 2.6..3.6)
        const nod1 = Math.sin(seg(t, 0.4, 1.4, ease.sine) * Math.PI);
        const nod2 = Math.sin(seg(t, 2.6, 3.6, ease.sine) * Math.PI);
        const primary = nod1 + nod2;

        // Secondary action: subtle nervous finger tap during the pause gaps (1.35..2.35 and 3.55..4.65)
        const tapWin1 = t >= 1.35 && t <= 2.45 ? Math.abs(Math.sin((t - 1.35) * Math.PI * 3)) : 0;
        const tapWin2 = t >= 3.55 && t <= 4.65 ? Math.abs(Math.sin((t - 3.55) * Math.PI * 3)) : 0;
        const secondary = Math.max(tapWin1, tapWin2);

        // Desk
        g.fillStyle = "#1E293B";
        g.fillRect(w * 0.12, deskY, w * 0.76, h - deskY);
        g.strokeStyle = "#475569";
        g.lineWidth = 3;
        g.beginPath(); g.moveTo(w * 0.12, deskY); g.lineTo(w * 0.88, deskY); g.stroke();

        // Torso
        const leanY = primary * sc * 0.04;
        g.fillStyle = "#334155";
        g.beginPath();
        g.roundRect(cx - sc * 0.24, deskY - sc * 0.48 + leanY, sc * 0.48, sc * 0.50, [40, 40, 8, 8]);
        g.fill();

        // Head (Primary action highlight ring)
        const headY = deskY - sc * 0.66 + primary * sc * 0.075;
        g.fillStyle = "#E2E8F0";
        g.beginPath(); g.arc(cx, headY, sc * 0.16, 0, Math.PI * 2); g.fill();
        // Eyes nodding down slightly
        g.fillStyle = "#0F172A";
        const eyeY = headY + primary * sc * 0.03;
        g.beginPath(); g.arc(cx - sc * 0.055, eyeY, 5, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.arc(cx + sc * 0.055, eyeY, 5, 0, Math.PI * 2); g.fill();

        // Primary focus indicator ring
        g.strokeStyle = primary > 0.1 ? "#38BDF8" : "rgba(56,189,248,0.22)";
        g.lineWidth = 2.5;
        g.beginPath(); g.arc(cx, headY, sc * 0.22, 0, Math.PI * 2); g.stroke();

        // Secondary action: side hand tapping desk gently (amplitude ~26% of primary)
        const hx = cx + sc * 0.29;
        const hy = deskY - 8 - secondary * sc * 0.045;
        g.fillStyle = "#FB923C";
        g.beginPath(); g.roundRect(hx - 24, hy - 14, 48, 22, 10); g.fill();

        // Ripple on desk tap contact
        if (secondary > 0.05 && secondary < 0.25) {
          g.strokeStyle = "rgba(251,146,60,0.65)";
          g.lineWidth = 2;
          g.beginPath(); g.ellipse(hx, deskY + 2, 34, 8, 0, 0, Math.PI * 2); g.stroke();
        }
        g.strokeStyle = secondary > 0.05 ? "#FB923C" : "rgba(251,146,60,0.22)";
        g.lineWidth = 2;
        g.beginPath(); g.arc(hx, deskY - 12, sc * 0.13, 0, Math.PI * 2); g.stroke();

        const fs = Math.round(unit * 0.025);
        g.font = `600 ${fs}px "Noto Sans SC", sans-serif`;
        g.textAlign = "left";
        g.fillStyle = "#38BDF8";
        g.fillText("● 主动作：平稳点头交谈", w * 0.08, h * 0.10);
        g.fillStyle = "#FB923C";
        g.fillText("● 次要附加动作：停顿间隙手指轻敲（错拍不抢戏）", w * 0.08, h * 0.10 + fs * 1.45);
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", secondaryRatio: 0.26 };
      }
    };
  }
});
