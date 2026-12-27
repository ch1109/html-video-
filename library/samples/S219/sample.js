/* S219 圆头玩具厂：蓝红圆杆搭成小架子，三只挂牌依次翻面露出叉形和方形，前面两只圆轮由红连杆同步转动。 */
AVSLook.sample("S219", {
  duration: 8,
  create({ root, w, h }) {
    const { ease, seg } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    return {
      facts: () => ({ id: "S219", wheels: 2, tags: 3 }),
      seek(t) {
        ctx.fillStyle = "#F6F1E7";
        ctx.fillRect(0, 0, w, h);

        const cx = w * 0.5, topY = h * 0.28, baseY = h * 0.72;
        const span = Math.min(w * 0.68, 620 * u);

        // 蓝红圆杆小架子
        ctx.lineCap = "round";
        ctx.strokeStyle = "#2563EB"; ctx.lineWidth = 22 * u;
        ctx.beginPath();
        ctx.moveTo(cx - span * 0.5, baseY); ctx.lineTo(cx - span * 0.5, topY);
        ctx.moveTo(cx + span * 0.5, baseY); ctx.lineTo(cx + span * 0.5, topY);
        ctx.stroke();
        ctx.strokeStyle = "#DC2626"; ctx.lineWidth = 22 * u;
        ctx.beginPath(); ctx.moveTo(cx - span * 0.54, topY); ctx.lineTo(cx + span * 0.54, topY); ctx.stroke();

        // 三只挂牌依次翻面露出叉形和方形
        ["×", "■", "×"].forEach((sym, i) => {
          const tx = cx + (i - 1) * span * 0.30;
          const flipK = seg(t, 0.8 + i * 1.1, 1.8 + i * 1.1, ease.io);
          const scX = Math.max(0.06, Math.abs(Math.cos(flipK * Math.PI)));
          const front = flipK >= 0.5;
          ctx.save();
          ctx.translate(tx, topY + 110 * u);
          ctx.scale(scX, 1);
          ctx.fillStyle = front ? "#FFFFFF" : "#3B82F6";
          ctx.strokeStyle = "#1E293B"; ctx.lineWidth = 5 * u;
          ctx.beginPath(); ctx.roundRect(-56 * u, -68 * u, 112 * u, 136 * u, 16 * u); ctx.fill(); ctx.stroke();
          if (front) {
            ctx.fillStyle = sym === "×" ? "#DC2626" : "#2563EB";
            ctx.font = `900 ${Math.round(68 * u)}px -apple-system, sans-serif`;
            ctx.textAlign = "center"; ctx.textBaseline = "middle";
            ctx.fillText(sym, 0, 2 * u);
          }
          ctx.restore();
        });

        // 前方两只圆轮 + 同步红连杆
        const ang = t * 2.4;
        const wR = 64 * u;
        const w1x = cx - span * 0.28, w2x = cx + span * 0.28, wy = baseY;
        [w1x, w2x].forEach((wx) => {
          ctx.fillStyle = "#1E293B";
          ctx.beginPath(); ctx.arc(wx, wy, wR, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "#FACC15";
          ctx.beginPath(); ctx.arc(wx, wy, wR * 0.72, 0, Math.PI * 2); ctx.fill();
        });
        const pin1x = w1x + Math.cos(ang) * wR * 0.45, pin1y = wy + Math.sin(ang) * wR * 0.45;
        const pin2x = w2x + Math.cos(ang) * wR * 0.45, pin2y = wy + Math.sin(ang) * wR * 0.45;
        ctx.strokeStyle = "#DC2626"; ctx.lineWidth = 18 * u;
        ctx.beginPath(); ctx.moveTo(pin1x, pin1y); ctx.lineTo(pin2x, pin2y); ctx.stroke();
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath(); ctx.arc(pin1x, pin1y, 7 * u, 0, Math.PI * 2); ctx.arc(pin2x, pin2y, 7 * u, 0, Math.PI * 2); ctx.fill();
      },
    };
  },
});
