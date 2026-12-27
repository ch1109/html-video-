/* S223 悬挂牌戏：五张红背纸牌挂在细绳上，黄球撞响第一张后依次摆动翻面，露出“万事开头难”五个字。 */
AVSLook.sample("S223", {
  duration: 7,
  create({ root, w, h, params = {}, wide }) {
    const { ease, seg, lerp } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;
    const chars = [...String(params.headline || "万事开头难")].slice(0, 5);
    while (chars.length < 5) chars.push("·");

    return {
      facts: () => ({ id: "S223", cards: 5 }),
      seek(t) {
        ctx.fillStyle = "#F7F2E8";
        ctx.fillRect(0, 0, w, h);

        const ropeY = h * 0.28;
        ctx.strokeStyle = "#6B5B4E";
        ctx.lineWidth = 4 * u;
        ctx.beginPath();
        ctx.moveTo(w * 0.06, ropeY - 14 * u);
        ctx.quadraticCurveTo(w * 0.5, ropeY + 26 * u, w * 0.94, ropeY - 14 * u);
        ctx.stroke();

        const cardW = (wide ? 170 : 126) * u;
        const cardH = cardW * 1.38;
        const gap = (wide ? 28 : 16) * u;
        const totalW = cardW * 5 + gap * 4;
        const startX = (w - totalW) * 0.5 + cardW * 0.5;

        // 黄球飞入撞击第一张牌（0.2..1.1 飞入，1.1..2.0 弹落）
        const hitT = 1.1;
        const inK = seg(t, 0.2, hitT, ease.in);
        const outK = seg(t, hitT, 2.2, ease.out);
        const bx = t < hitT ? lerp(w * 0.02, startX - cardW * 0.55, inK) : lerp(startX - cardW * 0.55, w * 0.06, outK);
        const by = t < hitT ? lerp(ropeY + cardH * 0.55, ropeY + cardH * 0.6, inK) : lerp(ropeY + cardH * 0.6, h * 0.92, outK * outK);
        if (outK < 0.98) {
          ctx.fillStyle = "#F4B400";
          ctx.beginPath(); ctx.arc(bx, by, 26 * u, 0, Math.PI * 2); ctx.fill();
        }

        // 五张挂牌依次摆动翻面
        chars.forEach((ch, i) => {
          const cx = startX + i * (cardW + gap);
          const sag = Math.sin(((i + 0.5) / 5) * Math.PI) * 16 * u;
          const topY = ropeY + sag;
          const t0 = hitT + i * 0.42;
          const flipK = seg(t, t0, t0 + 0.72, ease.io);
          const swing = t > t0 ? Math.sin((t - t0) * 6.2) * Math.exp(-(t - t0) * 1.4) * 0.14 : 0;
          const scaleX = Math.cos(flipK * Math.PI);
          const front = flipK >= 0.5;

          ctx.save();
          ctx.translate(cx, topY);
          ctx.rotate(swing);
          // 吊绳与夹子
          ctx.strokeStyle = "#8B7765";
          ctx.lineWidth = 3 * u;
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 34 * u); ctx.stroke();

          ctx.translate(0, 34 * u + cardH * 0.5);
          ctx.scale(Math.max(0.04, Math.abs(scaleX)), 1);

          ctx.fillStyle = front ? "#FFFDF8" : "#C9332B";
          ctx.strokeStyle = front ? "#D9CBB8" : "#8F1F19";
          ctx.lineWidth = 4 * u;
          ctx.beginPath();
          ctx.roundRect(-cardW * 0.5, -cardH * 0.5, cardW, cardH, 14 * u);
          ctx.fill();
          ctx.stroke();

          if (!front) {
            ctx.strokeStyle = "rgba(255, 224, 194, 0.55)";
            ctx.lineWidth = 3 * u;
            ctx.beginPath();
            ctx.roundRect(-cardW * 0.38, -cardH * 0.38, cardW * 0.76, cardH * 0.76, 8 * u);
            ctx.stroke();
          } else {
            ctx.fillStyle = "#1E1B18";
            ctx.font = `900 ${Math.round(cardW * 0.54)}px -apple-system, "PingFang SC", "Noto Sans SC", sans-serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(ch, 0, 2 * u);
          }
          ctx.restore();
        });
      },
    };
  },
});
