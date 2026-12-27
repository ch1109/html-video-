/* S177 卡牌对战：一张红色菱形牌飞入牌桌，翻面后向对手蓝牌撞去，黄色爆裂和“-3”在两牌相遇时弹出。 */
AVSLook.sample("S177", {
  duration: 7,
  create({ root, w, h }) {
    const { ease, seg, lerp } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    const drawCard = (cx, cy, cw, ch, bg, sym, scaleX = 1) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(Math.max(0.05, Math.abs(scaleX)), 1);
      ctx.fillStyle = bg;
      ctx.strokeStyle = "#F8FAFC";
      ctx.lineWidth = 6 * u;
      ctx.beginPath(); ctx.roundRect(-cw * 0.5, -ch * 0.5, cw, ch, 16 * u); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#FFFFFF";
      ctx.font = `900 ${Math.round(64 * u)}px -apple-system, sans-serif`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(sym, 0, 0);
      ctx.restore();
    };

    return {
      facts: () => ({ id: "S177", dmg: -3 }),
      seek(t) {
        ctx.fillStyle = "#162A24";
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "rgba(255,255,255,0.12)";
        ctx.lineWidth = 3 * u;
        ctx.beginPath(); ctx.moveTo(w * 0.1, h * 0.5); ctx.lineTo(w * 0.9, h * 0.5); ctx.stroke();

        const cw = 180 * u, ch = 250 * u;
        // 对手蓝牌（上方，撞击后震动）
        const hitK = seg(t, 4.0, 4.6, ease.out);
        const shake = Math.sin(hitK * Math.PI * 5) * (1 - hitK) * 18 * u;
        drawCard(w * 0.5 + shake, h * 0.28, cw, ch, "#2563EB", "♠", 1);

        // 红菱形牌：0.3..1.6 飞入下方 -> 1.8..2.9 翻面 -> 3.2..4.0 撞击蓝牌 -> 4.0..5.2 回弹落位
        const inK = seg(t, 0.3, 1.6, ease.out5);
        const flipK = seg(t, 1.8, 2.9, ease.io);
        const atkK = seg(t, 3.2, 4.0, ease.in) - seg(t, 4.0, 5.2, ease.out);
        const rx = lerp(w * 0.12, w * 0.5, inK);
        const ry = lerp(h * 0.92, h * 0.72, inK) - atkK * h * 0.30;
        const scX = Math.cos(flipK * Math.PI);
        drawCard(rx, ry, cw, ch, flipK < 0.5 ? "#7F1D1D" : "#DC2626", flipK < 0.5 ? "✦" : "♦", scX);

        // 碰撞黄色爆裂与“-3”
        const boomK = seg(t, 3.95, 5.5, ease.out);
        if (boomK > 0.01 && boomK < 0.99) {
          const mx = w * 0.5, my = h * 0.44;
          ctx.save();
          ctx.globalAlpha = 1 - boomK;
          ctx.fillStyle = "#FACC15";
          ctx.beginPath();
          for (let i = 0; i < 16; i++) {
            const a = (i / 16) * Math.PI * 2;
            const r = (i % 2 === 0 ? 115 : 52) * u * (0.4 + boomK * 0.85);
            if (i === 0) ctx.moveTo(mx + Math.cos(a) * r, my + Math.sin(a) * r);
            else ctx.lineTo(mx + Math.cos(a) * r, my + Math.sin(a) * r);
          }
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = "#991B1B";
          ctx.font = `900 ${Math.round(68 * u)}px -apple-system, sans-serif`;
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText("-3", mx, my - boomK * 40 * u);
          ctx.restore();
        }
      },
    };
  },
});
