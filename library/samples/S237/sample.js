/* S237 环形声纹盘：黑底圆盘像被声音刻下三层短线，白色扫描针绕中央“3”转动，低、中、高三圈各有不同颜色。 */
AVSLook.sample("S237", {
  duration: 8,
  create({ root, w, h }) {
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    const rings = [
      { r: 165, count: 48, color: "#FF6B6B", baseLen: 22, amp: 24, freq: 3 },
      { r: 265, count: 64, color: "#FFD166", baseLen: 26, amp: 30, freq: 5 },
      { r: 368, count: 84, color: "#38BDF8", baseLen: 20, amp: 28, freq: 8 },
    ];

    return {
      facts: () => ({ id: "S237", rings: 3 }),
      seek(t) {
        ctx.fillStyle = "#090A0F";
        ctx.fillRect(0, 0, w, h);

        const cx = w * 0.5, cy = h * 0.5;
        const scaleFit = Math.min(w, h) / 1080;
        const needleAng = -Math.PI / 2 + (t / 4) * Math.PI * 2;

        // 唱片底盘与细槽
        ctx.fillStyle = "#11131C";
        ctx.beginPath(); ctx.arc(cx, cy, 430 * scaleFit, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.08)";
        ctx.lineWidth = 2 * u;
        rings.forEach((rg) => {
          ctx.beginPath(); ctx.arc(cx, cy, rg.r * scaleFit, 0, Math.PI * 2); ctx.stroke();
        });

        // 三层分色声纹短线
        ctx.lineCap = "round";
        rings.forEach((rg, ri) => {
          for (let i = 0; i < rg.count; i++) {
            const ang = (i / rg.count) * Math.PI * 2 - Math.PI / 2;
            const diff = Math.abs(Math.atan2(Math.sin(ang - needleAng), Math.cos(ang - needleAng)));
            const boost = Math.exp(-Math.pow(diff / 0.35, 2));
            const energy = 0.4 + 0.6 * Math.abs(Math.sin(i * 0.7 + ri * 1.9 + Math.sin(i * 0.3) * 2));
            const len = (rg.baseLen + rg.amp * energy * (0.65 + 0.85 * boost)) * scaleFit;
            const r0 = rg.r * scaleFit;
            ctx.strokeStyle = rg.color;
            ctx.globalAlpha = 0.42 + 0.58 * boost;
            ctx.lineWidth = (3.4 + boost * 2.2) * u;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(ang) * (r0 - len * 0.35), cy + Math.sin(ang) * (r0 - len * 0.35));
            ctx.lineTo(cx + Math.cos(ang) * (r0 + len * 0.65), cy + Math.sin(ang) * (r0 + len * 0.65));
            ctx.stroke();
          }
        });
        ctx.globalAlpha = 1;

        // 白色扫描针
        ctx.strokeStyle = "#FFFFFF";
        ctx.lineWidth = 4 * u;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(needleAng) * 78 * scaleFit, cy + Math.sin(needleAng) * 78 * scaleFit);
        ctx.lineTo(cx + Math.cos(needleAng) * 425 * scaleFit, cy + Math.sin(needleAng) * 425 * scaleFit);
        ctx.stroke();

        // 中央数字“3”
        ctx.fillStyle = "#171A26";
        ctx.beginPath(); ctx.arc(cx, cy, 74 * scaleFit, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.3)";
        ctx.lineWidth = 2.5 * u;
        ctx.stroke();
        ctx.fillStyle = "#FFFFFF";
        ctx.font = `900 ${Math.round(78 * scaleFit)}px -apple-system, "PingFang SC", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("3", cx, cy + 3 * u);
      },
    };
  },
});
