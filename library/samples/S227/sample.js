/* S227 会呼吸的图标预览样片：纯 Canvas 2D 确定性渲染，单一墨绿圆头线条，不依赖红绿区分。 */
AVSLook.sample("S227", {
  duration: 5.0,
  create({ root, w, h, params: p, tall }) {
    const { el, lerp } = AVSLook;
    const bg = p.paper || "#F4F5F0";
    const ink = p.ink || "#1F5E4B";
    root.style.background = bg;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    const g = cv.getContext("2d");
    cv.width = w; cv.height = h;
    const u = Math.min(w, h) / 1080;
    const fx = AVSLook.effects.S227.create();
    const FONT = '"Noto Sans SC", system-ui, -apple-system, sans-serif';
    const padX = 72 * u;

    function drawWaitDots(cx, cy, r, t) {
      for (let i = 0; i < 3; i++) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 5.2 - i * 1.15);
        g.fillStyle = ink;
        g.globalAlpha = 0.35 + 0.65 * pulse;
        g.beginPath();
        g.arc(cx + (i - 1) * r * 0.42, cy, r * (0.09 + 0.055 * pulse), 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
    }

    return {
      facts: () => ({ interactive: true, states: 6 }),
      seek(t) {
        const s = fx.sample(t);
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.fillStyle = bg;
        g.fillRect(0, 0, w, h);

        // 顶部标题与状态徽标
        g.fillStyle = "#162A24";
        g.font = `900 ${42 * u}px ${FONT}`; g.textAlign = "left"; g.textBaseline = "middle";
        g.fillText(p.title || "会呼吸的图标", padX, (tall ? 124 : 98) * u);
        g.font = `900 ${22 * u}px ${FONT}`;
        const bw = g.measureText(s.badge).width + 40 * u;
        const bh = 46 * u;
        const by = (tall ? 124 : 98) * u;
        g.beginPath(); g.roundRect(w - padX - bw, by - bh / 2, bw, bh, bh / 2);
        g.fillStyle = `${ink}1A`; g.fill();
        g.strokeStyle = `${ink}66`; g.lineWidth = 2 * u; g.stroke();
        g.fillStyle = ink; g.textAlign = "center";
        g.fillText(s.badge, w - padX - bw / 2, by + 1 * u);

        const items = [
          { kind: "wait", label: "等待", sub: "持续呼吸旋转" },
          { kind: "ok", label: s.ok > 0.5 ? "已完成" : "等待", sub: s.ok > 0.5 ? "圆环闭合并画勾" : "等待响应中" },
          { kind: "retry", label: s.retry > 0.5 ? "重试" : "等待", sub: s.retry > 0.5 ? "短抖后显示回转箭头" : "等待响应中" },
        ];
        const r = (tall ? 84 : 108) * u;
        const stroke = 12 * u;

        items.forEach((it, i) => {
          const cx = tall ? w / 2 : w * (0.24 + i * 0.26);
          const cy = tall ? h * (0.28 + i * 0.25) : h * 0.52;
          const breath = 1 + Math.sin(t * 3.8 + i * 0.4) * 0.035;
          const dx = it.kind === "retry" ? Math.sin(t * 58) * 14 * u * s.shake : 0;

          g.save();
          // 柔和圆底托盘
          g.beginPath(); g.arc(cx + dx, cy, r * 1.24, 0, Math.PI * 2);
          g.fillStyle = `${ink}0E`; g.fill();

          g.translate(cx + dx, cy);
          const ringScale = it.kind === "wait" ? breath : lerp(breath, 1, it.kind === "ok" ? s.ok : s.retry);
          g.scale(ringScale, ringScale);

          g.lineCap = "round"; g.lineJoin = "round";
          g.strokeStyle = `${ink}24`; g.lineWidth = stroke;
          g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke();

          if (it.kind === "wait" || (it.kind === "ok" && s.ok < 0.05) || (it.kind === "retry" && s.retry < 0.05)) {
            const a0 = t * 3.1 + i * 0.6;
            g.strokeStyle = ink; g.lineWidth = stroke;
            g.beginPath(); g.arc(0, 0, r, a0, a0 + Math.PI * 0.72); g.stroke();
            drawWaitDots(0, 0, r, t);
          } else if (it.kind === "ok") {
            g.strokeStyle = ink; g.lineWidth = stroke;
            g.beginPath(); g.arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.25, s.ok)); g.stroke();
            // 逐笔画出对勾
            const p1 = Math.min(1, s.ok * 1.8);
            const p2 = Math.max(0, (s.ok - 0.45) / 0.55);
            g.beginPath();
            g.moveTo(-r * 0.36, r * 0.02);
            g.lineTo(lerp(-r * 0.36, -r * 0.08, p1), lerp(r * 0.02, r * 0.30, p1));
            if (p2 > 0) g.lineTo(lerp(-r * 0.08, r * 0.38, p2), lerp(r * 0.30, -r * 0.24, p2));
            g.stroke();
          } else {
            // 右侧重试：感叹号 + 开口回转箭头
            g.strokeStyle = ink; g.lineWidth = stroke;
            g.beginPath(); g.arc(0, 0, r, -Math.PI * 0.25, Math.PI * 1.42); g.stroke();
            // 箭头
            const ax = Math.cos(Math.PI * 1.42) * r;
            const ay = Math.sin(Math.PI * 1.42) * r;
            g.beginPath();
            g.moveTo(ax - 22 * u, ay - 6 * u);
            g.lineTo(ax + 4 * u, ay + 2 * u);
            g.lineTo(ax - 10 * u, ay + 24 * u);
            g.stroke();
            // 感叹号
            g.globalAlpha = s.retry;
            g.beginPath(); g.moveTo(0, -r * 0.36); g.lineTo(0, r * 0.08); g.stroke();
            g.fillStyle = ink;
            g.beginPath(); g.arc(0, r * 0.32, stroke * 0.62, 0, Math.PI * 2); g.fill();
            g.globalAlpha = 1;
          }
          g.restore();

          // 状态名与副说明
          g.fillStyle = "#162A24";
          g.font = `900 ${32 * u}px ${FONT}`; g.textAlign = "center";
          g.fillText(it.label, tall ? cx : cx, tall ? cy + r * 1.56 : cy + r * 1.62);
          g.fillStyle = "#4F6B62";
          g.font = `400 ${20 * u}px ${FONT}`;
          g.fillText(it.sub, cx, tall ? cy + r * 1.92 : cy + r * 2.02);
        });
      },
    };
  },
});
