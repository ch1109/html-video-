AVSLook.sample("N908", {
  duration: 4.8,
  create(ctx) {
    const { root, w, h, params } = ctx;
    const cv = AVSLook.el(root, { width: "100%", height: "100%", display: "block" }, "", "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");

    function draw(k) {
      // Continuous horizontal long-take relay across 3 studio zones (world X: 0 -> 1200)
      // 0..0.48: track Person A carrying orange parcel; 0.48: handoff at center counter; 0.48..1.0: track Person B!
      const sc = Math.min(w, h) * 0.0014;
      const worldW = 1100 * sc;
      const camX = AVSLook.lerp(200 * sc, 900 * sc, k);
      const sx = (wx) => w * 0.5 + (wx - camX);
      const floorY = h * 0.68;

      // Studio background
      g.fillStyle = "#131924";
      g.fillRect(0, 0, w, floorY);
      g.fillStyle = "#0d121a";
      g.fillRect(0, floorY, w, h - floorY);

      // Three continuous zones divided by architectural columns (no cuts!)
      const zones = [
        { x: 0, w: 380 * sc, col: "#1b2838", label: "ZONE 1: DESIGN" },
        { x: 380 * sc, w: 340 * sc, col: "#222b3a", label: "ZONE 2: HANDOFF" },
        { x: 720 * sc, w: 380 * sc, col: "#1c2d35", label: "ZONE 3: LAB" }
      ];
      zones.forEach((z) => {
        g.fillStyle = z.col;
        g.fillRect(sx(z.x), h * 0.14, z.w - 8 * sc, floorY - h * 0.14);
        g.fillStyle = "rgba(148,163,184,0.3)";
        g.font = "12px monospace";
        g.fillText(z.label, sx(z.x + 24 * sc), h * 0.21);
      });

      // Handoff counter at worldX = 550*sc
      const hx = sx(550 * sc);
      g.fillStyle = "#334155";
      g.fillRect(hx - 64 * sc, floorY - 56 * sc, 128 * sc, 56 * sc);

      // Person A walks from 180 -> 515 (stops at counter after handoff)
      const kA = AVSLook.clamp(k / 0.48, 0, 1);
      const ax = sx(AVSLook.lerp(180 * sc, 512 * sc, AVSLook.ease.out(kA)));
      const aBob = k < 0.48 ? Math.sin(k * 26) * 5 * sc : 0;
      g.fillStyle = "#38bdf8";
      g.fillRect(ax - 22 * sc, floorY - 122 * sc + aBob, 44 * sc, 122 * sc);
      g.fillStyle = "#e2e8f0";
      g.beginPath(); g.arc(ax, floorY - 142 * sc + aBob, 18 * sc, 0, Math.PI * 2); g.fill();

      // Person B waits at 588 until k=0.48, then walks 588 -> 920!
      const kB = AVSLook.clamp((k - 0.48) / 0.52, 0, 1);
      const bx = sx(AVSLook.lerp(588 * sc, 920 * sc, AVSLook.ease.io(kB)));
      const bBob = k > 0.48 ? Math.sin(k * 26) * 5 * sc : 0;
      g.fillStyle = "#34d399";
      g.fillRect(bx - 22 * sc, floorY - 122 * sc + bBob, 44 * sc, 122 * sc);
      g.fillStyle = "#e2e8f0";
      g.beginPath(); g.arc(bx, floorY - 142 * sc + bBob, 18 * sc, 0, Math.PI * 2); g.fill();

      // Baton / Orange Parcel transfers smoothly from A to B across handoff (k=0.44..0.52)
      const hT = AVSLook.clamp((k - 0.43) / 0.1, 0, 1);
      const parcelX = k < 0.43 ? ax + 24 * sc : (k > 0.53 ? bx - 24 * sc : AVSLook.lerp(ax + 24 * sc, bx - 24 * sc, hT));
      const parcelY = floorY - 88 * sc + (k < 0.48 ? aBob : bBob);
      g.fillStyle = "#f97316";
      g.fillRect(parcelX - 14 * sc, parcelY - 12 * sc, 28 * sc, 24 * sc);
      g.strokeStyle = "#fed7aa";
      g.lineWidth = 2;
      g.strokeRect(parcelX - 14 * sc, parcelY - 12 * sc, 28 * sc, 24 * sc);

      // Handoff flash ring at k ~ 0.48
      const ringDist = Math.abs(k - 0.48);
      if (ringDist < 0.08) {
        g.strokeStyle = "rgba(249,115,22," + (1 - ringDist / 0.08).toFixed(2) + ")";
        g.lineWidth = 3;
        g.beginPath(); g.arc(parcelX, parcelY, (0.08 - ringDist) * 320 * sc + 18, 0, Math.PI * 2); g.stroke();
      }

      // Foreground pillars passing smoothly across frame
      [380 * sc, 720 * sc].forEach((px) => {
        g.fillStyle = "#090d14";
        g.fillRect(sx(px) - 10 * sc, 0, 20 * sc, h);
      });

      // Top-left relay state HUD
      const m = Math.min(w, h) * 0.05;
      g.fillStyle = "rgba(15,23,42,0.84)";
      g.fillRect(m, m, 204, 52);
      g.strokeStyle = "rgba(148,163,184,0.35)";
      g.strokeRect(m, m, 204, 52);
      const phaseTxt = k < 0.44 ? "FOLLOW: PERSON A" : (k < 0.54 ? "BATON HANDOFF ->" : "FOLLOW: PERSON B");
      g.fillStyle = k < 0.44 ? "#38bdf8" : (k < 0.54 ? "#f97316" : "#34d399");
      g.font = "bold 13px monospace";
      g.fillText(phaseTxt, m + 12, m + 23);
      g.fillStyle = "#94a3b8";
      g.font = "11px monospace";
      g.fillText("ONE TAKE · 0 CUTS", m + 12, m + 42);
    }

    return {
      seek(t) {
        const spd = (params && params.speed) || 1.0;
        const ts = Math.min(4.8, t * spd);
        draw(ts / 4.8);
      }
    };
  }
});
