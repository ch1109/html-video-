AVSLook.sample("N1208", {
  duration: 5.0,
  create(ctx) {
    const { root, w, h, params } = ctx;
    const cv = AVSLook.el(root, { width: "100%", height: "100%", display: "block" }, "", "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");
    return {
      seek(t) {
        const sh = h * 0.68;
        const sc = Math.min(w, sh) * 0.0016;
        const inPause = t >= 1.6 && t < 2.2;
        const phase = t < 1.6 ? 0 : (inPause ? 1 : (t < 3.8 ? 2 : 3));

        g.fillStyle = inPause ? "#142220" : "#131b29";
        g.fillRect(0, 0, w, sh);

        // Speaker card & subtitle
        const cx = w * 0.5, cy = sh * 0.44;
        g.fillStyle = inPause ? "#10b981" : "#38bdf8";
        g.beginPath(); g.arc(cx, cy, 48 * sc, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#0f172a"; g.font = "bold 20px sans-serif"; g.textAlign = "center";
        g.fillText(inPause ? "留顿" : "口播", cx, cy + 7);

        const texts = [
          "“为什么很多人越剪越急，观众反而不耐烦？”",
          "……（刻意留顿 0.6 秒 · 保留自然房间底噪）……",
          "“因为你删掉了让大脑消化的呼吸气口。”",
          "（句尾自然收束）"
        ];
        g.fillStyle = inPause ? "#6ee7b7" : "#f8fafc";
        g.font = "bold " + Math.round(22 * sc) + "px sans-serif";
        g.fillText(texts[phase], cx, sh * 0.78);
        g.textAlign = "left";

        // Detailed Audio Waveform Bar showing speech vs room-tone pause!
        const wy = sh, wh = h - sh;
        const pad = Math.max(20, w * 0.04), tw = w - pad * 2;
        g.fillStyle = "#090d16"; g.fillRect(0, wy, w, wh);
        // Highlight deliberate pause band 1.6..2.2s
        const p1 = pad + (1.6 / 5.0) * tw, p2 = pad + (2.2 / 5.0) * tw;
        g.fillStyle = "rgba(16,185,129,0.16)";
        g.fillRect(p1, wy + 8, p2 - p1, wh - 16);
        g.fillStyle = "#34d399"; g.font = "11px monospace";
        g.fillText("0.6s PAUSE (ROOM TONE)", p1 + 4, wy + 22);

        const bars = 110;
        for (let i = 0; i < bars; i++) {
          const bt = (i / bars) * 5.0;
          const bx = pad + (i / bars) * tw;
          let amp = 0.08; // natural room tone floor (NEVER dead zero!)
          let col = "#34d399";
          if (bt < 1.6 || (bt >= 2.2 && bt < 3.8)) {
            amp = 0.25 + 0.55 * Math.abs(Math.sin(bt * 17) * Math.cos(bt * 5.3));
            col = bt < 1.6 ? "#38bdf8" : "#f59e0b";
          }
          const bh = amp * (wh - 40);
          g.fillStyle = col;
          g.fillRect(bx, wy + wh * 0.58 - bh * 0.5, Math.max(2, tw / bars - 1.5), bh);
        }
        const px = pad + (t / 5.0) * tw;
        g.strokeStyle = "#facc15"; g.lineWidth = 2.5;
        g.beginPath(); g.moveTo(px, wy + 2); g.lineTo(px, h - 2); g.stroke();
      }
    };
  }
});
