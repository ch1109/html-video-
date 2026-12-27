AVSLook.sample("N1138", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el, rng } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    // Pre-generate 4 deterministic jitter tables for 8fps line boil
    const boilFrames = 4;
    const jitterTables = Array.from({ length: boilFrames }, (_, fi) => {
      const rand = rng(7490 + fi * 131);
      return Array.from({ length: 300 }, () => (rand() - 0.5) * 2);
    });

    function wobblyLine(jt, idxRef, x1, y1, x2, y2, segs, amp) {
      g.beginPath();
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const jx = jt[(idxRef.i++) % jt.length] * amp;
        const jy = jt[(idxRef.i++) % jt.length] * amp;
        const x = x1 + (x2 - x1) * u + jx;
        const y = y1 + (y2 - y1) * u + jy;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }

    function wobblyCircle(jt, idxRef, cx, cy, r, segs, amp) {
      g.beginPath();
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const dr = jt[(idxRef.i++) % jt.length] * amp;
        const x = cx + Math.cos(a) * (r + dr);
        const y = cy + Math.sin(a) * (r + dr);
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.closePath();
      g.stroke();
    }

    return {
      duration: 5.0,
      seek(t) {
        // Warm paper background
        g.fillStyle = "#F5EFE6";
        g.fillRect(0, 0, w, h);

        const unit = Math.min(w, h);
        const frameIdx = Math.floor(t * 8) % boilFrames;
        const jt = jitterTables[frameIdx];
        const idxRef = { i: 0 };
        const amp = Math.max(1.5, unit * 0.0032);

        // Paper grain dots (static)
        const grainRng = rng(991);
        g.fillStyle = "rgba(120,100,80,0.06)";
        for (let k = 0; k < 120; k++) {
          g.fillRect(grainRng() * w, grainRng() * h, 2, 2);
        }

        // Hand-drawn frame border
        const pad = unit * 0.09;
        g.strokeStyle = "#1E293B";
        g.lineWidth = Math.max(2.5, unit * 0.005);
        g.lineCap = "round";
        g.lineJoin = "round";
        wobblyLine(jt, idxRef, pad, pad, w - pad, pad, 16, amp);
        wobblyLine(jt, idxRef, w - pad, pad, w - pad, h - pad, 14, amp);
        wobblyLine(jt, idxRef, w - pad, h - pad, pad, h - pad, 16, amp);
        wobblyLine(jt, idxRef, pad, h - pad, pad, pad, 14, amp);

        // Center hand-drawn lightbulb icon
        const cx = w * 0.5;
        const cy = h * 0.44;
        const R = unit * 0.14;

        // Warm yellow fill
        g.fillStyle = "#FDE047";
        g.beginPath();
        g.arc(cx + jt[5] * amp * 0.5, cy + jt[6] * amp * 0.5, R * 0.94, 0, Math.PI * 2);
        g.fill();

        // Outer wobbly contour + double sketch pass
        g.strokeStyle = "#1E293B";
        g.lineWidth = Math.max(3, unit * 0.0065);
        wobblyCircle(jt, idxRef, cx, cy, R, 28, amp * 1.1);
        g.lineWidth = Math.max(1.5, unit * 0.003);
        wobblyCircle(jt, idxRef, cx, cy, R * 1.03, 24, amp * 0.9);

        // Bulb base & hatch lines
        g.lineWidth = Math.max(2.5, unit * 0.005);
        wobblyLine(jt, idxRef, cx - R * 0.36, cy + R * 1.05, cx + R * 0.36, cy + R * 1.05, 6, amp);
        wobblyLine(jt, idxRef, cx - R * 0.30, cy + R * 1.24, cx + R * 0.30, cy + R * 1.24, 6, amp);
        wobblyLine(jt, idxRef, cx - R * 0.22, cy + R * 1.42, cx + R * 0.22, cy + R * 1.42, 5, amp);

        // Radiating rays
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          if (Math.sin(a) > 0.72) continue;
          wobblyLine(
            jt, idxRef,
            cx + Math.cos(a) * R * 1.28, cy + Math.sin(a) * R * 1.28,
            cx + Math.cos(a) * R * 1.62, cy + Math.sin(a) * R * 1.62,
            4, amp
          );
        }

        // Caption + boil frame indicator
        const fs = Math.round(unit * 0.034);
        g.fillStyle = "#1E293B";
        g.font = `700 ${fs}px "Noto Sans SC", sans-serif`;
        g.textAlign = "center";
        g.fillText("手绘逐帧沸腾线 · 8 FPS × 4 稿循环", cx + jt[10] * amp * 0.6, h * 0.78 + jt[11] * amp * 0.6);

        // Small 4-frame pill bar
        for (let k = 0; k < boilFrames; k++) {
          const bx = cx - 44 + k * 24;
          const by = h * 0.83;
          g.fillStyle = k === frameIdx ? "#EA580C" : "rgba(30,41,59,0.2)";
          g.beginPath(); g.roundRect(bx, by, 16, 8, 4); g.fill();
        }
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", boilFrames, fps: 8 };
      }
    };
  }
});
