/* S165 钓鱼休闲：黄昏湖边一个人安静垂钓，浮标忽然一沉，黄色感叹号跳出，鱼被提离水面。 */
AVSLook.sample("S165", {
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
      facts: () => ({ id: "S165", biteAt: 2.8 }),
      seek(t) {
        const waterY = h * 0.62;
        const sky = ctx.createLinearGradient(0, 0, 0, waterY);
        sky.addColorStop(0, "#312E81");
        sky.addColorStop(0.6, "#C2410C");
        sky.addColorStop(1, "#FDBA74");
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, waterY);

        // 夕阳
        ctx.fillStyle = "#FEF08A";
        ctx.beginPath(); ctx.arc(w * 0.68, waterY - 40 * u, 74 * u, 0, Math.PI * 2); ctx.fill();

        // 湖面
        const lake = ctx.createLinearGradient(0, waterY, 0, h);
        lake.addColorStop(0, "#9A3412");
        lake.addColorStop(1, "#1E1B4B");
        ctx.fillStyle = lake;
        ctx.fillRect(0, waterY, w, h - waterY);

        // 左侧木栈桥与垂钓者
        ctx.fillStyle = "#291D1A";
        ctx.fillRect(0, waterY - 22 * u, w * 0.30, 26 * u);
        const px = w * 0.24, py = waterY - 22 * u;
        ctx.beginPath(); ctx.arc(px, py - 76 * u, 20 * u, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.roundRect(px - 20 * u, py - 54 * u, 40 * u, 54 * u, 10 * u); ctx.fill();

        const biteK = seg(t, 2.8, 3.25, ease.in);
        const pullK = seg(t, 3.6, 5.4, ease.out5);

        // 鱼竿与鱼线
        const tipX = px + lerp(210, 175, pullK) * u;
        const tipY = py - lerp(120, 195, pullK) * u;
        ctx.strokeStyle = "#1E1B18"; ctx.lineWidth = 6 * u; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(px + 12 * u, py - 32 * u); ctx.quadraticCurveTo(px + 110 * u, py - 95 * u, tipX, tipY); ctx.stroke();

        const bobX = w * 0.60;
        const bobY = waterY + 26 * u + Math.sin(t * 3) * 4 * u + biteK * 28 * u - pullK * 210 * u;
        ctx.strokeStyle = "rgba(255,255,255,0.65)"; ctx.lineWidth = 2.2 * u;
        ctx.beginPath(); ctx.moveTo(tipX, tipY); ctx.lineTo(bobX, bobY); ctx.stroke();

        // 浮标
        if (pullK < 0.1) {
          ctx.fillStyle = "#EF4444";
          ctx.beginPath(); ctx.arc(bobX, bobY, 10 * u, 0, Math.PI * 2); ctx.fill();
        }

        // 咬钩水面涟漪 + 黄色感叹号
        const exK = seg(t, 2.9, 3.5, ease.back) * (1 - seg(t, 4.4, 5.0, ease.out));
        if (exK > 0.01) {
          ctx.strokeStyle = `rgba(254, 240, 138, ${exK})`;
          ctx.lineWidth = 4 * u;
          ctx.beginPath(); ctx.ellipse(bobX, waterY + 26 * u, 56 * u * exK, 14 * u * exK, 0, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = "#FACC15";
          ctx.font = `900 ${Math.round(86 * u * exK)}px -apple-system, sans-serif`;
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText("!", px + 24 * u, py - 145 * u);
        }

        // 大鱼提离水面
        if (pullK > 0.05) {
          ctx.save();
          ctx.translate(bobX, bobY);
          ctx.rotate(-0.4 + Math.sin(t * 14) * 0.12);
          ctx.fillStyle = "#38BDF8";
          ctx.beginPath(); ctx.ellipse(0, 0, 44 * u, 22 * u, 0, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.moveTo(-36 * u, 0); ctx.lineTo(-64 * u, -20 * u); ctx.lineTo(-64 * u, 20 * u); ctx.closePath(); ctx.fill();
          ctx.restore();
        }
      },
    };
  },
});
