/* S174 类幸存者割草：中央小人被无数像素怪包围，三把蓝白飞刃绕身转，黄色冲击圈扩散，血块和伤害数字四处跳。 */
AVSLook.sample("S174", {
  duration: 8,
  create({ root, w, h }) {
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    return {
      facts: () => ({ id: "S174", blades: 3 }),
      seek(t) {
        ctx.fillStyle = "#162019";
        ctx.fillRect(0, 0, w, h);

        const cx = w * 0.5, cy = h * 0.5;
        // 黄色冲击圈周期扩散
        const ringK = (t * 0.75) % 1;
        ctx.strokeStyle = `rgba(250, 204, 21, ${1 - ringK})`;
        ctx.lineWidth = 7 * u;
        ctx.beginPath(); ctx.arc(cx, cy, (55 + ringK * 280) * u, 0, Math.PI * 2); ctx.stroke();

        // 像素怪潮涌向中央
        for (let i = 0; i < 36; i++) {
          const ang = (i / 36) * Math.PI * 2 + Math.sin(i) * 0.2;
          const dist = (430 - ((t * 90 + i * 37) % 300)) * u;
          const mx = cx + Math.cos(ang) * dist;
          const my = cy + Math.sin(ang) * dist;
          ctx.fillStyle = i % 3 === 0 ? "#84CC16" : "#A855F7";
          ctx.fillRect(mx - 12 * u, my - 12 * u, 24 * u, 24 * u);
        }

        // 三把蓝白飞刃高速绕身旋转
        const orbitR = 148 * u;
        for (let b = 0; b < 3; b++) {
          const a = t * 5.2 + (b * Math.PI * 2) / 3;
          const bx = cx + Math.cos(a) * orbitR;
          const by = cy + Math.sin(a) * orbitR;
          ctx.save();
          ctx.translate(bx, by);
          ctx.rotate(a + Math.PI * 0.5);
          ctx.fillStyle = "#38BDF8";
          ctx.beginPath();
          ctx.moveTo(28 * u, 0); ctx.lineTo(-18 * u, -12 * u); ctx.lineTo(-10 * u, 0); ctx.lineTo(-18 * u, 12 * u);
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(-10 * u, -3 * u, 28 * u, 6 * u);
          ctx.restore();
        }

        // 飞溅像素块与跳动伤害数字
        for (let i = 0; i < 10; i++) {
          const local = (t * 2.2 + i * 0.37) % 1;
          const ang = i * 0.63 + Math.floor(t * 2.2 + i * 0.37);
          const r = (130 + local * 95) * u;
          const px = cx + Math.cos(ang) * r;
          const py = cy + Math.sin(ang) * r - local * 32 * u;
          ctx.fillStyle = `rgba(239, 68, 68, ${1 - local})`;
          ctx.fillRect(px - 5 * u, py - 5 * u, 10 * u, 10 * u);
          ctx.fillStyle = `rgba(254, 240, 138, ${1 - local})`;
          ctx.font = `800 ${Math.round(24 * u)}px ui-monospace, monospace`;
          ctx.textAlign = "center";
          ctx.fillText(`-${25 + (i % 4) * 15}`, px, py - 14 * u);
        }

        // 中央主角小人
        ctx.fillStyle = "#F8FAFC";
        ctx.beginPath(); ctx.arc(cx, cy - 14 * u, 16 * u, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#3B82F6";
        ctx.beginPath(); ctx.roundRect(cx - 18 * u, cy + 2 * u, 36 * u, 34 * u, 8 * u); ctx.fill();
      },
    };
  },
});
