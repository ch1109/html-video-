/* S107 万圣节搞怪：深紫向焦橙渐变的万圣夜空下，圆胖发光南瓜灯此起彼伏蹦跳、蝙蝠剪影掠过满月，搭配粗边手写搞怪字。 */
AVSLook.sample("S107", {
  duration: 8,
  create({ root, w, h, params = {} }) {
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;
    const headline = String(params.headline || "不给糖就捣蛋");

    const drawPumpkin = (cx, cy, r) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = "#3F6212";
      ctx.fillRect(-8 * u, -r * 1.15, 16 * u, r * 0.35);
      ctx.fillStyle = "#EA580C";
      ctx.beginPath(); ctx.ellipse(-r * 0.35, 0, r * 0.68, r * 0.85, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(r * 0.35, 0, r * 0.68, r * 0.85, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#F97316";
      ctx.beginPath(); ctx.ellipse(0, 0, r * 0.62, r * 0.88, 0, 0, Math.PI * 2); ctx.fill();
      // 发光五官
      ctx.fillStyle = "#FEF08A";
      ctx.beginPath(); ctx.moveTo(-r * 0.35, -r * 0.12); ctx.lineTo(-r * 0.12, -r * 0.34); ctx.lineTo(-r * 0.06, -r * 0.08); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(r * 0.35, -r * 0.12); ctx.lineTo(r * 0.12, -r * 0.34); ctx.lineTo(r * 0.06, -r * 0.08); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(0, r * 0.18, r * 0.38, 0.1 * Math.PI, 0.9 * Math.PI); ctx.fill();
      ctx.restore();
    };

    const drawBat = (x, y, s, flap) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = "#180B24";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-s * 0.6, -s * (0.5 + flap * 0.4), -s, s * 0.1);
      ctx.quadraticCurveTo(-s * 0.45, s * 0.25, 0, s * 0.32);
      ctx.quadraticCurveTo(s * 0.45, s * 0.25, s, s * 0.1);
      ctx.quadraticCurveTo(s * 0.6, -s * (0.5 + flap * 0.4), 0, 0);
      ctx.fill();
      ctx.restore();
    };

    return {
      facts: () => ({ id: "S107", pumpkins: 3 }),
      seek(t) {
        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, "#240B3B");
        bg.addColorStop(0.68, "#581C4F");
        bg.addColorStop(1, "#C2410C");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // 满月
        ctx.fillStyle = "#FEF3C7";
        ctx.beginPath(); ctx.arc(w * 0.72, h * 0.24, 108 * u, 0, Math.PI * 2); ctx.fill();

        // 掠月蝙蝠
        for (let i = 0; i < 4; i++) {
          const bx = ((t * 170 + i * 260) % (w + 200)) - 100;
          const by = h * 0.20 + Math.sin(t * 2.5 + i * 1.6) * 48 * u;
          drawBat(bx, by, (28 + (i % 2) * 10) * u, Math.sin(t * 12 + i));
        }

        // 三只此起彼伏蹦跳的南瓜灯
        [0.24, 0.50, 0.76].forEach((nx, i) => {
          const hop = Math.abs(Math.sin(t * 3.2 + i * 1.1));
          drawPumpkin(w * nx, h * 0.76 - hop * 95 * u, (68 + (i === 1 ? 16 : 0)) * u);
        });

        // 粗边手写搞怪字
        ctx.save();
        ctx.font = `900 ${Math.round(78 * u)}px -apple-system, "PingFang SC", "Noto Sans SC", sans-serif`;
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.lineWidth = 14 * u;
        ctx.strokeStyle = "#1E0930";
        ctx.strokeText(headline, w * 0.5, h * 0.44);
        ctx.fillStyle = "#FDE047";
        ctx.fillText(headline, w * 0.5, h * 0.44);
        ctx.restore();
      },
    };
  },
});
