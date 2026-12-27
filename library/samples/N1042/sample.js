AVSLook.sample("N1042", {
  duration: 5.0,
  create({ root, w, h, params, wide, tall }) {
    const { el, clamp, lerp, ease, seg, rng } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");

    function makeSceneA(cw, ch, seed) {
      const c = document.createElement("canvas");
      c.width = cw; c.height = ch;
      const ctx = c.getContext("2d");
      const r = rng(seed);
      const sky = ctx.createLinearGradient(0, 0, 0, ch);
      sky.addColorStop(0, "#0F2942");
      sky.addColorStop(0.58, "#1F5E8C");
      sky.addColorStop(1, "#79B8D1");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, cw, ch);
      // Sun disc
      ctx.fillStyle = "#E0F2FE";
      ctx.beginPath();
      ctx.arc(cw * 0.74, ch * 0.24, Math.min(cw, ch) * 0.085, 0, Math.PI * 2);
      ctx.fill();
      // Geometric skyline
      const cols = 10;
      const bw = cw / cols;
      for (let i = 0; i < cols; i++) {
        const bh = ch * (0.24 + r() * 0.34);
        ctx.fillStyle = i % 2 === 0 ? "#12314D" : "#1A4468";
        ctx.fillRect(i * bw + 4, ch - bh, bw - 8, bh);
        ctx.fillStyle = "rgba(186,230,253,0.45)";
        const rows = Math.floor(bh / 26);
        for (let j = 0; j < rows; j++) {
          ctx.fillRect(i * bw + 14, ch - bh + 12 + j * 22, bw - 28, 8);
        }
      }
      // Subtle badge A
      ctx.fillStyle = "rgba(15,23,42,0.55)";
      ctx.fillRect(20, 20, 96, 30);
      ctx.fillStyle = "#BAE6FD";
      ctx.font = "700 14px sans-serif";
      ctx.fillText("镜头 A · 昼景", 30, 40);
      return c;
    }

    function makeSceneB(cw, ch, seed) {
      const c = document.createElement("canvas");
      c.width = cw; c.height = ch;
      const ctx = c.getContext("2d");
      const r = rng(seed + 99);
      const wall = ctx.createLinearGradient(0, 0, cw, ch);
      wall.addColorStop(0, "#3A1F14");
      wall.addColorStop(0.55, "#6E351B");
      wall.addColorStop(1, "#24130D");
      ctx.fillStyle = wall;
      ctx.fillRect(0, 0, cw, ch);
      // Warm lamp glow
      const glow = ctx.createRadialGradient(cw * 0.3, ch * 0.32, 10, cw * 0.3, ch * 0.32, Math.min(cw, ch) * 0.45);
      glow.addColorStop(0, "rgba(254,215,170,0.85)");
      glow.addColorStop(0.45, "rgba(234,88,12,0.35)");
      glow.addColorStop(1, "rgba(36,19,13,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, cw, ch);
      // Framed artwork & desk
      ctx.fillStyle = "#1E1410";
      ctx.fillRect(cw * 0.54, ch * 0.16, cw * 0.32, ch * 0.34);
      ctx.strokeStyle = "#F59E0B";
      ctx.lineWidth = 4;
      ctx.strokeRect(cw * 0.54, ch * 0.16, cw * 0.32, ch * 0.34);
      ctx.fillStyle = "#F59E0B";
      ctx.beginPath();
      ctx.arc(cw * 0.70, ch * 0.33, Math.min(cw, ch) * 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#291811";
      ctx.fillRect(0, ch * 0.72, cw, ch * 0.28);
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 === 0 ? "#B45309" : "#92400E";
        ctx.fillRect(cw * (0.1 + i * 0.14), ch * 0.62 + r() * 20, cw * 0.09, ch * 0.10);
      }
      ctx.fillStyle = "rgba(28,15,10,0.65)";
      ctx.fillRect(cw - 116, 20, 96, 30);
      ctx.fillStyle = "#FDE68A";
      ctx.font = "700 14px sans-serif";
      ctx.fillText("镜头 B · 暖室", cw - 106, 40);
      return c;
    }

    let srcA = makeSceneA(w, h, 625);
    let srcB = makeSceneB(w, h, 625);
    if (params && params.from) {
      const imgA = new Image();
      imgA.onload = () => { srcA = imgA; };
      imgA.src = params.from;
    }
    if (params && params.to) {
      const imgB = new Image();
      imgB.onload = () => { srcB = imgB; };
      imgB.src = params.to;
    }
    const pixCv = document.createElement("canvas");
    const pixG = pixCv.getContext("2d");
    const rLuma = rng(702);
    const lumaBlobs = Array.from({ length: 42 }, () => ({
      x: rLuma() * w,
      y: rLuma() * h,
      r: Math.min(w, h) * (0.14 + rLuma() * 0.24),
      thr: rLuma()
    }));

    return {
      duration: 5.0,
      seek(t) {
        g.clearRect(0, 0, w, h);
        const k = seg(t, 1.0, 3.8, ease.io);
        // Smooth background blend
        g.drawImage(srcA, 0, 0, w, h);
        g.save(); g.globalAlpha = k; g.drawImage(srcB, 0, 0, w, h); g.restore();
        // Vector contour morph from Circle (Scene A emblem) -> Rounded Hexagon (Scene B lantern)
        const cx = w * 0.5, cy = h * 0.5;
        const R = Math.min(w, h) * 0.24;
        const pts = 48;
        g.save();
        g.beginPath();
        for (let i = 0; i <= pts; i++) {
          const a = (i / pts) * Math.PI * 2 - Math.PI / 2;
          const rCircle = R;
          const sector = Math.PI / 3;
          const rel = ((a + Math.PI / 2) % sector + sector) % sector - sector / 2;
          const rHex = (R * 0.95) / Math.cos(rel);
          const rCur = lerp(rCircle, rHex, k) * (1 + Math.sin(k * Math.PI) * 0.08 * Math.cos(a * 3));
          const px = cx + Math.cos(a) * rCur;
          const py = cy + Math.sin(a) * rCur;
          if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
        }
        g.closePath();
        const rCol = Math.round(lerp(56, 245, k));
        const gCol = Math.round(lerp(189, 158, k));
        const bCol = Math.round(lerp(248, 11, k));
        g.fillStyle = `rgba(${rCol},${gCol},${bCol},0.92)`;
        g.fill();
        g.lineWidth = 4;
        g.strokeStyle = "#F8FAFC";
        g.stroke();
        g.restore();
        
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", mode: "morph" };
      }
    };
  }
});
