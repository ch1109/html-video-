AVSLook.sample("N1043", {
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

    let srcA = makeSceneA(w, h, 626);
    let srcB = makeSceneB(w, h, 626);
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
    const rLuma = rng(703);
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
        const k = seg(t, 1.0, 3.7, ease.io);
        g.drawImage(srcB, 0, 0, w, h);
        // Target monitor/frame rect inside Scene B
        const fw = w * 0.44, fh = h * 0.44;
        const fx = w * 0.28, fy = h * 0.20;
        const curX = lerp(0, fx, k);
        const curY = lerp(0, fy, k);
        const curW = lerp(w, fw, k);
        const curH = lerp(h, fh, k);
        if (k > 0.02) {
          g.save();
          g.fillStyle = "#0F172A";
          const bezel = Math.round(10 * k);
          g.fillRect(curX - bezel, curY - bezel, curW + bezel * 2, curH + bezel * 2);
          g.strokeStyle = "#475569";
          g.lineWidth = 2 * k;
          g.strokeRect(curX - bezel, curY - bezel, curW + bezel * 2, curH + bezel * 2);
          g.restore();
        }
        g.drawImage(srcA, curX, curY, curW, curH);
        if (k > 0.05) {
          // Subtle glass sheen
          g.save();
          g.beginPath();
          g.moveTo(curX, curY);
          g.lineTo(curX + curW * 0.45, curY);
          g.lineTo(curX + curW * 0.18, curY + curH);
          g.lineTo(curX, curY + curH);
          g.closePath();
          g.fillStyle = `rgba(255,255,255,${(0.14 * k).toFixed(3)})`;
          g.fill();
          g.restore();
        }
        
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", mode: "pullback" };
      }
    };
  }
});
