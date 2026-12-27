/* S194 弹性工具坞预览样片：纯 Canvas 2D 确定性渲染，适配 16:9 / 9:16 / 1:1。 */
AVSLook.sample("S194", {
  duration: 5.4,
  create({ root, w, h, params: p, tall }) {
    const { el, lerp } = AVSLook;
    const bg = p.paper || "#F2F4F7";
    root.style.background = bg;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    const g = cv.getContext("2d");
    cv.width = w; cv.height = h;
    const u = Math.min(w, h) / 1080;
    const fx = AVSLook.effects.S194.create();
    const FONT = '"Noto Sans SC", system-ui, -apple-system, sans-serif';
    const tools = [
      { name: "画笔", tag: "手绘草稿", color: "#E11D48", sym: "笔" },
      { name: "裁切", tag: "构图比例", color: "#EA580C", sym: "裁" },
      { name: "调色", tag: "影调曲线", color: "#CA8A04", sym: "色" },
      { name: "字幕", tag: "双语轴线", color: "#16A34A", sym: "字" },
      { name: "音轨", tag: "响度平衡", color: "#0891B2", sym: "音" },
      { name: "导出", tag: "成片封装", color: "#2563EB", sym: "出" },
      { name: "插件", tag: "只读锁定", color: "#64748B", sym: "锁", locked: true },
    ];
    const padX = 56 * u;
    const dockX = padX + (tall ? 54 : 68) * u;
    const topY = (tall ? 210 : 178) * u;
    const botY = h - (tall ? 150 : 96) * u;
    const spanY = botY - topY;
    const stepY = spanY / (tools.length - 1);
    const panelX = dockX + (tall ? 148 : 196) * u;
    const panelY = topY - 12 * u;
    const panelW = w - panelX - padX;
    const panelH = spanY + 24 * u;

    return {
      facts: () => ({ interactive: true, states: 6 }),
      seek(t) {
        const s = fx.sample(t);
        const active = tools[s.activeIdx];
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.fillStyle = bg;
        g.fillRect(0, 0, w, h);

        // 顶部标题与状态徽标
        g.fillStyle = "#111827";
        g.font = `900 ${42 * u}px ${FONT}`; g.textAlign = "left"; g.textBaseline = "middle";
        g.fillText(p.brand || "弹性工具坞", padX, (tall ? 116 : 94) * u);
        const badgeCol = s.state === "error" ? "#DC2626" : active.color;
        g.font = `900 ${22 * u}px ${FONT}`;
        const bw = g.measureText(s.badge).width + 40 * u;
        const bh = 46 * u;
        const by = (tall ? 116 : 94) * u;
        g.beginPath(); g.roundRect(w - padX - bw, by - bh / 2, bw, bh, bh / 2);
        g.fillStyle = `${badgeCol}18`; g.fill();
        g.strokeStyle = `${badgeCol}66`; g.lineWidth = 2 * u; g.stroke();
        g.fillStyle = badgeCol; g.textAlign = "center";
        g.fillText(s.badge, w - padX - bw / 2, by + 1 * u);

        // 右侧主内容窗（同步响应当前工具色）
        g.save();
        g.shadowColor = "rgba(15,23,42,0.08)";
        g.shadowBlur = 24 * u; g.shadowOffsetY = 8 * u;
        g.beginPath(); g.roundRect(panelX, panelY, panelW, panelH, 24 * u);
        g.fillStyle = "#FFFFFF"; g.fill();
        g.shadowColor = "transparent";
        g.strokeStyle = "#DCE1E7"; g.lineWidth = 2 * u; g.stroke();

        // 顶部联动色条
        const hdrH = 112 * u;
        g.beginPath(); g.roundRect(panelX, panelY, panelW, hdrH, [24 * u, 24 * u, 0, 0]);
        g.fillStyle = active.color; g.fill();
        g.fillStyle = "#FFFFFF"; g.textAlign = "left";
        g.font = `900 ${36 * u}px ${FONT}`;
        g.fillText(active.name + " · 工作区", panelX + 36 * u, panelY + hdrH * 0.44, panelW - 72 * u);
        g.globalAlpha = 0.9;
        g.font = `400 ${22 * u}px ${FONT}`;
        g.fillText(active.tag + "（内容随工具坞焦点即时切换）", panelX + 36 * u, panelY + hdrH * 0.78, panelW - 72 * u);
        g.restore();

        // 两块联动内容卡
        const innerPad = 32 * u;
        const cardW = tall ? panelW - innerPad * 2 : (panelW - innerPad * 3) / 2;
        const cardH = tall ? (panelH - hdrH - innerPad * 3) / 2 : panelH - hdrH - innerPad * 2 - 48 * u;
        for (let k = 0; k < 2; k++) {
          const cx = panelX + innerPad + (tall ? 0 : k * (cardW + innerPad));
          const cy = panelY + hdrH + innerPad + (tall ? k * (cardH + innerPad) : 0);
          g.save();
          g.beginPath(); g.roundRect(cx, cy, cardW, cardH, 18 * u);
          g.fillStyle = `${active.color}12`; g.fill();
          g.strokeStyle = `${active.color}44`; g.lineWidth = 2 * u; g.stroke();
          g.fillStyle = active.color;
          g.beginPath(); g.roundRect(cx + 24 * u, cy + 24 * u, 88 * u, 18 * u, 9 * u); g.fill();
          g.fillStyle = "#1E293B"; g.textAlign = "left";
          g.font = `900 ${28 * u}px ${FONT}`;
          g.fillText(k === 0 ? `${active.name}参数面板` : `${active.name}实时预览`, cx + 24 * u, cy + 84 * u, cardW - 48 * u);
          // 示意波形/柱条
          const barTop = cy + 132 * u;
          const barMaxW = cardW - 48 * u;
          for (let b = 0; b < 4; b++) {
            const ratio = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(s.activeIdx * 1.4 + b * 1.2 + k));
            g.fillStyle = b === 0 ? active.color : `${active.color}55`;
            g.beginPath(); g.roundRect(cx + 24 * u, barTop + b * 36 * u, barMaxW * ratio, 16 * u, 8 * u); g.fill();
          }
          g.restore();
        }

        // 左侧垂直导轨
        g.save();
        g.strokeStyle = "#D1D5DB"; g.lineWidth = 3 * u;
        g.beginPath(); g.moveTo(dockX, topY - 12 * u); g.lineTo(dockX, botY + 12 * u); g.stroke();
        g.restore();

        // 七个彩色圆角工具图标（高斯弧线放大 + 向右凸出）
        let cursorY = topY;
        tools.forEach((tool, i) => {
          const dist = s.focus < 0 ? 99 : Math.abs(i - s.focus);
          const mag = s.focus < 0 ? 0 : Math.exp(-(dist * dist) / 1.45);
          const size = lerp(66, 114, mag) * u;
          const shiftX = lerp(0, 56, mag) * u;
          const shake = tool.locked && s.err > 0 ? Math.sin(t * 54) * 10 * u * s.err : 0;
          const x = dockX + shiftX + shake;
          const y = topY + i * stepY;
          if (Math.abs(i - s.focus) < 0.5) cursorY = y;

          g.save();
          if (mag > 0.15) {
            g.shadowColor = `${tool.color}55`;
            g.shadowBlur = 18 * u; g.shadowOffsetY = 8 * u;
          }
          g.beginPath(); g.roundRect(x - size / 2, y - size / 2, size, size, size * 0.28);
          g.fillStyle = tool.color; g.fill();
          g.shadowColor = "transparent";
          if (tool.locked && s.err > 0.08) {
            g.strokeStyle = "#DC2626"; g.lineWidth = 4 * u; g.stroke();
          } else if (mag > 0.5) {
            g.strokeStyle = "#FFFFFF"; g.lineWidth = 4 * u; g.stroke();
          }
          g.fillStyle = "#FFFFFF";
          g.font = `900 ${Math.round(size * 0.42)}px ${FONT}`;
          g.textAlign = "center"; g.textBaseline = "middle";
          g.fillText(tool.sym, x, y + 1 * u);
          g.restore();
        });

        // 指示光标
        if (s.focus >= 0) {
          const py = topY + s.focus * stepY;
          g.save();
          g.translate(dockX + 92 * u, py + 12 * u);
          g.scale(u * 1.1, u * 1.1);
          g.fillStyle = "#111827"; g.strokeStyle = "#FFFFFF"; g.lineWidth = 2.6;
          g.beginPath();
          g.moveTo(0, 0); g.lineTo(0, 26); g.lineTo(7, 20);
          g.lineTo(13, 30); g.lineTo(17, 28); g.lineTo(11, 18);
          g.lineTo(20, 17); g.closePath();
          g.fill(); g.stroke();
          g.restore();
        }
        // 出错条
        if (s.err > 0.05) {
          g.save();
          g.globalAlpha = s.err;
          g.beginPath(); g.roundRect(panelX + 32 * u, panelY + panelH - 80 * u, panelW - 64 * u, 54 * u, 12 * u);
          g.fillStyle = "#FEF2F2"; g.fill();
          g.strokeStyle = "#EF4444"; g.lineWidth = 2 * u; g.stroke();
          g.fillStyle = "#991B1B"; g.textAlign = "center";
          g.font = `900 ${21 * u}px ${FONT}`;
          g.fillText("「插件」处于只读锁定态，请先解锁再切换", panelX + panelW / 2, panelY + panelH - 52 * u);
          g.restore();
        }
      },
    };
  },
});
