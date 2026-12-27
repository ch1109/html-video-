/* N233 产品不动，说明往上走预览样片：纯 Canvas 2D 确定性渲染，左侧头盔固定 + 右侧分段滚动。 */
AVSLook.sample("N233", {
  duration: 5.6,
  create({ root, w, h, params: p, tall }) {
    const { el, lerp } = AVSLook;
    const bg = p.paper || "#F3F1EB";
    const accent = p.accent || "#E8743B";
    root.style.background = bg;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    const g = cv.getContext("2d");
    cv.width = w; cv.height = h;
    const u = Math.min(w, h) / 1080;
    const fx = AVSLook.effects.N233.create();
    const FONT = '"Noto Sans SC", system-ui, -apple-system, sans-serif';
    const padX = 64 * u;

    const sections = [
      { idx: "01", title: "抗冲硬质外壳", body: "高韧性聚碳酸酯表层，第一击均匀分散冲击。" },
      { idx: "02", title: "微孔缓冲层", body: "高密度发泡吸能内芯，吸收并减缓二次震荡。" },
      { idx: "03", title: "后脑调节旋钮", body: "单手轻旋 360° 贴合头围，高速骑行稳固不移。" },
    ];

    function drawHelmet(cx, cy, r, active, showAll, knobRot, err, t) {
      const lit = (i) => showAll > 0.05 ? lerp(active === i ? 1 : 0.25, 1, showAll) : (active === i ? 1 : 0);
      const l0 = lit(0), l1 = lit(1), l2 = lit(2);
      g.save();
      g.translate(cx, cy);

      // 外壳（最外层圆拱）
      g.beginPath();
      g.arc(0, 0, r * 1.0, Math.PI * 1.02, Math.PI * 1.98);
      g.lineTo(r * 0.94, r * 0.16);
      g.arc(0, 0, r * 0.80, 0.08, Math.PI * 1.02, true);
      g.closePath();
      g.fillStyle = l0 > 0.5 ? accent : "#DFDCD3";
      g.fill();
      g.strokeStyle = l0 > 0.5 ? "#B54D1E" : "#A6A096";
      g.lineWidth = (l0 > 0.5 ? 4 : 2.2) * u; g.stroke();

      // 缓冲层（中间微孔泡沫层）
      g.beginPath();
      g.arc(0, 0, r * 0.78, Math.PI * 1.03, Math.PI * 1.97);
      g.lineTo(r * 0.70, r * 0.14);
      g.arc(0, 0, r * 0.58, 0.1, Math.PI * 1.03, true);
      g.closePath();
      g.fillStyle = l1 > 0.5 ? accent : "#EAE7DF";
      g.fill();
      g.strokeStyle = l1 > 0.5 ? "#B54D1E" : "#B5B0A6";
      g.lineWidth = (l1 > 0.5 ? 4 : 2.2) * u; g.stroke();
      // 微孔圆点纹理
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * (1.12 + i * 0.095);
        g.fillStyle = l1 > 0.5 ? "#FFF1E8" : "#C9C3B8";
        g.beginPath(); g.arc(Math.cos(a) * r * 0.68, Math.sin(a) * r * 0.68, 7 * u, 0, Math.PI * 2); g.fill();
      }

      // 内衬（底层灰色基准）
      const shake = err > 0 ? Math.sin(t * 50) * 8 * u * err : 0;
      g.beginPath();
      g.arc(shake, 0, r * 0.56, Math.PI * 1.12, Math.PI * 1.90);
      g.strokeStyle = err > 0.1 ? "#DC2626" : "#9E988E";
      g.lineWidth = (err > 0.1 ? 8 : 5) * u; g.stroke();

      // 固定帽带示意
      g.strokeStyle = "#8C867B"; g.lineWidth = 4 * u;
      g.beginPath(); g.moveTo(-r * 0.2, r * 0.18); g.lineTo(r * 0.08, r * 0.78); g.lineTo(r * 0.58, r * 0.14); g.stroke();

      // 后脑调节旋钮（左下后脑）
      const kx = -r * 0.78, ky = r * 0.34;
      g.save();
      g.translate(kx, ky);
      g.rotate(knobRot);
      g.beginPath(); g.arc(0, 0, 38 * u, 0, Math.PI * 2);
      g.fillStyle = l2 > 0.5 ? accent : "#DFDCD3"; g.fill();
      g.strokeStyle = l2 > 0.5 ? "#9A3412" : "#969086";
      g.lineWidth = (l2 > 0.5 ? 4 : 2.5) * u; g.stroke();
      for (let d = 0; d < 6; d++) {
        const a = (d * Math.PI) / 3;
        g.beginPath(); g.moveTo(Math.cos(a) * 18 * u, Math.sin(a) * 18 * u);
        g.lineTo(Math.cos(a) * 32 * u, Math.sin(a) * 32 * u);
        g.strokeStyle = l2 > 0.5 ? "#FFFFFF" : "#969086";
        g.lineWidth = 3.5 * u; g.stroke();
      }
      g.restore();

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
        g.fillStyle = "#1C1917";
        g.font = `900 ${42 * u}px ${FONT}`; g.textAlign = "left"; g.textBaseline = "middle";
        g.fillText(p.title || "骑行头盔结构", padX, (tall ? 116 : 94) * u);
        const bCol = s.state === "error" ? "#DC2626" : accent;
        g.font = `900 ${22 * u}px ${FONT}`;
        const bw = g.measureText(s.badge).width + 40 * u;
        const bh = 46 * u;
        const by = (tall ? 116 : 94) * u;
        g.beginPath(); g.roundRect(w - padX - bw, by - bh / 2, bw, bh, bh / 2);
        g.fillStyle = `${bCol}18`; g.fill();
        g.strokeStyle = `${bCol}66`; g.lineWidth = 2 * u; g.stroke();
        g.fillStyle = bCol; g.textAlign = "center";
        g.fillText(s.badge, w - padX - bw / 2, by + 1 * u);

        // 固定产品头盔（位置与尺寸全程不动）
        const hx = tall ? w * 0.5 : w * 0.30;
        const hy = tall ? h * 0.36 : h * 0.56;
        const hr = (tall ? 210 : 250) * u;
        g.save();
        g.beginPath(); g.arc(hx, hy + hr * 0.06, hr * 1.18, 0, Math.PI * 2);
        g.fillStyle = "#EAE6DC"; g.fill();
        g.restore();
        drawHelmet(hx, hy + hr * 0.14, hr, s.active, s.showAll, s.knobRot, s.err, t);

        // 右侧/下方滚动说明视口
        const vx = tall ? padX : w * 0.54;
        const vy = tall ? h * 0.62 : h * 0.24;
        const vw = tall ? w - padX * 2 : w * 0.39;
        const vh = tall ? h * 0.28 : h * 0.58;
        const cardH = vh * 0.86;
        const stepSpan = cardH + 64 * u;

        g.save();
        g.beginPath(); g.roundRect(vx, vy, vw, vh, 18 * u); g.clip();
        sections.forEach((sec, i) => {
          const y = vy + (i - s.step) * stepSpan + (vh - cardH) * 0.5;
          const focus = Math.max(0, 1 - Math.abs(i - s.step) * 1.1);
          g.save();
          g.globalAlpha = lerp(0.32, 1, s.showAll > 0.2 ? 1 : focus);
          g.beginPath(); g.roundRect(vx + 6 * u, y, vw - 22 * u, cardH, 20 * u);
          g.fillStyle = "#FFFFFF"; g.fill();
          g.strokeStyle = focus > 0.5 ? accent : "#D6D1C7";
          g.lineWidth = (focus > 0.5 ? 3 : 2) * u; g.stroke();
          g.fillStyle = accent; g.textAlign = "left";
          g.font = `900 ${26 * u}px ${FONT}`;
          g.fillText("PART " + sec.idx, vx + 36 * u, y + 58 * u);
          g.fillStyle = "#1C1917";
          g.font = `900 ${36 * u}px ${FONT}`;
          g.fillText(sec.title, vx + 36 * u, y + 118 * u, vw - 86 * u);
          g.fillStyle = "#57534E";
          g.font = `400 ${24 * u}px ${FONT}`;
          g.fillText(sec.body, vx + 36 * u, y + 184 * u, vw - 86 * u);
          g.restore();
        });
        g.restore();

        // 同步细滚动条
        const sx = vx + vw + 12 * u;
        g.fillStyle = "#DDD8CE";
        g.beginPath(); g.roundRect(sx, vy, 8 * u, vh, 4 * u); g.fill();
        g.fillStyle = accent;
        g.beginPath(); g.roundRect(sx - 2 * u, vy + (vh - vh * 0.34) * (s.step / 2), 12 * u, vh * 0.34, 6 * u); g.fill();

        if (s.err > 0.05) {
          g.save();
          g.globalAlpha = s.err;
          g.beginPath(); g.roundRect(padX, h - 90 * u, w - padX * 2, 54 * u, 12 * u);
          g.fillStyle = "#FEF2F2"; g.fill();
          g.strokeStyle = "#EF4444"; g.lineWidth = 2.5 * u; g.stroke();
          g.fillStyle = "#991B1B"; g.textAlign = "center";
          g.font = `900 ${21 * u}px ${FONT}`;
          g.fillText("内衬层暂无独立说明段，即将恢复完整产品视图", w / 2, h - 62 * u);
          g.restore();
        }
      },
    };
  },
});
