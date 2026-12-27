/* S216 曲线制图台：冷白方格纸上，平直深蓝线被橙色控制柄拉成起伏曲线，柄随后消失，只留下干净线条。 */
AVSLook.sample("S216", {
  duration: 7,
  create({ root, w, h }) {
    const { ease, seg, lerp } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    return {
      facts: () => ({ id: "S216", handles: 2 }),
      seek(t) {
        // 冷白方格纸
        ctx.fillStyle = "#F5F8FC";
        ctx.fillRect(0, 0, w, h);
        const step = 44 * u;
        ctx.strokeStyle = "#E1E9F4";
        ctx.lineWidth = 1.2 * u;
        for (let x = 0; x < w; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
        for (let y = 0; y < h; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

        const x0 = w * 0.14, x3 = w * 0.86;
        const midY = h * 0.52;
        const pullK = seg(t, 0.8, 3.6, ease.io);
        const handleAlpha = seg(t, 0.25, 0.8, ease.out) * (1 - seg(t, 4.6, 5.8, ease.out));

        const c1x = lerp(w * 0.34, w * 0.36, pullK);
        const c1y = lerp(midY, h * 0.20, pullK);
        const c2x = lerp(w * 0.66, w * 0.64, pullK);
        const c2y = lerp(midY, h * 0.84, pullK);

        // 主深蓝贝塞尔曲线
        ctx.strokeStyle = "#163A70";
        ctx.lineWidth = 8 * u;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(x0, midY);
        ctx.bezierCurveTo(c1x, c1y, c2x, c2y, x3, midY);
        ctx.stroke();

        // 橙色控制柄与锚点
        if (handleAlpha > 0.01) {
          ctx.save();
          ctx.globalAlpha = handleAlpha;
          ctx.strokeStyle = "#F97316";
          ctx.lineWidth = 3 * u;
          ctx.setLineDash([8 * u, 6 * u]);
          ctx.beginPath();
          ctx.moveTo(x0, midY); ctx.lineTo(c1x, c1y);
          ctx.moveTo(x3, midY); ctx.lineTo(c2x, c2y);
          ctx.stroke();
          ctx.setLineDash([]);

          [[x0, midY, false], [x3, midY, false], [c1x, c1y, true], [c2x, c2y, true]].forEach(([px, py, isCtrl]) => {
            ctx.fillStyle = isCtrl ? "#F97316" : "#FFFFFF";
            ctx.strokeStyle = isCtrl ? "#FFFFFF" : "#163A70";
            ctx.lineWidth = 3.5 * u;
            ctx.beginPath();
            ctx.arc(px, py, (isCtrl ? 12 : 10) * u, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          });
          ctx.restore();
        }
      },
    };
  },
});
