/* N897 讲者小窗（分屏演示） — 确定性离线 Canvas 2D 联动样片（支持 16:9 与 9:16） */
AVSLook.sample("N897", {
  duration: 5.0,
  create({ root, w, h, params: p, tall }) {
    const { el, lerp, ease, seg } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0, width: "100%", height: "100%" }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    const accent = /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(p.accent || "") ? p.accent : "#4CC9F0";
    const pipLeft = p.pipCorner === "left";
    const showSafe = (p.showSafe || "off") === "on";

    const steps = [
      { id: "01", title: "底层混凝土核心筒", sub: "稳固承重与动线枢纽", focus: [-120, 42] },
      { id: "02", title: "悬挑白色体块", sub: "顶部采光与遮阳出挑", focus: [88, -82] },
      { id: "03", title: "通透玻璃幕墙", sub: "内外视线与景观贯通", focus: [-135, -36] },
    ];

    // 等轴测立方体绘制器（确定性无外部依赖 3D 体块表达）
    function iso(ox, oy, x, y, z, s) {
      return {
        x: ox + (x - y) * 0.866 * s,
        y: oy + (x + y) * 0.5 * s - z * s,
      };
    }

    function drawBox(ox, oy, bx, by, bz, dx, dy, dz, s, cTop, cLeft, cRight, highlight = 0) {
      const p000 = iso(ox, oy, bx, by, bz, s);
      const p100 = iso(ox, oy, bx + dx, by, bz, s);
      const p110 = iso(ox, oy, bx + dx, by + dy, bz, s);
      const p010 = iso(ox, oy, bx, by + dy, bz, s);
      const p001 = iso(ox, oy, bx, by, bz + dz, s);
      const p101 = iso(ox, oy, bx + dx, by, bz + dz, s);
      const p111 = iso(ox, oy, bx + dx, by + dy, bz + dz, s);
      const p011 = iso(ox, oy, bx, by + dy, bz + dz, s);

      const face = (pts, fill, edgeCol = "rgba(255,255,255,0.12)") => {
        g.beginPath();
        pts.forEach((pt, i) => (i === 0 ? g.moveTo(pt.x, pt.y) : g.lineTo(pt.x, pt.y)));
        g.closePath();
        g.fillStyle = fill;
        g.fill();
        g.strokeStyle = highlight > 0.2 ? accent : edgeCol;
        g.lineWidth = Math.max(1, (highlight > 0.2 ? 3.2 : 1.4) * u);
        g.stroke();
      };
      // 右前立面
      face([p100, p110, p111, p101], cRight);
      // 左前立面
      face([p010, p110, p111, p011], cLeft);
      // 顶面
      face([p001, p101, p111, p011], cTop);
      void p000;
    }

    // 讲者画中画小窗
    function drawSpeakerPiP(x, y, pw, ph, stepIdx, t) {
      g.save();
      // 固定阴影轮廓框
      g.fillStyle = "rgba(0,0,0,0.45)";
      g.beginPath(); g.roundRect(x + 6 * u, y + 10 * u, pw, ph, 14 * u); g.fill();

      g.beginPath(); g.roundRect(x, y, pw, ph, 14 * u); g.save(); g.clip();
      // 演播室暗暖背景
      const studio = g.createLinearGradient(x, y, x + pw, y + ph);
      studio.addColorStop(0, "#2C2926");
      studio.addColorStop(1, "#14161A");
      g.fillStyle = studio;
      g.fillRect(x, y, pw, ph);

      // 背景声学吸音格栅装饰
      g.fillStyle = "rgba(255,220,175,0.06)";
      for (let i = 0; i < 6; i++) {
        g.fillRect(x + pw * (0.08 + i * 0.14), y + ph * 0.12, pw * 0.08, ph * 0.65);
      }

      // 讲者上半身（柔和呼吸 + 向主演示面板挥手引导）
      const cx = x + pw * (pipLeft ? 0.42 : 0.58);
      const breath = Math.sin(t * 2.6) * 3.5 * u;
      const gesture = 0.5 + 0.5 * Math.sin(t * 4.2 + stepIdx * 1.4);
      const baseY = y + ph + 10 * u;
      const sc = pw / 360;

      // 引导手势手臂（自动朝向主屏一侧，清晰抬起示意）
      const dir = pipLeft ? 1 : -1;
      g.save();
      g.translate(cx + dir * 56 * sc, y + ph * 0.72 + breath);
      g.rotate(dir * (0.95 + gesture * 0.28));
      g.fillStyle = "#2E3542";
      g.beginPath(); g.roundRect(-16 * sc, -84 * sc, 32 * sc, 88 * sc, 16 * sc); g.fill();
      g.fillStyle = "#E6BFA2";
      g.beginPath(); g.ellipse(0, -92 * sc, 18 * sc, 14 * sc, 0, 0, Math.PI * 2); g.fill();
      g.restore();

      // 深灰西装外套与T恤
      g.fillStyle = "#232A36";
      g.beginPath();
      g.moveTo(cx - 108 * sc, baseY);
      g.quadraticCurveTo(cx - 94 * sc, y + ph * 0.56 + breath, cx - 32 * sc, y + ph * 0.52 + breath);
      g.lineTo(cx + 32 * sc, y + ph * 0.52 + breath);
      g.quadraticCurveTo(cx + 94 * sc, y + ph * 0.56 + breath, cx + 108 * sc, baseY);
      g.closePath();
      g.fill();
      g.fillStyle = "#161B24";
      g.beginPath();
      g.moveTo(cx - 26 * sc, y + ph * 0.52 + breath);
      g.lineTo(cx + 26 * sc, y + ph * 0.52 + breath);
      g.lineTo(cx + 12 * sc, baseY);
      g.lineTo(cx - 12 * sc, baseY);
      g.closePath();
      g.fill();

      // 颈部
      g.fillStyle = "#D4A688";
      g.beginPath(); g.roundRect(cx - 14 * sc, y + ph * 0.45 + breath, 28 * sc, 34 * sc, 8 * sc); g.fill();

      // 讲者头部（微幅点头联动步骤切换，发际线上提露出明亮眼神）
      const nod = Math.sin(t * 3.1) * 2.5 * u;
      const hx = cx;
      const hy = y + ph * 0.36 + breath + nod;
      g.fillStyle = "#E6BCA0";
      g.beginPath(); g.ellipse(hx, hy, 38 * sc, 46 * sc, 0, 0, Math.PI * 2); g.fill();
      // 利落短发（不遮挡眼睛）
      g.fillStyle = "#231E1B";
      g.beginPath();
      g.arc(hx, hy - 18 * sc, Math.max(0, 38 * sc), Math.PI * 0.96, Math.PI * 2.04);
      g.quadraticCurveTo(hx + 20 * sc, hy - 26 * sc, hx - 12 * sc, hy - 24 * sc);
      g.quadraticCurveTo(hx - 28 * sc, hy - 22 * sc, hx - 38 * sc, hy - 14 * sc);
      g.closePath();
      g.fill();
      // 眼睛与微笑/说话嘴型
      g.fillStyle = "#1D1917";
      g.beginPath(); g.arc(hx - 14 * sc, hy - 2 * sc, Math.max(0, 4.2 * sc), 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(hx + 14 * sc, hy - 2 * sc, Math.max(0, 4.2 * sc), 0, Math.PI * 2); g.fill();
      const mouthOpen = 2.8 + Math.abs(Math.sin(t * 8.5)) * 4.2;
      g.fillStyle = "#914F45";
      g.beginPath(); g.ellipse(hx, hy + 20 * sc, 9 * sc, mouthOpen * sc, 0, 0, Math.PI * 2); g.fill();

      // 左上“讲解中”呼吸绿点角标
      g.fillStyle = "rgba(12,16,22,0.72)";
      g.beginPath(); g.roundRect(x + 14 * u, y + 14 * u, 114 * u, 30 * u, 15 * u); g.fill();
      g.fillStyle = "#34D399";
      g.beginPath(); g.arc(x + 32 * u, y + 29 * u, Math.max(0, 5.5 * u), 0, Math.PI * 2); g.fill();
      g.fillStyle = "#F1F5F9";
      g.font = `900 ${15 * u}px "Noto Sans SC"`;
      g.textAlign = "left";
      g.textBaseline = "middle";
      g.fillText("讲者小窗", x + 46 * u, y + 29 * u);

      g.restore();

      // 干净亮白外框
      g.strokeStyle = "#E8EEF4";
      g.lineWidth = Math.max(2.5, 4 * u);
      g.beginPath(); g.roundRect(x, y, pw, ph, 14 * u); g.stroke();
      g.restore();
    }

    return {
      facts: () => ({ steps: 3, pipCorner: pipLeft ? "left" : "right" }),
      seek(t) {
        // 深炭灰渐变演播背景 + 细微等轴测网格
        const bg = g.createRadialGradient(w * 0.44, h * 0.44, 60 * u, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
        bg.addColorStop(0, "#2B313A");
        bg.addColorStop(1, "#14181E");
        g.fillStyle = bg;
        g.fillRect(0, 0, w, h);

        const stepIdx = t < 1.66 ? 0 : t < 3.33 ? 1 : 2;
        const localT = t - stepIdx * 1.66;
        const lift = seg(localT, 0.0, 0.45, ease.out);
        const activeStep = steps[stepIdx];

        const mx = w * (tall ? 0.50 : (pipLeft ? 0.58 : 0.40));
        const my = h * (tall ? 0.44 : 0.58);
        const s = (tall ? 1.05 : 1.18) * u;

        // 地面等轴测参考线网格
        g.strokeStyle = "rgba(180,200,220,0.08)";
        g.lineWidth = Math.max(1, 1.4 * u);
        for (let i = -3; i <= 3; i++) {
          const a = iso(mx, my, -240, i * 80, 0, s);
          const b = iso(mx, my, 240, i * 80, 0, s);
          g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
          const c = iso(mx, my, i * 80, -240, 0, s);
          const d = iso(mx, my, i * 80, 240, 0, s);
          g.beginPath(); g.moveTo(c.x, c.y); g.lineTo(d.x, d.y); g.stroke();
        }

        // 建筑模型三组核心体块（按步骤依次轻微抬起与描边高亮）
        const h0 = stepIdx === 0 ? lift : 0;
        const h1 = stepIdx === 1 ? lift : 0;
        const h2 = stepIdx === 2 ? lift : 0;

        // 底层混凝土核心筒
        drawBox(mx, my, -140, -100, h0 * 14, 150, 120, 130, s, "#A9B2BC", "#76808A", "#576069", h0);
        // 右侧通透玻璃幕墙区
        drawBox(mx, my, 10, -110, h2 * 14, 135, 135, 120, s, "rgba(170,220,240,0.42)", "rgba(120,185,220,0.38)", "rgba(70,130,175,0.38)", h2);
        // 前侧二层露台底座
        drawBox(mx, my, -120, 20, h0 * 8, 240, 110, 74, s, "#909AA4", "#66707A", "#4C555E", 0);
        // 上部悬挑白色体块
        drawBox(mx, my, -30, -135, 122 + h1 * 28, 195, 170, 92, s, "#F2F5F8", "#D0D7DE", "#A6B0BA", h1);
        // 顶层混凝土压顶小体块
        drawBox(mx, my, -125, -90, 130 + h1 * 10, 108, 96, 56, s, "#B8C0C8", "#88929C", "#656E78", 0);

        // 平滑移动的演示指针（指向当前高亮模块）
        const prev = steps[(stepIdx + 2) % 3];
        const moveK = seg(localT, 0, 0.55, ease.io);
        const curX = mx + lerp(prev.focus[0], activeStep.focus[0], moveK) * s;
        const curY = my + lerp(prev.focus[1], activeStep.focus[1], moveK) * s;
        g.save();
        g.translate(curX, curY);
        g.beginPath();
        g.moveTo(0, 0); g.lineTo(0, 42 * u); g.lineTo(12 * u, 32 * u);
        g.lineTo(26 * u, 46 * u); g.lineTo(32 * u, 40 * u); g.lineTo(18 * u, 26 * u); g.lineTo(34 * u, 24 * u);
        g.closePath();
        g.fillStyle = "#FFFFFF";
        g.fill();
        g.strokeStyle = accent;
        g.lineWidth = Math.max(2, 3 * u);
        g.stroke();
        g.restore();

        // 左上步骤高亮面板（与讲者小窗同步联动）
        const pad = 42 * u;
        const cardW = tall ? w - pad * 2 : 440 * u;
        g.fillStyle = "rgba(18,22,28,0.82)";
        g.beginPath(); g.roundRect(pad, pad, cardW, 114 * u, 16 * u); g.fill();
        g.strokeStyle = "rgba(255,255,255,0.12)";
        g.lineWidth = Math.max(1, 1.5 * u);
        g.stroke();
        // 强调色竖条
        g.fillStyle = accent;
        g.beginPath(); g.roundRect(pad + 18 * u, pad + 20 * u, 7 * u, 74 * u, 4 * u); g.fill();
        g.fillStyle = accent;
        g.font = `900 ${19 * u}px "Noto Sans SC"`;
        g.textAlign = "left";
        g.textBaseline = "top";
        g.fillText(`STEP ${activeStep.id} / 03`, pad + 40 * u, pad + 20 * u);
        g.fillStyle = "#F4F7FA";
        g.font = `900 ${28 * u}px "Noto Sans SC"`;
        g.fillText(activeStep.title, pad + 40 * u, pad + 46 * u);
        g.fillStyle = "#9BA8B6";
        g.font = `400 ${18 * u}px "Noto Sans SC"`;
        g.fillText(activeStep.sub, pad + 40 * u, pad + 82 * u);

        // 安全区辅助虚框
        if (showSafe) {
          g.save();
          g.strokeStyle = "rgba(76,201,240,0.45)";
          g.lineWidth = Math.max(1.5, 2 * u);
          g.setLineDash([10 * u, 8 * u]);
          g.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
          g.restore();
        }

        // 讲者画中画小窗（安全区停靠，竖屏独立放置底部避免遮挡模型）
        const pipW = tall ? 460 * u : 420 * u;
        const pipH = tall ? 300 * u : 262 * u;
        const pipX = tall ? (pipLeft ? pad : w - pad - pipW) : (pipLeft ? pad : w - pad - pipW);
        const pipY = h - pad - pipH;
        drawSpeakerPiP(pipX, pipY, pipW, pipH, stepIdx, t);
      },
    };
  },
});
