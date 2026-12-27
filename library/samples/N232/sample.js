/* N232 往下滚就潜到海底预览样片：纯 Canvas 2D 确定性渲染，零随机零外链。 */
AVSLook.sample("N232", {
  duration: 6.0,
  create({ root, w, h, params: p, tall }) {
    const { el, lerp, clamp } = AVSLook;
    root.style.background = "#050B14";
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    const g = cv.getContext("2d");
    cv.width = w; cv.height = h;
    const u = Math.min(w, h) / 1080;
    const fx = AVSLook.effects.N232.create();
    const FONT = '"Noto Sans SC", system-ui, -apple-system, sans-serif';
    const maxDepth = Number(p.maxDepth || 4000);
    const totalScroll = h * 3.2;

    const hexToRgb = (hex) => [
      parseInt(hex.slice(1, 3), 16),
      parseInt(hex.slice(3, 5), 16),
      parseInt(hex.slice(5, 7), 16),
    ];
    const mixCol = (c1, c2, k) => {
      const a = hexToRgb(c1), b = hexToRgb(c2), t = clamp(k);
      return `rgb(${Math.round(lerp(a[0], b[0], t))},${Math.round(lerp(a[1], b[1], t))},${Math.round(lerp(a[2], b[2], t))})`;
    };
    const waterColor = (d) => d < 0.5 ? mixCol("#7CC0D6", "#1F5C7A", d * 2) : mixCol("#1F5C7A", "#050B14", (d - 0.5) * 2);

    // 确定性 14 条小鱼位置
    const fish = Array.from({ length: 14 }, (_, i) => ({
      x: 0.14 + ((i * 73) % 72) / 100,
      y: h * 0.72 + ((i * 41) % 340) * u,
      r: (10 + (i % 4) * 4) * u,
      phase: i * 0.9,
    }));

    return {
      facts: () => ({ interactive: true, states: 6 }),
      seek(t) {
        const s = fx.sample(t);
        const scrollY = s.depth * totalScroll + (s.err > 0 ? Math.sin(t * 48) * 14 * u * s.err : 0);
        const wc = waterColor(s.depth);
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.fillStyle = wc;
        g.fillRect(0, 0, w, h);

        // 随滚动条同步上移的整页世界
        g.save();
        g.translate(0, -scrollY);

        // 海面天空 + 太阳 + 小船
        const surfaceY = h * 0.42;
        g.fillStyle = "#CFE6EE";
        g.fillRect(0, -h, w, surfaceY + h);
        g.fillStyle = "#FDE047";
        g.beginPath(); g.arc(w * 0.76, h * 0.18, 62 * u, 0, Math.PI * 2); g.fill();
        // 波浪海面交界
        g.fillStyle = "#7CC0D6";
        g.beginPath();
        g.moveTo(0, surfaceY);
        for (let x = 0; x <= w; x += 24) {
          g.lineTo(x, surfaceY + Math.sin(x * 0.015 + t * 2.2) * 8 * u);
        }
        g.lineTo(w, surfaceY + h * 0.6); g.lineTo(0, surfaceY + h * 0.6); g.closePath();
        g.fill();
        // 小船
        const bx = w * 0.42, by = surfaceY - 12 * u;
        g.fillStyle = "#7C2D12";
        g.beginPath();
        g.moveTo(bx - 76 * u, by); g.lineTo(bx + 76 * u, by);
        g.lineTo(bx + 52 * u, by + 30 * u); g.lineTo(bx - 52 * u, by + 30 * u); g.closePath();
        g.fill();
        g.fillStyle = "#FFFFFF";
        g.beginPath(); g.moveTo(bx, by); g.lineTo(bx, by - 96 * u); g.lineTo(bx + 58 * u, by - 22 * u); g.closePath(); g.fill();

        // 浅海：14 条小鱼群
        fish.forEach((f) => {
          const fxPos = w * f.x + Math.sin(t * 1.8 + f.phase) * 18 * u;
          g.fillStyle = "#E0F2FE";
          g.beginPath(); g.ellipse(fxPos, f.y, f.r * 1.8, f.r, 0, 0, Math.PI * 2); g.fill();
          g.beginPath();
          g.moveTo(fxPos - f.r * 1.6, f.y);
          g.lineTo(fxPos - f.r * 2.6, f.y - f.r * 0.7);
          g.lineTo(fxPos - f.r * 2.6, f.y + f.r * 0.7);
          g.closePath(); g.fill();
        });

        // 中海：左侧海龟
        const tx = w * 0.30, ty = totalScroll * 0.44 + h * 0.42;
        g.save();
        g.translate(tx, ty);
        g.fillStyle = "#3F7A6A";
        g.beginPath(); g.ellipse(0, 0, 88 * u, 54 * u, -0.08, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#6BB39B";
        g.beginPath(); g.ellipse(98 * u, -10 * u, 28 * u, 20 * u, 0.1, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.ellipse(32 * u, 54 * u, 22 * u, 42 * u, 0.4, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.ellipse(-42 * u, 46 * u, 16 * u, 30 * u, -0.4, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#FFFFFF"; g.font = `400 ${24 * u}px ${FONT}`; g.textAlign = "left";
        g.fillText("1200m · 海龟带", 140 * u, 0);
        g.restore();

        // 深海：右侧抹香鲸
        const wx = w * 0.64, wy = totalScroll * 0.72 + h * 0.45;
        g.save();
        g.translate(wx, wy);
        g.fillStyle = "#2A3E52";
        g.beginPath(); g.roundRect(-150 * u, -52 * u, 250 * u, 108 * u, [46 * u, 22 * u, 36 * u, 42 * u]); g.fill();
        g.beginPath(); g.moveTo(92 * u, 0); g.lineTo(176 * u, -44 * u); g.lineTo(164 * u, 44 * u); g.closePath(); g.fill();
        g.fillStyle = "#94A3B8"; g.font = `400 ${24 * u}px ${FONT}`; g.textAlign = "right";
        g.fillText("2600m · 抹香鲸", -180 * u, 0);
        g.restore();

        // 海底：沙床 + 半埋沉船船头 + 发光鱼微光
        const bedY = totalScroll + h * 0.80;
        g.fillStyle = "#0A1019";
        g.fillRect(0, bedY, w, h * 0.4);
        // 沉船船头轮廓
        const sx = w * 0.62, sy = bedY + 24 * u;
        g.fillStyle = "#26313E";
        g.beginPath();
        g.moveTo(sx - 180 * u, sy + 20 * u);
        g.lineTo(sx - 30 * u, sy - 110 * u);
        g.lineTo(sx + 160 * u, sy - 64 * u);
        g.lineTo(sx + 180 * u, sy + 60 * u);
        g.closePath(); g.fill();
        // 发光鱼与光点照亮船头一侧
        const lx = sx - 132 * u, ly = sy - 92 * u;
        const glow = g.createRadialGradient(lx + 42 * u, ly + 10 * u, 6 * u, lx + 42 * u, ly + 10 * u, 230 * u);
        glow.addColorStop(0, "rgba(253,230,138,0.85)");
        glow.addColorStop(0.45, "rgba(125,211,252,0.22)");
        glow.addColorStop(1, "rgba(5,11,20,0)");
        g.fillStyle = glow;
        g.beginPath(); g.arc(lx + 42 * u, ly + 10 * u, 230 * u, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#1E293B";
        g.beginPath(); g.ellipse(lx, ly, 32 * u, 20 * u, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#FEF08A";
        g.beginPath(); g.arc(lx + 42 * u, ly - 10 * u, 10 * u, 0, Math.PI * 2); g.fill();
        g.restore();

        // 左上角深度读数（始终清晰固定）
        const curDepth = Math.round(s.depth * maxDepth);
        const uiInk = s.depth > 0.35 ? "#F1F5F9" : "#0F172A";
        g.save();
        g.beginPath(); g.roundRect(48 * u, 44 * u, 280 * u, 126 * u, 20 * u);
        g.fillStyle = s.depth > 0.35 ? "rgba(15,23,42,0.62)" : "rgba(255,255,255,0.72)"; g.fill();
        g.strokeStyle = s.depth > 0.35 ? "rgba(148,163,184,0.35)" : "rgba(15,23,42,0.16)";
        g.lineWidth = 2 * u; g.stroke();
        g.fillStyle = uiInk; g.textAlign = "left"; g.textBaseline = "middle";
        g.font = `400 ${20 * u}px ${FONT}`;
        g.fillText("当前下潜深度", 72 * u, 76 * u);
        g.font = `900 ${54 * u}px ${FONT}`;
        g.fillText(curDepth + " m", 72 * u, 128 * u);
        g.restore();

        // 右上角状态徽标
        g.font = `900 ${22 * u}px ${FONT}`;
        const bw = g.measureText(s.badge).width + 40 * u;
        const bh = 46 * u;
        const bCol = s.state === "error" ? "#F87171" : s.depth > 0.35 ? "#7DD3FC" : "#0369A1";
        g.beginPath(); g.roundRect(w - 72 * u - bw, 56 * u, bw, bh, bh / 2);
        g.fillStyle = s.depth > 0.35 ? "rgba(15,23,42,0.62)" : "rgba(255,255,255,0.78)"; g.fill();
        g.strokeStyle = bCol; g.lineWidth = 2 * u; g.stroke();
        g.fillStyle = bCol; g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText(s.badge, w - 72 * u - bw / 2, 79 * u);

        // 右侧同步滚动条
        const trackX = w - 34 * u, trackY = 120 * u, trackH = h - 200 * u;
        const thumbH = Math.max(84 * u, trackH * 0.2);
        g.fillStyle = "rgba(148,163,184,0.28)";
        g.beginPath(); g.roundRect(trackX - 5 * u, trackY, 10 * u, trackH, 5 * u); g.fill();
        g.fillStyle = s.state === "error" ? "#EF4444" : "#38BDF8";
        g.beginPath(); g.roundRect(trackX - 7 * u, trackY + (trackH - thumbH) * s.depth, 14 * u, thumbH, 7 * u); g.fill();
      },
    };
  },
});
