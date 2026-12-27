/* N234 鼠标走到哪亮到哪预览样片：纯 Canvas 2D 确定性渲染（离屏遮罩模拟手电筒径向柔边）。 */
AVSLook.sample("N234", {
  duration: 5.6,
  create({ root, w, h, params: p }) {
    const { el, lerp } = AVSLook;
    const darkBg = p.darkBg || "#0B0C0E";
    root.style.background = darkBg;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    const g = cv.getContext("2d");
    cv.width = w; cv.height = h;
    // 离屏暗幕画布，避免动态 filter:blur
    const maskCv = document.createElement("canvas");
    maskCv.width = w; maskCv.height = h;
    const mg = maskCv.getContext("2d");

    const u = Math.min(w, h) / 1080;
    const fx = AVSLook.effects.N234.create();
    const FONT = '"Noto Sans SC", system-ui, -apple-system, sans-serif';

    function drawAttic(ctx) {
      // 暖黄斜顶阁楼背景
      const wall = ctx.createLinearGradient(0, 0, 0, h);
      wall.addColorStop(0, "#EBD39B");
      wall.addColorStop(1, "#D9B675");
      ctx.fillStyle = wall;
      ctx.fillRect(0, 0, w, h);

      // 斜顶木梁
      ctx.fillStyle = "#6B4226";
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w * 0.24, 0); ctx.lineTo(0, h * 0.36); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(w, 0); ctx.lineTo(w * 0.76, 0); ctx.lineTo(w, h * 0.36); ctx.closePath(); ctx.fill();
      // 地板
      ctx.fillStyle = "#8C5832";
      ctx.fillRect(0, h * 0.78, w, h * 0.22);
      ctx.fillStyle = "#704425";
      for (let i = 1; i <= 3; i++) ctx.fillRect(0, h * (0.78 + i * 0.055), w, 2 * u);

      // 1) 旧椅子（左侧 x=0.22, y=0.64）
      const cx = w * 0.22, cy = h * 0.64;
      ctx.fillStyle = "#5C3A21";
      ctx.beginPath(); ctx.roundRect(cx - 56 * u, cy - 82 * u, 16 * u, 160 * u, 4 * u); ctx.fill();
      ctx.beginPath(); ctx.roundRect(cx - 56 * u, cy + 16 * u, 118 * u, 18 * u, 6 * u); ctx.fill();
      ctx.beginPath(); ctx.roundRect(cx + 42 * u, cy + 28 * u, 16 * u, 96 * u, 4 * u); ctx.fill();
      ctx.beginPath(); ctx.roundRect(cx - 56 * u, cy + 28 * u, 16 * u, 96 * u, 4 * u); ctx.fill();
      ctx.fillStyle = "#B45309";
      ctx.beginPath(); ctx.roundRect(cx - 48 * u, cy + 4 * u, 98 * u, 16 * u, 6 * u); ctx.fill();

      // 2) 立式钢琴（中央 x=0.51, y=0.56）
      const px = w * 0.51, py = h * 0.56;
      ctx.fillStyle = "#2E1C14";
      ctx.beginPath(); ctx.roundRect(px - 150 * u, py - 110 * u, 300 * u, 280 * u, 10 * u); ctx.fill();
      // 琴键区
      ctx.fillStyle = "#FEF9EE";
      ctx.fillRect(px - 126 * u, py + 24 * u, 252 * u, 36 * u);
      ctx.fillStyle = "#1C1917";
      for (let k = 0; k < 10; k++) {
        if (k === 2 || k === 6) continue;
        ctx.fillRect(px - 114 * u + k * 24 * u, py + 24 * u, 12 * u, 22 * u);
      }
      // 乐谱架
      ctx.fillStyle = "#F5EBD6";
      ctx.fillRect(px - 52 * u, py - 68 * u, 104 * u, 74 * u);
      ctx.strokeStyle = "#8C7A62"; ctx.lineWidth = 2 * u;
      for (let l = 0; l < 4; l++) {
        ctx.beginPath(); ctx.moveTo(px - 40 * u, py - 50 * u + l * 14 * u); ctx.lineTo(px + 40 * u, py - 50 * u + l * 14 * u); ctx.stroke();
      }

      // 3) 垫子上睡着的猫（右侧 x=0.78, y=0.70）
      const mx = w * 0.78, my = h * 0.70;
      ctx.fillStyle = "#B91C1C";
      ctx.beginPath(); ctx.ellipse(mx, my + 48 * u, 118 * u, 34 * u, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#EA9043";
      ctx.beginPath(); ctx.ellipse(mx - 6 * u, my + 18 * u, 68 * u, 42 * u, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(mx + 48 * u, my + 2 * u, 34 * u, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(mx + 26 * u, my - 22 * u); ctx.lineTo(mx + 38 * u, my - 48 * u); ctx.lineTo(mx + 50 * u, my - 24 * u); ctx.fill();
      ctx.beginPath(); ctx.moveTo(mx + 52 * u, my - 22 * u); ctx.lineTo(mx + 68 * u, my - 48 * u); ctx.lineTo(mx + 76 * u, my - 16 * u); ctx.fill();
      // 闭眼睡觉弧线
      ctx.strokeStyle = "#451A03"; ctx.lineWidth = 3 * u;
      ctx.beginPath(); ctx.arc(mx + 44 * u, my + 2 * u, 8 * u, 0.2, Math.PI - 0.2); ctx.stroke();
      ctx.beginPath(); ctx.arc(mx + 64 * u, my + 2 * u, 8 * u, 0.2, Math.PI - 0.2); ctx.stroke();
    }

    return {
      facts: () => ({ interactive: true, states: 6 }),
      seek(t) {
        const s = fx.sample(t);
        g.setTransform(1, 0, 0, 1, 0, 0);
        // 先完整绘制底层暖黄斜顶阁楼
        drawAttic(g);

        // 在离屏画布画暗幕并用 destination-out 挖出柔和圆形手电筒
        const cx = s.px * w, cy = s.py * h;
        const maxR = Math.hypot(w, h) * 1.1;
        const rad = lerp(215 * u * s.r, maxR, s.reveal);
        mg.globalCompositeOperation = "source-over";
        mg.clearRect(0, 0, w, h);
        mg.fillStyle = darkBg;
        mg.fillRect(0, 0, w, h);
        if (rad > 2) {
          mg.globalCompositeOperation = "destination-out";
          const innerR = Math.max(1, rad - 64 * u);
          const hole = mg.createRadialGradient(cx, cy, innerR, cx, cy, rad);
          hole.addColorStop(0, "rgba(0,0,0,1)");
          hole.addColorStop(1, "rgba(0,0,0,0)");
          mg.fillStyle = hole;
          mg.beginPath(); mg.arc(cx, cy, rad, 0, Math.PI * 2); mg.fill();
        }
        g.drawImage(maskCv, 0, 0);

        // 顶部悬念大字（随全景揭晓平滑淡出）
        if (s.reveal < 0.96) {
          g.save();
          g.globalAlpha = 1 - s.reveal;
          g.fillStyle = "#F5F2EA";
          g.font = `900 ${78 * u}px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle";
          g.fillText(p.headline || "这里有什么", w / 2, h * 0.16);
          g.restore();
        }

        // 右上角状态徽标
        g.save();
        g.font = `900 ${22 * u}px ${FONT}`;
        const bw = g.measureText(s.badge).width + 40 * u;
        const bh = 46 * u;
        const bCol = s.state === "error" ? "#F87171" : s.reveal > 0.5 ? "#7C2D12" : "#FDE68A";
        g.beginPath(); g.roundRect(w - 56 * u - bw, 44 * u, bw, bh, bh / 2);
        g.fillStyle = s.reveal > 0.5 ? "rgba(255,255,255,0.76)" : "rgba(255,255,255,0.12)"; g.fill();
        g.strokeStyle = bCol; g.lineWidth = 2 * u; g.stroke();
        g.fillStyle = bCol; g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText(s.badge, w - 56 * u - bw / 2, 67 * u);
        g.restore();

        // 光标尖端（正好位于光斑圆心）
        if (s.reveal < 0.85) {
          const sx = s.err > 0 ? Math.sin(t * 50) * 10 * u * s.err : 0;
          g.save();
          g.translate(cx + sx, cy);
          g.scale(u * 1.15, u * 1.15);
          g.fillStyle = "#F8FAFC"; g.strokeStyle = "#111827"; g.lineWidth = 2.6;
          g.beginPath();
          g.moveTo(0, 0); g.lineTo(0, 28); g.lineTo(7, 22);
          g.lineTo(13, 33); g.lineTo(18, 30); g.lineTo(12, 19);
          g.lineTo(22, 18); g.closePath();
          g.fill(); g.stroke();
          g.restore();
        }
      },
    };
  },
});
