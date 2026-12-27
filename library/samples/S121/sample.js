/* S121 毛线缠绕：粉红毛线从左下线团引出，沿心形绕成花边外圈，再一圈圈向内织满心口。 */
AVSLook.sample("S121", {
  duration: 8,
  create({ root, w, h }) {
    const { ease, seg } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    const cx = w * 0.52;
    const cy = h * 0.46;
    const scale = Math.min(w, h) * 0.019;
    const ballX = w * 0.16;
    const ballY = h * 0.80;

    // 预生成心形螺线路径点
    const pts = [];
    const rings = 7;
    const stepsPerRing = 96;
    for (let r = 0; r < rings; r++) {
      for (let i = 0; i < stepsPerRing; i++) {
        const frac = (r * stepsPerRing + i) / (rings * stepsPerRing);
        const a = (i / stepsPerRing) * Math.PI * 2;
        const shrink = 1 - frac * 0.88;
        const lace = r === 0 ? 1 + Math.sin(a * 16) * 0.065 : 1;
        const hx = 16 * Math.pow(Math.sin(a), 3) * scale * shrink * lace;
        const hy = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * scale * shrink * lace;
        pts.push({ x: cx + hx, y: cy + hy });
      }
    }

    return {
      facts: () => ({ id: "S121", points: pts.length }),
      seek(t) {
        ctx.fillStyle = "#FFF7F3";
        ctx.fillRect(0, 0, w, h);

        // 柔和针织底纹点
        ctx.fillStyle = "rgba(232, 150, 170, 0.12)";
        const gap = 42 * u;
        for (let y = gap; y < h; y += gap) {
          for (let x = gap; x < w; x += gap) {
            ctx.beginPath(); ctx.arc(x, y, 2 * u, 0, Math.PI * 2); ctx.fill();
          }
        }

        const prog = seg(t, 0.3, 7.2, ease.io);
        const count = Math.max(2, Math.floor(pts.length * prog));
        const tip = pts[count - 1];

        // 左下毛线团（随消耗略微缩小）
        const ballR = (68 - prog * 18) * u;
        ctx.save();
        ctx.translate(ballX, ballY);
        ctx.fillStyle = "#E85D88";
        ctx.beginPath(); ctx.arc(0, 0, ballR, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#FF9EBA";
        ctx.lineWidth = 4 * u;
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath();
          ctx.arc(0, 0, ballR * 0.82, i * 0.5, i * 0.5 + 1.8);
          ctx.stroke();
        }
        ctx.restore();

        // 从线团到当前织针的引线
        ctx.strokeStyle = "#F06A93";
        ctx.lineWidth = 6 * u;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(ballX + ballR * 0.6, ballY - ballR * 0.4);
        ctx.quadraticCurveTo(w * 0.28, h * 0.78, tip.x, tip.y);
        ctx.stroke();

        // 已织出的心形毛线
        ctx.save();
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.strokeStyle = "#D94372";
        ctx.lineWidth = 10 * u;
        ctx.beginPath();
        for (let i = 0; i < count; i++) {
          if (i === 0) ctx.moveTo(pts[i].x, pts[i].y); else ctx.lineTo(pts[i].x, pts[i].y);
        }
        ctx.stroke();
        ctx.strokeStyle = "#FF8FB1";
        ctx.lineWidth = 4.2 * u;
        ctx.setLineDash([10 * u, 8 * u]);
        ctx.stroke();
        ctx.restore();

        // 织针亮点
        ctx.fillStyle = "#FFF0F5";
        ctx.beginPath(); ctx.arc(tip.x, tip.y, 7 * u, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#C93566";
        ctx.lineWidth = 3 * u;
        ctx.stroke();
      },
    };
  },
});
