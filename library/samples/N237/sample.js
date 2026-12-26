/* N237 填错了当场告诉你预览样片（确定性 Canvas 2D，无动态 blur，固定阴影）。 */
AVSLook.sample("N237", {
  duration: 5.0,
  create({ root, w, h, params: p }) {
    const { el } = AVSLook;
    root.style.background = p.paper || "#F4F1EA";
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    const g = cv.getContext("2d");
    cv.width = w; cv.height = h;
    const u = Math.min(w, h) / 1080;
    const fx = AVSLook.effects.N237.create();
    const okCol = p.okColor || "#15803D";
    return {
      facts: () => ({ interactive: true, states: 6 }),
      seek(t) {
        const s = fx.sample(t);
        g.clearRect(0, 0, w, h);
        g.fillStyle = p.paper || "#F4F1EA";
        g.fillRect(0, 0, w, h);
        const padX = 86 * u;
        g.fillStyle = "#1B1A17"; g.textAlign = "left"; g.textBaseline = "middle";
        g.font = `900 ${46 * u}px "Noto Sans SC"`;
        g.fillText(p.formTitle || "寄件信息校验", padX, 110 * u);
        const col = s.state === "error" ? "#DC2626" : s.state === "dropped" ? okCol : "#2563EB";
        g.font = `900 ${24 * u}px "Noto Sans SC"`;
        const bw = g.measureText(s.badge).width + 44 * u;
        g.beginPath(); g.roundRect(w - padX - bw, 84 * u, bw, 52 * u, 26 * u);
        g.fillStyle = `${col}1C`; g.fill();
        g.strokeStyle = `${col}66`; g.lineWidth = 2 * u; g.stroke();
        g.fillStyle = col; g.textAlign = "center";
        g.fillText(s.badge, w - padX - bw / 2, 110 * u);

        const cardW = Math.min(w - padX * 2, 820 * u);
        const cx = (w - cardW) / 2;
        const cy = (h - 520 * u) / 2 + 24 * u;
        g.save();
        g.shadowColor = "rgba(20,18,15,0.1)"; g.shadowBlur = 20 * u; g.shadowOffsetY = 8 * u;
        g.beginPath(); g.roundRect(cx, cy, cardW, 520 * u, 20 * u);
        g.fillStyle = "#FFFDF9"; g.fill();
        g.shadowColor = "transparent";
        g.strokeStyle = "#DDD6C8"; g.lineWidth = 2 * u; g.stroke();

        // 手机号行内校验演示框
        const shake = s.err && t < 2.35 ? Math.sin(t * 48) * 10 * u : 0;
        const drawField = (y, label, val, stroke, bg, hint, hintCol) => {
          g.fillStyle = "#2F2B25"; g.textAlign = "left";
          g.font = `900 ${26 * u}px "Noto Sans SC"`;
          g.fillText(label, cx + 48 * u, y - 34 * u);
          g.beginPath(); g.roundRect(cx + 48 * u, y, cardW - 96 * u, 74 * u, 12 * u);
          g.fillStyle = bg; g.fill();
          g.strokeStyle = stroke; g.lineWidth = 3 * u; g.stroke();
          g.fillStyle = "#1B1A17"; g.font = `400 ${30 * u}px "Noto Sans SC"`;
          g.fillText(val, cx + 70 * u, y + 37 * u);
          if (hint) {
            g.fillStyle = hintCol; g.font = `900 ${23 * u}px "Noto Sans SC"`;
            g.fillText(hint, cx + 48 * u, y + 104 * u);
          }
        };
        drawField(cy + 108 * u, "收件人", s.cleared ? "" : "林青", "#CFC8BB", "#FFFFFF", "", "#7A6F60");
        g.save();
        g.translate(shake, 0);
        drawField(
          cy + 266 * u,
          "手机号（11 位数字）",
          s.phone,
          s.err ? "#DC2626" : s.ok ? okCol : "#2563EB",
          s.err ? "#FEF2F2" : s.ok ? "#F0FDF4" : "#FFFFFF",
          s.err ? "✕ 还差 1 位，请补足 11 位数字" : s.ok ? "✓ 号码完整（11 位）" : "支持即时校验格式",
          s.err ? "#B91C1C" : s.ok ? okCol : "#7A6F60"
        );
        g.restore();

        // 提交按钮
        g.beginPath(); g.roundRect(cx + 48 * u, cy + 412 * u, cardW - 96 * u, 68 * u, 12 * u);
        g.fillStyle = s.ok ? okCol : "#1B1A17"; g.fill();
        g.fillStyle = "#FFFFFF"; g.textAlign = "center";
        g.font = `900 ${28 * u}px "Noto Sans SC"`;
        g.fillText(s.ok ? "✓ 已寄出" : "寄出", cx + cardW / 2, cy + 446 * u);
        g.restore();
      },
    };
  },
});
