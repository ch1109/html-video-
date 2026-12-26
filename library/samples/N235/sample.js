/* N235 一张卡片长成整页预览样片（确定性 Canvas 2D，无动态 blur，固定阴影）。 */
AVSLook.sample("N235", {
  duration: 5.0,
  create({ root, w, h, params: p, tall }) {
    const { el, lerp } = AVSLook;
    root.style.background = p.paper || "#F4F1EA";
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    const g = cv.getContext("2d");
    cv.width = w; cv.height = h;
    const u = Math.min(w, h) / 1080;
    const fx = AVSLook.effects.N235.create();
    const cards = [
      { id: "snow", title: "雪山", sub: "高原徒步", bg: "#C7D5E0", fg: "#465E73" },
      { id: "island", title: p.activeTitle || "海岛", sub: "海岸慢旅", bg: "#9CD0D8", fg: p.accent || "#2A8C9B" },
      { id: "bamboo", title: "竹林", sub: "山野古道", bg: "#D9E3D5", fg: "#466941" },
      { id: "desert", title: "沙海", sub: "维护中", bg: "#E8BE8C", fg: "#A86A33", locked: true },
    ];
    const padX = 72 * u;
    const cols = tall ? 2 : 4;
    const gap = 24 * u;
    const cw = (w - padX * 2 - gap * (cols - 1)) / cols;
    const ch = tall ? 380 * u : 420 * u;
    const topY = tall ? 300 * u : 260 * u;
    const cardRect = (i) => ({
      x: padX + (i % cols) * (cw + gap),
      y: topY + Math.floor(i / cols) * (ch + gap),
      w: cw, h: ch,
    });
    return {
      facts: () => ({ interactive: true, states: 6 }),
      seek(t) {
        const s = fx.sample(t);
        g.clearRect(0, 0, w, h);
        g.fillStyle = p.paper || "#F4F1EA";
        g.fillRect(0, 0, w, h);
        // 顶部标题与状态徽标
        g.fillStyle = "#1B1A17";
        g.font = `900 ${46 * u}px "Noto Sans SC"`;
        g.textAlign = "left"; g.textBaseline = "middle";
        g.fillText("一张卡片长成整页", padX, 110 * u);
        const col = s.state === "error" ? "#DC2626" : s.state === "dropped" ? "#15803D" : "#2563EB";
        g.font = `900 ${24 * u}px "Noto Sans SC"`;
        const bw = g.measureText(s.badge).width + 44 * u;
        g.beginPath(); g.roundRect(w - padX - bw, 84 * u, bw, 52 * u, 26 * u);
        g.fillStyle = `${col}1C`; g.fill();
        g.strokeStyle = `${col}66`; g.lineWidth = 2 * u; g.stroke();
        g.fillStyle = col; g.textAlign = "center";
        g.fillText(s.badge, w - padX - bw / 2, 110 * u);

        // 非焦点卡片
        cards.forEach((c, i) => {
          if (i === 1) return;
          const r = cardRect(i);
          const shake = c.locked && s.err > 0 ? Math.sin(t * 48) * 12 * u * s.err : 0;
          g.save();
          g.globalAlpha = lerp(1, 0.25, s.expand);
          g.translate(shake, 0);
          g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, 18 * u);
          g.fillStyle = "#FFFDF9"; g.fill();
          g.strokeStyle = c.locked && s.err > 0.1 ? "#DC2626" : "#DDD6C8";
          g.lineWidth = (c.locked && s.err > 0.1 ? 4 : 2) * u; g.stroke();
          g.save();
          g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h * 0.62, 18 * u); g.clip();
          g.fillStyle = c.bg; g.fillRect(r.x, r.y, r.w, r.h * 0.62);
          g.fillStyle = c.fg;
          g.beginPath(); g.arc(r.x + r.w * 0.5, r.y + r.h * 0.44, r.w * 0.26, 0, Math.PI * 2); g.fill();
          g.restore();
          g.fillStyle = "#1B1A17"; g.textAlign = "left";
          g.font = `900 ${32 * u}px "Noto Sans SC"`;
          g.fillText(c.title, r.x + 24 * u, r.y + r.h * 0.78);
          g.fillStyle = "#625C53"; g.font = `400 ${22 * u}px "Noto Sans SC"`;
          g.fillText(c.sub, r.x + 24 * u, r.y + r.h * 0.9);
          g.restore();
        });

        // 共享变形主卡片（海岛）
        const r0 = cardRect(1);
        const mx = lerp(r0.x, padX, s.expand);
        const my = lerp(r0.y - s.hover * 10 * u, 184 * u, s.expand);
        const mw = lerp(r0.w, w - padX * 2, s.expand);
        const mh = lerp(r0.h, h - 260 * u, s.expand);
        g.save();
        g.shadowColor = "rgba(20,18,15,0.16)";
        g.shadowBlur = 24 * u; g.shadowOffsetY = 10 * u;
        g.beginPath(); g.roundRect(mx, my, mw, mh, 18 * u);
        g.fillStyle = "#FFFDF9"; g.fill();
        g.shadowColor = "transparent";
        g.strokeStyle = "#D4CBC0"; g.lineWidth = 2 * u; g.stroke();
        // 主图区
        g.save();
        g.beginPath(); g.roundRect(mx, my, mw, mh * 0.58, 18 * u); g.clip();
        g.fillStyle = "#9CD0D8"; g.fillRect(mx, my, mw, mh * 0.58);
        g.fillStyle = p.accent || "#2A8C9B"; g.fillRect(mx, my + mh * 0.34, mw, mh * 0.24);
        g.fillStyle = "#E6CFA0";
        g.beginPath(); g.ellipse(mx + mw * 0.5, my + mh * 0.37, mw * 0.14, 18 * u, 0, 0, Math.PI * 2); g.fill();
        g.restore();
        // 标题与展开说明
        g.fillStyle = "#1B1A17"; g.textAlign = "left";
        g.font = `900 ${lerp(32, 54, s.expand) * u}px "Noto Sans SC"`;
        g.fillText(cards[1].title, mx + 32 * u, my + mh * 0.68);
        if (s.detail > 0.02) {
          g.globalAlpha = s.detail;
          g.fillStyle = "#4A443B";
          g.font = `400 ${28 * u}px "Noto Sans SC"`;
          g.fillText("清晨沿沙滩散步，看潮水退去露出浅色贝壳与礁石。", mx + 32 * u, my + mh * 0.80, mw - 64 * u);
          g.fillText("午后潜入浅海湾看珊瑚，傍晚吹海风等日落沉海。", mx + 32 * u, my + mh * 0.88, mw - 64 * u);
        }
        g.restore();

        // 出错条
        if (s.err > 0.05) {
          g.save();
          g.globalAlpha = s.err;
          g.beginPath(); g.roundRect(padX, h - 120 * u, w - padX * 2, 68 * u, 12 * u);
          g.fillStyle = "#FEF2F2"; g.fill();
          g.strokeStyle = "#EF4444"; g.lineWidth = 2.5 * u; g.stroke();
          g.fillStyle = "#991B1B"; g.textAlign = "center";
          g.font = `900 ${26 * u}px "Noto Sans SC"`;
          g.fillText("「沙海」正在维护中，暂未开放详情展开", w / 2, h - 86 * u);
          g.restore();
        }
      },
    };
  },
});
