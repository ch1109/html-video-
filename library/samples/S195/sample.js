/* S195 桌面编舞预览样片：纯 Canvas 2D 确定性渲染，蓝粉桌面 + 三窗重叠交接 + 中心固定文件胶囊。 */
AVSLook.sample("S195", {
  duration: 5.4,
  create({ root, w, h, params: p, tall }) {
    const { el, lerp } = AVSLook;
    root.style.background = p.paper || "#EAEFF8";
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    const g = cv.getContext("2d");
    cv.width = w; cv.height = h;
    const u = Math.min(w, h) / 1080;
    const fx = AVSLook.effects.S195.create();
    const FONT = '"Noto Sans SC", system-ui, -apple-system, sans-serif';
    const wins = [
      { name: "审阅", color: "#EA580C", light: "#FFF3EC", note: "第 12 页版面结构确认" },
      { name: "批注", color: "#2563EB", light: "#EFF6FF", note: "3 处色彩对比度已标记" },
      { name: "交付", color: "#15803D", light: "#ECFDF5", note: "准备打包生成发布版本" },
    ];
    const padX = 64 * u;
    const mainW = tall ? w - padX * 2 : Math.min(w * 0.68, 980 * u);
    const mainH = tall ? h * 0.46 : h * 0.56;
    const mainX = (w - mainW) / 2;
    const mainY = tall ? h * 0.21 : h * 0.17;
    const dockY = h - (tall ? 150 : 108) * u;
    const tabW = Math.min(260 * u, (w - padX * 2 - 48 * u) / 3);
    const tabH = 74 * u;
    const tabX = (i) => w / 2 + (i - 1) * (tabW + 24 * u) - tabW / 2;

    function drawWindow(info, i, weight, err) {
      const tx = tabX(i), ty = dockY - tabH / 2;
      const x = lerp(tx, mainX, weight);
      const y = lerp(ty, mainY, weight);
      const cw = lerp(tabW, mainW, weight);
      const ch = lerp(tabH, mainH, weight);
      const shake = i === 2 && err > 0 ? Math.sin(err * Math.PI * 10) * 10 * u * err : 0;

      g.save();
      g.translate(shake, 0);
      if (weight > 0.08) {
        g.shadowColor = `rgba(15,23,42,${(0.08 + weight * 0.12).toFixed(3)})`;
        g.shadowBlur = (10 + weight * 26) * u;
        g.shadowOffsetY = (4 + weight * 12) * u;
      }
      g.beginPath(); g.roundRect(x, y, cw, ch, lerp(14, 22, weight) * u);
      g.fillStyle = weight < 0.2 ? info.color : "#FFFFFF";
      g.fill();
      g.shadowColor = "transparent";
      g.strokeStyle = i === 2 && err > 0.08 ? "#DC2626" : weight > 0.5 ? info.color : `${info.color}99`;
      g.lineWidth = (i === 2 && err > 0.08 ? 4 : 2.5) * u;
      g.stroke();

      // 标题栏 / 标签文字
      const barH = Math.min(ch, 62 * u);
      g.beginPath();
      g.roundRect(x, y, cw, barH, weight > 0.2 ? [22 * u, 22 * u, 0, 0] : 14 * u);
      g.fillStyle = info.color; g.fill();
      g.fillStyle = "#FFFFFF";
      g.font = `900 ${lerp(24, 30, weight) * u}px ${FONT}`;
      g.textAlign = weight > 0.35 ? "left" : "center";
      g.textBaseline = "middle";
      g.fillText(info.name, weight > 0.35 ? x + 28 * u : x + cw / 2, y + barH / 2 + 1 * u);

      // 内部示意图形（仅在展开权重 > 0.25 时渐显）
      if (weight > 0.25) {
        g.globalAlpha = Math.min(1, (weight - 0.25) / 0.55);
        g.fillStyle = info.light;
        g.beginPath(); g.roundRect(x + 28 * u, y + barH + 26 * u, cw - 56 * u, ch - barH - 54 * u, 16 * u);
        g.fill();
        g.fillStyle = "#1E293B"; g.textAlign = "left";
        g.font = `900 ${26 * u}px ${FONT}`;
        g.fillText(info.note, x + 52 * u, y + barH + 68 * u, cw - 104 * u);

        // 各窗口专属职责图形
        const gx = x + 52 * u, gy = y + barH + 108 * u, gw = cw - 104 * u;
        if (i === 0) {
          for (let r = 0; r < 3; r++) {
            g.fillStyle = r === 1 ? info.color : `${info.color}44`;
            g.beginPath(); g.roundRect(gx, gy + r * 42 * u, gw * (0.45 + r * 0.18), 22 * u, 10 * u); g.fill();
          }
        } else if (i === 1) {
          for (let c = 0; c < 3; c++) {
            g.fillStyle = c === 0 ? info.color : `${info.color}55`;
            g.beginPath(); g.arc(gx + (42 + c * 92) * u, gy + 56 * u, 30 * u, 0, Math.PI * 2); g.fill();
          }
        } else {
          g.fillStyle = `${info.color}28`;
          g.beginPath(); g.roundRect(gx, gy + 38 * u, gw, 30 * u, 15 * u); g.fill();
          g.fillStyle = err > 0.08 ? "#DC2626" : info.color;
          g.beginPath(); g.roundRect(gx, gy + 38 * u, gw * (err > 0.08 ? 0.62 : 0.88), 30 * u, 15 * u); g.fill();
        }
      }
      g.restore();
    }

    return {
      facts: () => ({ interactive: true, states: 6 }),
      seek(t) {
        const s = fx.sample(t);
        g.setTransform(1, 0, 0, 1, 0, 0);
        const grad = g.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, "#DFE8F7");
        grad.addColorStop(1, "#F6E4EA");
        g.fillStyle = grad;
        g.fillRect(0, 0, w, h);

        // 顶部标题与状态徽标
        g.fillStyle = "#18181B";
        g.font = `900 ${42 * u}px ${FONT}`; g.textAlign = "left"; g.textBaseline = "middle";
        g.fillText("桌面编舞", padX, (tall ? 116 : 92) * u);
        const bCol = s.state === "error" ? "#DC2626" : s.w[2] > 0.5 ? "#15803D" : s.w[1] > 0.5 ? "#2563EB" : "#EA580C";
        g.font = `900 ${22 * u}px ${FONT}`;
        const bw = g.measureText(s.badge).width + 40 * u;
        const bh = 46 * u;
        const by = (tall ? 116 : 92) * u;
        g.beginPath(); g.roundRect(w - padX - bw, by - bh / 2, bw, bh, bh / 2);
        g.fillStyle = `${bCol}1C`; g.fill();
        g.strokeStyle = `${bCol}66`; g.lineWidth = 2 * u; g.stroke();
        g.fillStyle = bCol; g.textAlign = "center";
        g.fillText(s.badge, w - padX - bw / 2, by + 1 * u);

        // 按权重升序绘制，确保前景窗压在退场窗上方
        [0, 1, 2].sort((a, b) => s.w[a] - s.w[b]).forEach((i) => drawWindow(wins[i], i, s.w[i], s.err));

        // 中心固定文件胶囊（全程稳停轴心不离开）
        const pillText = p.fileName || "提案.pdf";
        g.save();
        g.font = `900 ${26 * u}px ${FONT}`;
        const pw = g.measureText(pillText).width + 78 * u;
        const ph = 60 * u;
        const px = w / 2 - pw / 2;
        const py = mainY + mainH - ph * 0.55;
        g.shadowColor = "rgba(0,0,0,0.28)";
        g.shadowBlur = 20 * u; g.shadowOffsetY = 8 * u;
        g.beginPath(); g.roundRect(px, py, pw, ph, ph / 2);
        g.fillStyle = "#18181B"; g.fill();
        g.shadowColor = "transparent";
        g.strokeStyle = "#FFFFFF"; g.lineWidth = 3 * u; g.stroke();
        g.fillStyle = "#FFFFFF"; g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText(pillText, w / 2, py + ph / 2 + 1 * u);
        g.restore();

        if (s.err > 0.05) {
          g.save();
          g.globalAlpha = s.err;
          const ey = dockY - 82 * u;
          g.beginPath(); g.roundRect(padX, ey - 26 * u, w - padX * 2, 52 * u, 12 * u);
          g.fillStyle = "#FEF2F2"; g.fill();
          g.strokeStyle = "#EF4444"; g.lineWidth = 2.5 * u; g.stroke();
          g.fillStyle = "#991B1B"; g.textAlign = "center";
          g.font = `900 ${21 * u}px ${FONT}`;
          g.fillText("检测到缺失字体，暂缓打包并回退至「审阅」", w / 2, ey + 1 * u);
          g.restore();
        }
      },
    };
  },
});
