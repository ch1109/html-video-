AVSLook.sample("N1155", {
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
        const p = seg(t, 0.2, 4.6, ease.sine);
        const zoom = 1.0 + p * 0.13;
        const panX = -p * w * 0.035;
        const panY = -p * h * 0.015;

        g.fillStyle = "#0C1018";
        g.fillRect(0, 0, w, h);

        // Frozen high-craft illustration transformed only by camera push/pan
        g.save();
        g.translate(w * 0.5 + panX, h * 0.5 + panY);
        g.scale(zoom, zoom);
        g.translate(-w * 0.5, -h * 0.5);

        // Sunset sky gradient
        const sky = g.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, "#1E293B");
        sky.addColorStop(0.55, "#7C2D12");
        sky.addColorStop(1, "#F59E0B");
        g.fillStyle = sky;
        g.fillRect(-w * 0.15, -h * 0.15, w * 1.3, h * 1.3);

        // Setting sun disc
        const unit = Math.min(w, h);
        g.fillStyle = "rgba(254,243,199,0.85)";
        g.beginPath();
        g.arc(w * 0.62, h * 0.44, unit * 0.11, 0, Math.PI * 2);
        g.fill();

        // Distant mountain silhouette
        g.fillStyle = "#1E1B2E";
        g.beginPath();
        g.moveTo(-w * 0.1, h * 0.72);
        g.lineTo(w * 0.22, h * 0.54);
        g.lineTo(w * 0.48, h * 0.66);
        g.lineTo(w * 0.78, h * 0.50);
        g.lineTo(w * 1.1, h * 0.68);
        g.lineTo(w * 1.1, h * 1.1);
        g.lineTo(-w * 0.1, h * 1.1);
        g.closePath();
        g.fill();

        // Platform railing & electric poles
        g.strokeStyle = "#0F172A";
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(-w * 0.1, h * 0.76);
        g.lineTo(w * 1.1, h * 0.76);
        g.stroke();
        for (let i = 0; i < 8; i++) {
          const rx = w * (0.05 + i * 0.13);
          g.beginPath(); g.moveTo(rx, h * 0.76); g.lineTo(rx, h * 0.92); g.stroke();
        }
        g.fillStyle = "#090D16";
        g.fillRect(-w * 0.1, h * 0.84, w * 1.2, h * 0.3);

        // Frozen character silhouette (zero internal animation)
        const cx = w * 0.46, cy = h * 0.84;
        const ch = unit * 0.38;
        g.fillStyle = "#0B0F1A";
        // Coat torso
        g.beginPath();
        g.moveTo(cx - ch * 0.16, cy);
        g.lineTo(cx - ch * 0.11, cy - ch * 0.68);
        g.lineTo(cx + ch * 0.11, cy - ch * 0.68);
        g.lineTo(cx + ch * 0.18, cy);
        g.closePath();
        g.fill();
        // Head + scarf tail (completely frozen)
        g.beginPath();
        g.arc(cx, cy - ch * 0.80, ch * 0.11, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.moveTo(cx - ch * 0.08, cy - ch * 0.68);
        g.quadraticCurveTo(cx - ch * 0.28, cy - ch * 0.64, cx - ch * 0.38, cy - ch * 0.56);
        g.lineTo(cx - ch * 0.32, cy - ch * 0.50);
        g.quadraticCurveTo(cx - ch * 0.20, cy - ch * 0.58, cx - ch * 0.06, cy - ch * 0.60);
        g.closePath();
        g.fill();
        g.restore();

        // Viewfinder HUD overlay
        const pad = Math.round(unit * 0.045);
        g.strokeStyle = "rgba(255,255,255,0.45)";
        g.lineWidth = 2;
        const corner = 20;
        for (const [x0, y0, dx, dy] of [
          [pad, pad, 1, 1], [w - pad, pad, -1, 1],
          [pad, h - pad, 1, -1], [w - pad, h - pad, -1, -1]
        ]) {
          g.beginPath();
          g.moveTo(x0, y0 + dy * corner); g.lineTo(x0, y0); g.lineTo(x0 + dx * corner, y0);
          g.stroke();
        }
        const fs = Math.round(unit * 0.025);
        g.fillStyle = "rgba(248,250,252,0.88)";
        g.font = `600 ${fs}px monospace`;
        g.textAlign = "left";
        g.fillText(`HOLD FRAME (0 FPS) · CAM PUSH ${(zoom * 100).toFixed(1)}%`, pad + 14, pad + fs + 6);
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", holdFrame: true };
      }
    };
  }
});
