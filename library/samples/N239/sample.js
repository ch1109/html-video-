/* N239 拉一下看从前和现在预览样片：纯 Canvas 2D 确定性渲染，完全共享河岸与拱桥几何坐标。 */
AVSLook.sample("N239", {
  duration: 5.6,
  create({ root, w, h, params: p }) {
    const { el, clamp } = AVSLook;
    root.style.background = "#CFE3EA";
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    const g = cv.getContext("2d");
    cv.width = w; cv.height = h;
    const u = Math.min(w, h) / 1080;
    const fx = AVSLook.effects.N239.create();
    const FONT = '"Noto Sans SC", system-ui, -apple-system, sans-serif';
    const leftLabel = p.leftLabel || "从前";
    const rightLabel = p.rightLabel || "现在";

    // 共享同一组几何坐标，仅按 isPresent 切换配色与局部物件
    function drawScene(isPresent, t) {
      // 天空
      g.fillStyle = isPresent ? "#CFE3EA" : "#B9AE9C";
      g.fillRect(0, 0, w, h);

      // 远山（完全相同坐标）
      g.fillStyle = isPresent ? "#87B5B8" : "#968E80";
      g.beginPath();
      g.moveTo(0, h * 0.56);
      g.lineTo(w * 0.18, h * 0.40);
      g.lineTo(w * 0.38, h * 0.52);
      g.lineTo(w * 0.62, h * 0.36);
      g.lineTo(w * 0.84, h * 0.49);
      g.lineTo(w, h * 0.38);
      g.lineTo(w, h * 0.62);
      g.lineTo(0, h * 0.62);
      g.closePath(); g.fill();

      // 河水（完全相同地平线）
      g.fillStyle = isPresent ? "#6FB3BE" : "#7C776B";
      g.fillRect(0, h * 0.60, w, h * 0.40);

      // 左岸地形（同一坐标）
      g.fillStyle = isPresent ? "#6E9F58" : "#8F8573";
      g.beginPath();
      g.moveTo(0, h * 0.58);
      g.lineTo(w * 0.48, h * 0.58);
      g.lineTo(w * 0.40, h * 0.72);
      g.lineTo(0, h * 0.76);
      g.closePath(); g.fill();

      // 两孔拱桥（完全共享坐标）
      const bridgeY = h * 0.62;
      g.fillStyle = isPresent ? "#E8E2D5" : "#A69E90";
      g.fillRect(w * 0.32, bridgeY - 22 * u, w * 0.68, 56 * u);
      // 桥孔遮出水面
      g.fillStyle = isPresent ? "#6FB3BE" : "#7C776B";
      g.beginPath(); g.arc(w * 0.54, bridgeY + 34 * u, 68 * u, Math.PI, 0); g.fill();
      g.beginPath(); g.arc(w * 0.76, bridgeY + 34 * u, 68 * u, Math.PI, 0); g.fill();

      if (!isPresent) {
        // 从前：左岸三根冒烟高烟囱 + 旧厂房
        g.fillStyle = "#6B655B";
        g.fillRect(w * 0.14, h * 0.48, w * 0.24, h * 0.12);
        [0.19, 0.25, 0.31].forEach((fx0, i) => {
          const cx = w * fx0;
          const topY = h * 0.50 - (220 + i * 24) * u;
          g.fillStyle = "#59534A";
          g.fillRect(cx - 16 * u, topY, 32 * u, h * 0.50 - topY);
          // 确定性右飘浓烟
          g.fillStyle = "rgba(110,104,95,0.65)";
          for (let k = 0; k < 4; k++) {
            const sx = cx + (28 + k * 44) * u + Math.sin(t * 1.5 + k + i) * 8 * u;
            const sy = topY - (16 + k * 14) * u;
            g.beginPath(); g.arc(sx, sy, (20 + k * 12) * u, 0, Math.PI * 2); g.fill();
          }
        });
      } else {
        // 现在：同位置长出成片绿树 + 步道与两名散步的人
        const trees = [
          { x: 0.14, r: 58 }, { x: 0.21, r: 74 }, { x: 0.28, r: 62 }, { x: 0.35, r: 52 },
        ];
        trees.forEach((tr) => {
          const tx = w * tr.x, ty = h * 0.58;
          g.fillStyle = "#6B4423";
          g.fillRect(tx - 8 * u, ty - 56 * u, 16 * u, 60 * u);
          g.fillStyle = "#4D8B4C";
          g.beginPath(); g.arc(tx, ty - 84 * u, tr.r * u, 0, Math.PI * 2); g.fill();
        });
        // 步道与散步小人
        g.fillStyle = "#EFE9D8";
        g.fillRect(0, h * 0.64, w * 0.42, 18 * u);
        [0.16, 0.24].forEach((px0, i) => {
          const px = w * px0, py = h * 0.63;
          g.fillStyle = i === 0 ? "#E11D48" : "#2563EB";
          g.fillRect(px - 6 * u, py - 34 * u, 12 * u, 30 * u);
          g.fillStyle = "#1E293B";
          g.beginPath(); g.arc(px, py - 44 * u, 8 * u, 0, Math.PI * 2); g.fill();
        });
      }
    }

    return {
      facts: () => ({ interactive: true, states: 6 }),
      seek(t) {
        const s = fx.sample(t);
        const lineX = s.line * w + (s.err > 0 ? Math.sin(t * 50) * 10 * u * s.err : 0);
        g.setTransform(1, 0, 0, 1, 0, 0);

        // 左半裁切渲染“从前”
        g.save();
        g.beginPath(); g.rect(0, 0, lineX, h); g.clip();
        drawScene(false, t);
        g.restore();

        // 右半裁切渲染“现在”
        g.save();
        g.beginPath(); g.rect(lineX, 0, w - lineX, h); g.clip();
        drawScene(true, t);
        g.restore();

        // 左上/右上标签（竖线靠近时平滑避让隐去）
        const leftAlpha = clamp((lineX - 180 * u) / (110 * u));
        const rightAlpha = clamp((w - lineX - 180 * u) / (110 * u));
        if (leftAlpha > 0.04) {
          g.save(); g.globalAlpha = leftAlpha;
          g.beginPath(); g.roundRect(42 * u, 42 * u, 148 * u, 68 * u, 16 * u);
          g.fillStyle = "rgba(24,24,27,0.52)"; g.fill();
          g.fillStyle = "#FFFFFF"; g.font = `900 ${36 * u}px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle";
          g.fillText(leftLabel, 116 * u, 77 * u);
          g.restore();
        }
        if (rightAlpha > 0.04) {
          g.save(); g.globalAlpha = rightAlpha;
          g.beginPath(); g.roundRect(w - 190 * u, 42 * u, 148 * u, 68 * u, 16 * u);
          g.fillStyle = "rgba(24,24,27,0.52)"; g.fill();
          g.fillStyle = "#FFFFFF"; g.font = `900 ${36 * u}px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle";
          g.fillText(rightLabel, w - 116 * u, 77 * u);
          g.restore();
        }

        // 顶部状态胶囊
        g.save();
        g.font = `900 ${22 * u}px ${FONT}`;
        const bw = g.measureText(s.badge).width + 40 * u;
        const bh = 46 * u;
        g.beginPath(); g.roundRect(w / 2 - bw / 2, h - 86 * u, bw, bh, bh / 2);
        g.fillStyle = s.state === "error" ? "rgba(220,38,38,0.86)" : "rgba(15,23,42,0.68)"; g.fill();
        g.fillStyle = "#FFFFFF"; g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText(s.badge, w / 2, h - 63 * u);
        g.restore();

        // 白色分隔竖线与直径 84 箭头圆钮
        const knobY = h * 0.54;
        g.save();
        g.fillStyle = s.err > 0.1 ? "#FEE2E2" : "#FFFFFF";
        g.fillRect(lineX - 3 * u, 0, 6 * u, h);
        g.shadowColor = "rgba(0,0,0,0.28)";
        g.shadowBlur = 16 * u; g.shadowOffsetY = 4 * u;
        g.beginPath(); g.arc(lineX, knobY, 42 * u, 0, Math.PI * 2);
        g.fillStyle = s.err > 0.1 ? "#EF4444" : "#FFFFFF"; g.fill();
        g.shadowColor = "transparent";
        g.strokeStyle = s.err > 0.1 ? "#FFFFFF" : "#1E293B";
        g.lineWidth = 4 * u; g.lineCap = "round"; g.lineJoin = "round";
        // 左箭头
        g.beginPath(); g.moveTo(lineX - 10 * u, knobY - 12 * u); g.lineTo(lineX - 22 * u, knobY); g.lineTo(lineX - 10 * u, knobY + 12 * u); g.stroke();
        // 右箭头
        g.beginPath(); g.moveTo(lineX + 10 * u, knobY - 12 * u); g.lineTo(lineX + 22 * u, knobY); g.lineTo(lineX + 10 * u, knobY + 12 * u); g.stroke();
        g.restore();

        // 光标始终连在圆钮上同步拖动
        if (s.state !== "idle") {
          g.save();
          g.translate(lineX + 14 * u, knobY + 16 * u);
          g.scale(u * 1.15, u * 1.15);
          g.fillStyle = "#111827"; g.strokeStyle = "#FFFFFF"; g.lineWidth = 2.6;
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
