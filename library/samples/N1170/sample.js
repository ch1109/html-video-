AVSLook.sample("N1170", {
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
        g.fillStyle = "#0D1321";
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        const headR = unit * (wide ? 0.12 : 0.105);
        const yChar = h * 0.44;
        const xA = w * 0.22;
        const xB = w * 0.78;
        const prop = { x: w * 0.50, y: h * 0.70 };

        // Speaker A turns to prop at 1.4s..1.75s, returns at 3.5s..3.85s
        const aToProp = seg(t, 1.40, 1.75, ease.io) * (1 - seg(t, 3.50, 3.85, ease.io));
        // Listener B reacts with 260ms delay: 1.66s..2.02s, returns 3.76s..4.12s
        const bToProp = seg(t, 1.66, 2.02, ease.io) * (1 - seg(t, 3.76, 4.12, ease.io));
        const bNod = Math.sin(seg(t, 2.15, 2.85, ease.sine) * Math.PI);

        // Gaze target coordinates
        const aTarget = {
          x: xB + (prop.x - xB) * aToProp,
          y: yChar + (prop.y - yChar) * aToProp
        };
        const bTarget = {
          x: xA + (prop.x - xA) * bToProp,
          y: yChar + (prop.y - yChar) * bToProp
        };

        // Shared prop highlight
        const propLit = Math.max(aToProp, bToProp);
        g.fillStyle = propLit > 0.2 ? "#F59E0B" : "#334155";
        g.beginPath(); g.roundRect(prop.x - 28, prop.y - 28, 56, 56, 12); g.fill();
        if (propLit > 0.2) {
          g.strokeStyle = "rgba(251,191,36,0.55)";
          g.lineWidth = 3;
          g.beginPath(); g.arc(prop.x, prop.y, 44, 0, Math.PI * 2); g.stroke();
        }

        function drawChar(x, y, col, target, browRaise, label) {
          g.fillStyle = "#1E293B";
          g.strokeStyle = col;
          g.lineWidth = 3;
          g.beginPath(); g.arc(x, y, headR, 0, Math.PI * 2); g.fill(); g.stroke();

          // Eye positioned on inner facing side
          const side = x < w * 0.5 ? 1 : -1;
          const ex = x + side * headR * 0.36;
          const ey = y - headR * 0.10;

          // Sightline ray
          g.save();
          g.setLineDash([6, 6]);
          g.strokeStyle = col + "88";
          g.lineWidth = 2;
          g.beginPath(); g.moveTo(ex, ey); g.lineTo(target.x, target.y); g.stroke();
          g.restore();

          // Sclera & directed pupil
          g.fillStyle = "#F8FAFC";
          g.beginPath(); g.arc(ex, ey, headR * 0.22, 0, Math.PI * 2); g.fill();
          const ang = Math.atan2(target.y - ey, target.x - ex);
          const pr = headR * 0.095;
          g.fillStyle = "#0F172A";
          g.beginPath(); g.arc(ex + Math.cos(ang) * pr, ey + Math.sin(ang) * pr, headR * 0.10, 0, Math.PI * 2); g.fill();

          // Brow
          g.strokeStyle = "#F8FAFC";
          g.lineWidth = 4;
          g.lineCap = "round";
          g.beginPath();
          g.moveTo(ex - headR * 0.22, ey - headR * 0.32 - browRaise * 10);
          g.lineTo(ex + headR * 0.22, ey - headR * 0.36 - browRaise * 10);
          g.stroke();

          g.fillStyle = col;
          g.font = `600 ${Math.round(unit * 0.024)}px "Noto Sans SC", sans-serif`;
          g.textAlign = "center";
          g.fillText(label, x, y + headR + 28);
        }

        drawChar(xA, yChar, "#38BDF8", aTarget, aToProp * 0.3, "讲者（先转视线）");
        drawChar(xB, yChar + bNod * 10, "#34D399", bTarget, bToProp * 0.9, "听者（延迟 260ms 接应）");

        const fs = Math.round(unit * 0.026);
        g.fillStyle = "#F8FAFC";
        g.font = `600 ${fs}px "Noto Sans SC", sans-serif`;
        g.textAlign = "center";
        g.fillText("双人视线接应 · 瞳孔聚焦校准 + 听者自然反应延迟", w * 0.5, h * 0.11);
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", reactionDelayMs: 260 };
      }
    };
  }
});
