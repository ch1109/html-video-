/* S192 焦点工作台预览样片：纯 Canvas 2D 确定性渲染，适配 16:9 / 9:16 / 1:1，无外链与随机。 */
AVSLook.sample("S192", {
  duration: 5.2,
  create({ root, w, h, params: p, tall }) {
    const { el, lerp, ease, seg, clamp } = AVSLook;
    const bg = p.paper || "#EFECE6";
    const accent = p.accent || "#1F9D6D";
    const btnCol = p.btnColor || "#2563EB";
    const targetName = p.targetTitle || "导出";
    root.style.background = bg;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    const g = cv.getContext("2d");
    cv.width = w; cv.height = h;
    const u = Math.min(w, h) / 1080;
    const fx = AVSLook.effects.S192.create();
    const FONT = '"Noto Sans SC", system-ui, -apple-system, sans-serif';

    const padX = 64 * u;
    const winX = padX;
    const winY = (tall ? 210 : 170) * u;
    const winW = w - padX * 2;
    const winH = h - winY - (tall ? 150 : 100) * u;
    const sideW = tall ? 0 : Math.round(winW * 0.18);
    const barH = 66 * u;

    const cards = [
      { title: "剪辑", desc: "时间线片段" },
      { title: "调色", desc: "色温与对比" },
      { title: "音频", desc: "降噪与响度" },
      { title: "字幕", desc: "自动识别" },
      { title: targetName, desc: "一键输出成片", target: true },
      { title: "云同步", desc: "需登录开启", locked: true },
    ];
    const cols = tall ? 2 : 3;
    const rows = Math.ceil(cards.length / cols);
    const bodyX = winX + sideW + 30 * u;
    const bodyY = winY + barH + 34 * u;
    const bodyW = winW - sideW - 60 * u;
    const bodyH = winH - barH - 68 * u;
    const gap = 22 * u;
    const cw = (bodyW - gap * (cols - 1)) / cols;
    const ch = (bodyH - gap * (rows - 1)) / rows;
    const rectOf = (i) => ({
      x: bodyX + (i % cols) * (cw + gap),
      y: bodyY + Math.floor(i / cols) * (ch + gap),
      w: cw, h: ch,
    });
    const targetIdx = 4;
    const lockIdx = 5;

    function drawCursor(x, y) {
      g.save();
      g.translate(x, y);
      g.scale(u * 1.15, u * 1.15);
      g.fillStyle = "#111827";
      g.strokeStyle = "#FFFFFF";
      g.lineWidth = 2.6;
      g.beginPath();
      g.moveTo(0, 0); g.lineTo(0, 28); g.lineTo(7, 22);
      g.lineTo(13, 33); g.lineTo(18, 30); g.lineTo(12, 19);
      g.lineTo(22, 18); g.closePath();
      g.fill(); g.stroke();
      g.restore();
    }

    return {
      facts: () => ({ interactive: true, states: 6 }),
      seek(t) {
        const s = fx.sample(t);
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.fillStyle = bg;
        g.fillRect(0, 0, w, h);

        // 顶部标题与状态徽标
        g.fillStyle = "#24221E";
        g.font = `900 ${42 * u}px ${FONT}`;
        g.textAlign = "left"; g.textBaseline = "middle";
        g.fillText("焦点工作台", padX, (tall ? 120 : 96) * u);
        const col = s.state === "error" ? "#DC2626" : s.state === "dropped" ? accent : s.state === "hover" ? btnCol : "#6B6760";
        g.font = `900 ${22 * u}px ${FONT}`;
        const bw = g.measureText(s.badge).width + 40 * u;
        const bh = 46 * u;
        const by = (tall ? 120 : 96) * u;
        g.beginPath(); g.roundRect(w - padX - bw, by - bh / 2, bw, bh, bh / 2);
        g.fillStyle = `${col}18`; g.fill();
        g.strokeStyle = `${col}66`; g.lineWidth = 2 * u; g.stroke();
        g.fillStyle = col; g.textAlign = "center";
        g.fillText(s.badge, w - padX - bw / 2, by + 1 * u);

        // 主窗口底框（暖灰褪色）
        g.save();
        g.beginPath(); g.roundRect(winX, winY, winW, winH, 20 * u);
        g.fillStyle = "#E4E0D8"; g.fill();
        g.strokeStyle = "#C9C3B8"; g.lineWidth = 2 * u; g.stroke();
        g.beginPath(); g.roundRect(winX, winY, winW, barH, [20 * u, 20 * u, 0, 0]);
        g.fillStyle = "#D8D3C9"; g.fill();
        for (let i = 0; i < 3; i++) {
          g.fillStyle = "#B8B2A7";
          g.beginPath(); g.arc(winX + (30 + i * 26) * u, winY + barH / 2, 7 * u, 0, Math.PI * 2); g.fill();
        }
        g.fillStyle = "#78736A"; g.textAlign = "left";
        g.font = `400 ${22 * u}px ${FONT}`;
        g.fillText("工作区 · 全部功能", winX + 124 * u, winY + barH / 2);

        if (sideW > 0) {
          g.fillStyle = "#DCD7CE";
          g.fillRect(winX, winY + barH, sideW, winH - barH);
          ["工程", "素材", "效果", "导出"].forEach((lbl, idx) => {
            const sy = winY + barH + (54 + idx * 66) * u;
            g.beginPath(); g.roundRect(winX + 20 * u, sy - 18 * u, sideW - 40 * u, 42 * u, 10 * u);
            g.fillStyle = idx === 3 ? "#CBC5BA" : "transparent"; g.fill();
            g.fillStyle = "#7A756B"; g.font = `400 ${22 * u}px ${FONT}`;
            g.fillText(lbl, winX + 42 * u, sy + 3 * u);
          });
        }
        g.restore();

        // 六张工作台卡片
        const tr = rectOf(targetIdx);
        cards.forEach((c, i) => {
          const r = rectOf(i);
          const isTarget = !!c.target;
          const isLock = !!c.locked;
          const hot = isTarget ? s.hover : 0;
          const shake = isLock && s.err > 0 ? Math.sin(t * 50) * 11 * u * s.err : 0;
          g.save();
          g.translate(shake, 0);
          g.globalAlpha = isTarget ? 1 : lerp(0.92, 0.42, clamp(s.pop));
          g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, 16 * u);
          g.fillStyle = isTarget ? (hot > 0.05 ? "#E6F6EF" : "#ECEAE4") : "#EAE6DE";
          g.fill();
          g.strokeStyle = isLock && s.err > 0.08 ? "#DC2626" : isTarget && hot > 0.05 ? accent : "#C9C3B8";
          g.lineWidth = (isLock && s.err > 0.08 ? 4 : isTarget && hot > 0.05 ? 3 : 1.5) * u;
          g.stroke();

          // 顶部图标占位块
          g.beginPath(); g.roundRect(r.x + 22 * u, r.y + 22 * u, 46 * u, 46 * u, 12 * u);
          g.fillStyle = isTarget && hot > 0.05 ? accent : "#BFBAB0";
          g.fill();
          g.fillStyle = isTarget && hot > 0.05 ? "#FFFFFF" : "#EAE6DE";
          g.beginPath(); g.arc(r.x + 45 * u, r.y + 45 * u, 10 * u, 0, Math.PI * 2); g.fill();

          // 文案
          g.fillStyle = isTarget && hot > 0.05 ? "#0E4B35" : "#6D685F";
          g.font = `900 ${28 * u}px ${FONT}`; g.textAlign = "left";
          g.fillText(c.title, r.x + 22 * u, r.y + 98 * u, r.w - 44 * u);
          g.fillStyle = isTarget && hot > 0.05 ? "#2B6D55" : "#8F8A80";
          g.font = `400 ${19 * u}px ${FONT}`;
          g.fillText(c.desc, r.x + 22 * u, r.y + 132 * u, r.w - 44 * u);

          // 卡片按钮
          const bw2 = Math.min(r.w - 44 * u, 132 * u);
          const bh2 = 38 * u;
          g.beginPath(); g.roundRect(r.x + 22 * u, r.y + r.h - bh2 - 20 * u, bw2, bh2, 10 * u);
          g.fillStyle = isTarget && hot > 0.05 ? btnCol : "#C9C3B8";
          g.fill();
          g.fillStyle = isTarget && hot > 0.05 ? "#FFFFFF" : "#6D685F";
          g.font = `900 ${18 * u}px ${FONT}`; g.textAlign = "center";
          g.fillText(isLock ? "未登录" : isTarget ? "立即导出" : "打开", r.x + 22 * u + bw2 / 2, r.y + r.h - bh2 / 2 - 20 * u + 1 * u);
          g.restore();
        });

        // 弹出右上放大详卡 + 连线
        if (s.pop > 0.01) {
          const pW = tall ? w * 0.72 : winW * 0.42;
          const pH = tall ? 290 * u : 340 * u;
          const pX = w - padX - pW - (tall ? 20 : 12) * u;
          const pY = winY + (tall ? 34 : -24) * u;
          const sc = lerp(0.45, 1, s.pop);
          const ox = tr.x + tr.w * 0.6;
          const oy = tr.y + tr.h * 0.25;
          const cx = pX + pW * 0.22;
          const cy = pY + pH * 0.78;
          const ex = lerp(ox, cx, clamp(s.pop));
          const ey = lerp(oy, cy, clamp(s.pop));

          g.save();
          g.globalAlpha = clamp(s.pop);
          g.strokeStyle = accent;
          g.lineWidth = 3 * u;
          g.setLineDash([10 * u, 8 * u]);
          g.beginPath();
          g.moveTo(ox, oy);
          g.quadraticCurveTo((ox + ex) * 0.5, oy - 40 * u, ex, ey);
          g.stroke();
          g.setLineDash([]);
          g.fillStyle = accent;
          g.beginPath(); g.arc(ox, oy, 7 * u, 0, Math.PI * 2); g.fill();
          g.restore();

          g.save();
          g.globalAlpha = clamp(s.pop * 1.15);
          g.translate(pX + pW * 0.5, pY + pH * 0.5);
          g.scale(sc, sc);
          g.translate(-pW * 0.5, -pH * 0.5);
          g.shadowColor = "rgba(18, 22, 20, 0.22)";
          g.shadowBlur = 32 * u; g.shadowOffsetY = 14 * u;
          g.beginPath(); g.roundRect(0, 0, pW, pH, 22 * u);
          g.fillStyle = "#F3FBF7"; g.fill();
          g.shadowColor = "transparent";
          g.strokeStyle = accent; g.lineWidth = 3.5 * u; g.stroke();

          g.beginPath(); g.roundRect(0, 0, pW, 64 * u, [22 * u, 22 * u, 0, 0]);
          g.fillStyle = accent; g.fill();
          g.fillStyle = "#FFFFFF"; g.textAlign = "left";
          g.font = `900 ${28 * u}px ${FONT}`;
          g.fillText(targetName + " · 高亮放大详情", 28 * u, 33 * u);

          g.fillStyle = "#183B2E"; g.font = `900 ${24 * u}px ${FONT}`;
          g.fillText("1080p / 30fps · 离线渲染", 28 * u, 114 * u, pW - 56 * u);
          g.fillStyle = "#486B5D"; g.font = `400 ${20 * u}px ${FONT}`;
          g.fillText("保留色阶与边缘锐度，支持三画幅", 28 * u, 158 * u, pW - 56 * u);

          g.beginPath(); g.roundRect(28 * u, pH - 84 * u, 178 * u, 52 * u, 12 * u);
          g.fillStyle = btnCol; g.fill();
          g.fillStyle = "#FFFFFF"; g.textAlign = "center";
          g.font = `900 ${22 * u}px ${FONT}`;
          g.fillText("确认导出", 117 * u, pH - 57 * u);
          g.restore();
        }

        // 错误提示条
        if (s.err > 0.04) {
          g.save();
          g.globalAlpha = s.err;
          const ey = h - (tall ? 110 : 62) * u;
          g.beginPath(); g.roundRect(padX, ey - 28 * u, w - padX * 2, 56 * u, 12 * u);
          g.fillStyle = "#FEF2F2"; g.fill();
          g.strokeStyle = "#EF4444"; g.lineWidth = 2.5 * u; g.stroke();
          g.fillStyle = "#991B1B"; g.textAlign = "center";
          g.font = `900 ${22 * u}px ${FONT}`;
          g.fillText("「云同步」需先登录账号，已回退保持待命状态", w / 2, ey + 1 * u);
          g.restore();
        }

        // 光标轨迹：右下 -> 导出卡 -> 锁定卡（出错段） -> 离开
        let cx = w * 0.84, cy = h * 0.84;
        if (t < 1.05) {
          cx = lerp(w * 0.84, tr.x + tr.w * 0.62, s.cur);
          cy = lerp(h * 0.84, tr.y + tr.h * 0.56, s.cur);
        } else if (t < 3.65) {
          const back = seg(t, 3.15, 3.65, ease.io);
          cx = lerp(tr.x + tr.w * 0.62, rectOf(lockIdx).x + cw * 0.55, back);
          cy = lerp(tr.y + tr.h * 0.56, rectOf(lockIdx).y + ch * 0.55, back);
        } else if (t < 4.55) {
          cx = rectOf(lockIdx).x + cw * 0.55;
          cy = rectOf(lockIdx).y + ch * 0.55;
        } else {
          const out = seg(t, 4.55, 5.1, ease.io);
          cx = lerp(rectOf(lockIdx).x + cw * 0.55, w * 0.88, out);
          cy = lerp(rectOf(lockIdx).y + ch * 0.55, h * 0.86, out);
        }
        drawCursor(cx, cy);
      },
    };
  },
});
