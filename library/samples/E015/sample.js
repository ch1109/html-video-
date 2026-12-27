/* E015 邻项让位预览样片：纯 Canvas 2D 确定性渲染，适配 16:9 / 9:16 / 1:1。 */
AVSLook.sample("E015", {
  duration: 5.0,
  create({ root, w, h, params: p, tall }) {
    const { el, lerp } = AVSLook;
    const bg = p.paper || "#F5F3EE";
    root.style.background = bg;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    const g = cv.getContext("2d");
    cv.width = w; cv.height = h;
    const u = Math.min(w, h) / 1080;
    const fx = AVSLook.effects.E015.create();
    const FONT = '"Noto Sans SC", system-ui, -apple-system, sans-serif';
    const items = [
      { label: "脚本", sym: "文", color: "#475569", note: "按段落整理镜头文案" },
      { label: "构图", sym: "格", color: "#D97706", note: "三画幅主体安全框" },
      { label: "色彩", sym: "色", color: "#E11D48", note: "主色与辅助色板" },
      { label: "动效", sym: "动", color: "#7C3AED", note: "邻项让位曲线权重" },
      { label: "声音", sym: "音", color: "#0284C7", note: "停靠轻点不连响" },
      { label: "交付", sym: "出", color: "#059669", note: "确定性逐帧导出" },
    ];
    const padX = 64 * u;

    return {
      facts: () => ({ interactive: true, states: 6 }),
      seek(t) {
        const s = fx.sample(t);
        const cur = items[s.idx];
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.fillStyle = bg;
        g.fillRect(0, 0, w, h);

        // 顶部标题与状态徽标
        g.fillStyle = "#18181B";
        g.font = `900 ${42 * u}px ${FONT}`; g.textAlign = "left"; g.textBaseline = "middle";
        g.fillText(p.title || "邻项让位", padX, (tall ? 120 : 96) * u);
        const bCol = s.state === "error" ? "#DC2626" : cur.color;
        g.font = `900 ${22 * u}px ${FONT}`;
        const bw = g.measureText(s.badge).width + 40 * u;
        const bh = 46 * u;
        const by = (tall ? 120 : 96) * u;
        g.beginPath(); g.roundRect(w - padX - bw, by - bh / 2, bw, bh, bh / 2);
        g.fillStyle = `${bCol}18`; g.fill();
        g.strokeStyle = `${bCol}66`; g.lineWidth = 2 * u; g.stroke();
        g.fillStyle = bCol; g.textAlign = "center";
        g.fillText(s.badge, w - padX - bw / 2, by + 1 * u);

        // 右侧/下方联动卡片
        const cardX = tall ? padX : w * 0.34;
        const cardY = tall ? h * 0.22 : h * 0.22;
        const cardW = tall ? w - padX * 2 : w * 0.6;
        const cardH = tall ? h * 0.44 : h * 0.6;
        g.save();
        g.shadowColor = "rgba(15,23,42,0.08)";
        g.shadowBlur = 24 * u; g.shadowOffsetY = 8 * u;
        g.beginPath(); g.roundRect(cardX, cardY, cardW, cardH, 24 * u);
        g.fillStyle = "#FFFFFF"; g.fill();
        g.shadowColor = "transparent";
        g.strokeStyle = "#DDD7CC"; g.lineWidth = 2 * u; g.stroke();
        g.beginPath(); g.roundRect(cardX, cardY, cardW, 100 * u, [24 * u, 24 * u, 0, 0]);
        g.fillStyle = cur.color; g.fill();
        g.fillStyle = "#FFFFFF"; g.textAlign = "left";
        g.font = `900 ${36 * u}px ${FONT}`;
        g.fillText(cur.label + " · 当前选中", cardX + 36 * u, cardY + 51 * u, cardW - 72 * u);
        g.fillStyle = "#27272A";
        g.font = `900 ${28 * u}px ${FONT}`;
        g.fillText(cur.note, cardX + 36 * u, cardY + 162 * u, cardW - 72 * u);
        for (let b = 0; b < 2; b++) {
          g.beginPath(); g.roundRect(cardX + 36 * u, cardY + (214 + b * 88) * u, cardW - 72 * u, 68 * u, 14 * u);
          g.fillStyle = `${cur.color}14`; g.fill();
          g.strokeStyle = `${cur.color}40`; g.lineWidth = 1.8 * u; g.stroke();
          g.fillStyle = cur.color;
          g.beginPath(); g.roundRect(cardX + 56 * u, cardY + (240 + b * 88) * u, (cardW - 140 * u) * (b === 0 ? 0.72 : 0.48), 16 * u, 8 * u); g.fill();
        }
        g.restore();

        // 托盘底线（竖向宽屏放左侧，竖屏放底部）
        const axisStart = tall ? padX + 42 * u : h * 0.23;
        const axisEnd = tall ? w - padX - 42 * u : h * 0.81;
        const step = (axisEnd - axisStart) / (items.length - 1);
        const railPos = tall ? h * 0.82 : w * 0.14;

        items.forEach((it, i) => {
          const d = s.focus < 0 ? 99 : i - s.focus;
          const absD = Math.abs(d);
          const mag = s.focus < 0 ? 0 : Math.exp(-(absD * absD) / 1.15);
          // 邻项让位偏移：按距离正负向外推开，形成清晰间隙
          const push = s.focus < 0 ? 0 : Math.sign(d) * (1 - Math.exp(-absD * 1.4)) * Math.exp(-absD * 0.55) * 42 * u;
          const extend = mag * 46 * u;
          const size = lerp(70, 122, mag) * u;
          const shake = i === 5 && s.err > 0 ? Math.sin(t * 52) * 12 * u * s.err : 0;
          const cx = tall ? axisStart + i * step + push + shake : railPos + extend + shake;
          const cy = tall ? railPos - extend : axisStart + i * step + push;

          g.save();
          if (mag > 0.2) {
            g.shadowColor = `${it.color}4D`;
            g.shadowBlur = 18 * u; g.shadowOffsetY = 8 * u;
          }
          g.beginPath(); g.roundRect(cx - size / 2, cy - size / 2, size, size, size * 0.26);
          g.fillStyle = it.color; g.fill();
          g.shadowColor = "transparent";
          if (i === 5 && s.err > 0.08) {
            g.strokeStyle = "#DC2626"; g.lineWidth = 4 * u; g.stroke();
          } else if (mag > 0.5) {
            g.strokeStyle = "#FFFFFF"; g.lineWidth = 4 * u; g.stroke();
          }
          g.fillStyle = "#FFFFFF";
          g.font = `900 ${Math.round(size * 0.42)}px ${FONT}`;
          g.textAlign = "center"; g.textBaseline = "middle";
          g.fillText(it.sym, cx, cy + 1 * u);
          g.restore();

          // 清晰间隙下的标签
          g.fillStyle = mag > 0.45 ? it.color : "#71717A";
          g.font = `${mag > 0.45 ? 900 : 400} ${20 * u}px ${FONT}`;
          g.textAlign = tall ? "center" : "right";
          if (tall) g.fillText(it.label, cx, railPos + 64 * u);
          else g.fillText(it.label, railPos - 54 * u, cy + 1 * u);
        });

        if (s.err > 0.05) {
          g.save();
          g.globalAlpha = s.err;
          g.beginPath(); g.roundRect(cardX + 36 * u, cardY + cardH - 78 * u, cardW - 72 * u, 50 * u, 12 * u);
          g.fillStyle = "#FEF2F2"; g.fill();
          g.strokeStyle = "#EF4444"; g.lineWidth = 2 * u; g.stroke();
          g.fillStyle = "#991B1B"; g.textAlign = "center";
          g.font = `900 ${20 * u}px ${FONT}`;
          g.fillText("已到托盘边界，邻项自动回弹复位", cardX + cardW / 2, cardY + cardH - 52 * u);
          g.restore();
        }
      },
    };
  },
});
