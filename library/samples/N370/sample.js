/* X03-01 多栏目通用结论卡片配方：离线确定性 Canvas 2D。
 * 锁定 12 栏安全区网格、字级比与 0.6s 三次方缓出曲线；离散步进统一带 +1e-4 容差与 frac 钳位。
 */
AVSLook.sample("N370", {
  duration: 5.0,
  create({ root, w, h, params: p }) {
    const { el, clamp, ease, seg, lerp } = AVSLook;
    const isTall = h > w * 1.15;
    const isDark = p.theme === "暗色演播" || p.theme === "dark";
    const accent = /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(p.accent || "") ? p.accent : "#D9482B";

    const palette = isDark
      ? {
          bg: "#12161E",
          card: "#1B212C",
          cardLine: "rgba(255,255,255,0.12)",
          grid: "rgba(255,255,255,0.045)",
          ink: "#F4F6FA",
          sub: "#AAB4C4",
          muted: "#707B8E",
          rule: "rgba(255,255,255,0.14)",
        }
      : {
          bg: "#F3EFE7",
          card: "#FFFDF8",
          cardLine: "rgba(24,22,19,0.10)",
          grid: "rgba(24,22,19,0.045)",
          ink: "#1A1815",
          sub: "#524C44",
          muted: "#847D73",
          rule: "rgba(24,22,19,0.14)",
        };

    root.style.background = palette.bg;
    const cv = el(root, { position: "absolute", inset: 0, width: "100%", height: "100%" }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;
    const FONT = '"Noto Sans SC", system-ui, -apple-system, sans-serif';

    const eyebrow = String(p.eyebrow || "本期核心结论").trim();
    const headline = String(p.headline || "把复杂过程拆成三步，观众十秒就能看懂").trim();
    const metric = String(p.metric || "3.2×").trim();
    const caption = String(p.caption || "基于近六个月实测对比，锁定 12 栏安全区与字级比").trim();

    // 锁定 12 栏安全区参数
    const marginX = isTall ? w * 0.08 : w * 0.068;
    const marginY = isTall ? h * 0.065 : h * 0.085;
    const safeW = w - marginX * 2;
    const safeH = h - marginY * 2;
    const gutter = Math.max(10 * u, safeW * 0.018);
    const colW = (safeW - gutter * 11) / 12;
    const spanX = (startCol) => marginX + startCol * (colW + gutter);
    const spanW = (cols) => cols * colW + (cols - 1) * gutter;

    // 确定性中文字符折行（优先在标点处断行 + 避头标点，防长中文溢出与行首孤标点）
    const NO_START = /^[，。、；：！？）》】」』”’.,;:!?)]/;
    function wrapText(text, maxWidth, fontSpec) {
      g.font = fontSpec;
      const chars = Array.from(text);
      const lines = [];
      let cur = "";
      for (const ch of chars) {
        const next = cur + ch;
        if (cur && g.measureText(next).width > maxWidth) {
          if (NO_START.test(ch) && Array.from(cur).length > 1) {
            const arr = Array.from(cur);
            const last = arr.pop();
            lines.push(arr.join(""));
            cur = last + ch;
          } else {
            const idx = Math.max(cur.lastIndexOf("，"), cur.lastIndexOf("；"), cur.lastIndexOf("。"), cur.lastIndexOf("、"));
            if (idx >= Math.floor(cur.length * 0.45) && idx < cur.length - 1) {
              lines.push(cur.slice(0, idx + 1));
              cur = cur.slice(idx + 1) + ch;
            } else {
              lines.push(cur);
              cur = ch;
            }
          }
        } else {
          cur = next;
        }
      }
      if (cur) lines.push(cur);
      return lines;
    }

    function fitLines(text, maxW, maxH, startSize, minSize, weight, lineGap) {
      let size = Math.round(startSize);
      while (size >= minSize) {
        const spec = `${weight} ${size}px ${FONT}`;
        const lines = wrapText(text, maxW, spec);
        const totalH = lines.length * size * lineGap;
        if (totalH <= maxH && lines.length <= 4) {
          return { size, lines, spec, lineH: size * lineGap };
        }
        size = Math.max(minSize - 1, Math.floor(size * 0.92));
      }
      const fallbackSize = Math.round(minSize);
      const spec = `${weight} ${fallbackSize}px ${FONT}`;
      return { size: fallbackSize, lines: wrapText(text, maxW, spec).slice(0, 4), spec, lineH: fallbackSize * lineGap };
    }

    // 预计算布局矩形（16:9 左 8 栏结论 + 右 4 栏数字牌；9:16 上数字牌 + 下结论区）
    const topBarY = marginY + 34 * u;
    const leftArea = isTall
      ? { x: marginX, y: h * 0.45, w: safeW, h: h * 0.34 }
      : { x: spanX(0), y: marginY + safeH * 0.19, w: spanW(7) + colW * 0.45, h: safeH * 0.56 };
    const metricCard = isTall
      ? { x: marginX, y: topBarY + 56 * u, w: safeW, h: h * 0.25 }
      : { x: spanX(8), y: marginY + safeH * 0.16, w: spanW(4), h: safeH * 0.62 };

    const headFit = fitLines(headline, leftArea.w - 8 * u, leftArea.h, (isTall ? 84 : 84) * u, 38 * u, 900, 1.26);
    const capMaxW = isTall ? safeW : spanW(12);
    const capY = isTall ? h - marginY - 128 * u : marginY + safeH * 0.84;
    const capFit = fitLines(caption, capMaxW, isTall ? 116 * u : 92 * u, (isTall ? 32 : 30) * u, 20 * u, 400, 1.42);

    // 数字自适应缩放（保持最大字级视觉权重）
    let metricSize = Math.round((isTall ? 176 : 168) * u);
    const metricMaxW = metricCard.w - 64 * u;
    while (metricSize > 52 * u) {
      g.font = `900 ${metricSize}px ${FONT}`;
      if (g.measureText(metric).width <= metricMaxW) break;
      metricSize = Math.floor(metricSize * 0.92);
    }

    // 十六进制颜色叠加透明度工具
    function hexAlpha(hex, a) {
      const clean = hex.replace("#", "");
      const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
      const r = parseInt(full.slice(0, 2), 16);
      const gg = parseInt(full.slice(2, 4), 16);
      const b = parseInt(full.slice(4, 6), 16);
      return `rgba(${r},${gg},${b},${clamp(a).toFixed(3)})`;
    }

    return {
      facts: () => ({ cols: 12, lockedEase: 0.6, theme: isDark ? "dark" : "light", lineCount: headFit.lines.length }),
      seek(t) {
        const tt = clamp(t, 0, 5.0);
        // 锁定 0.6s 三次方缓出拍点
        const ruleK = seg(tt, 0.0, 0.6, ease.out);
        const eyebrowK = seg(tt, 0.05, 0.65, ease.out);
        const cardK = seg(tt, 0.65, 1.25, ease.out);
        const capK = seg(tt, 1.15, 1.75, ease.out);
        const pulsePos = tt * 2.0;
        const pulseStep = Math.floor(pulsePos + 1e-4);
        const pulseFrac = Math.max(0, pulsePos - pulseStep);
        const settleK = seg(tt, 4.4, 5.0, ease.io);

        g.setTransform(1, 0, 0, 1, 0, 0);
        g.fillStyle = palette.bg;
        g.fillRect(0, 0, w, h);

        // 淡淡 12 栏安全区参考底格（显式展现锁定网格）
        g.save();
        g.fillStyle = palette.grid;
        for (let i = 0; i < 12; i++) {
          g.fillRect(spanX(i), marginY, colW, safeH);
        }
        g.restore();

        // 安全区四角细标尺
        g.save();
        const tick = 22 * u;
        g.strokeStyle = palette.rule;
        g.lineWidth = Math.max(1.5, 2 * u);
        g.beginPath();
        g.moveTo(marginX, marginY + tick); g.lineTo(marginX, marginY); g.lineTo(marginX + tick, marginY);
        g.moveTo(w - marginX - tick, marginY); g.lineTo(w - marginX, marginY); g.lineTo(w - marginX, marginY + tick);
        g.moveTo(marginX, h - marginY - tick); g.lineTo(marginX, h - marginY); g.lineTo(marginX + tick, h - marginY);
        g.moveTo(w - marginX - tick, h - marginY); g.lineTo(w - marginX, h - marginY); g.lineTo(w - marginX, h - marginY - tick);
        g.stroke();
        g.restore();

        // 顶部强调横尺 + 栏目标签（0.0–0.6s）
        g.save();
        g.fillStyle = accent;
        g.fillRect(marginX, marginY, safeW * ruleK, 5 * u);
        g.globalAlpha = eyebrowK;
        g.font = `900 ${Math.round((isTall ? 30 : 28) * u)}px ${FONT}`;
        const pillW = Math.min(safeW * 0.72, g.measureText(eyebrow).width + 44 * u);
        const pillH = 50 * u;
        g.beginPath();
        g.roundRect(marginX, topBarY - pillH * 0.5 + (1 - eyebrowK) * 18 * u, pillW, pillH, 999);
        g.fillStyle = hexAlpha(accent, isDark ? 0.24 : 0.14);
        g.fill();
        g.strokeStyle = hexAlpha(accent, 0.65);
        g.lineWidth = 2 * u;
        g.stroke();
        g.fillStyle = isDark ? "#FFFFFF" : accent;
        g.textAlign = "left";
        g.textBaseline = "middle";
        g.fillText(eyebrow, marginX + 22 * u, topBarY + (1 - eyebrowK) * 18 * u + 1 * u, pillW - 44 * u);

        // 右上角锁定配方参数标
        g.fillStyle = palette.muted;
        g.font = `400 ${Math.round((isTall ? 20 : 21) * u)}px ${FONT}`;
        g.textAlign = "right";
        g.fillText("12栏安全区 · 0.6s缓出", w - marginX, topBarY);
        g.restore();

        // 主结论标题（逐行裁切上浮，离散行索引加 +1e-4 容差）
        const startLineY = leftArea.y + (isTall ? 22 * u : (leftArea.h - headFit.lines.length * headFit.lineH) * 0.42);
        headFit.lines.forEach((ln, idx) => {
          const lineStart = 0.28 + idx * 0.16 + 1e-4;
          const k = seg(tt, lineStart, lineStart + 0.6, ease.out);
          if (k <= 0.002) return;
          const ly = startLineY + idx * headFit.lineH;
          g.save();
          g.beginPath();
          g.rect(leftArea.x - 4 * u, ly - 6 * u, leftArea.w + 8 * u, headFit.lineH + 10 * u);
          g.clip();
          g.globalAlpha = k;
          g.fillStyle = palette.ink;
          g.font = headFit.spec;
          g.textAlign = "left";
          g.textBaseline = "top";
          g.fillText(ln, leftArea.x, ly + (1 - k) * headFit.lineH * 0.85, leftArea.w);
          g.restore();
        });

        // 核心数字牌（锁定字级比，0.65–1.25s 弹性落位）
        if (cardK > 0.002) {
          g.save();
          const lift = (1 - cardK) * 42 * u;
          g.globalAlpha = cardK;
          g.translate(0, lift);
          g.shadowColor = isDark ? "rgba(0,0,0,0.42)" : "rgba(24,22,19,0.10)";
          g.shadowBlur = 28 * u;
          g.shadowOffsetY = 12 * u;
          g.beginPath();
          g.roundRect(metricCard.x, metricCard.y, metricCard.w, metricCard.h, 24 * u);
          g.fillStyle = palette.card;
          g.fill();
          g.shadowColor = "transparent";
          g.strokeStyle = palette.cardLine;
          g.lineWidth = 2 * u;
          g.stroke();

          // 顶部强调色块条
          g.beginPath();
          g.roundRect(metricCard.x, metricCard.y, metricCard.w, 12 * u, [24 * u, 24 * u, 0, 0]);
          g.fillStyle = accent;
          g.fill();

          // 细微呼吸角点（仅用确定性 sin/frac）
          const dotR = (7 + 1.5 * Math.sin(pulseFrac * Math.PI * 2)) * u;
          g.fillStyle = accent;
          g.beginPath();
          g.arc(metricCard.x + 36 * u, metricCard.y + 46 * u, dotR, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = palette.sub;
          g.font = `900 ${Math.round(22 * u)}px ${FONT}`;
          g.textAlign = "left";
          g.textBaseline = "middle";
          g.fillText("核心指标", metricCard.x + 56 * u, metricCard.y + 46 * u);

          // 主数字
          g.fillStyle = accent;
          g.font = `900 ${metricSize}px ${FONT}`;
          g.textAlign = "center";
          g.textBaseline = "middle";
          const mCenterY = metricCard.y + metricCard.h * (isTall ? 0.56 : 0.54);
          g.fillText(metric, metricCard.x + metricCard.w * 0.5, mCenterY, metricMaxW);

          // 底部比例标尺
          const barW = metricCard.w - 64 * u;
          const barX = metricCard.x + 32 * u;
          const barY = metricCard.y + metricCard.h - 36 * u;
          g.fillStyle = hexAlpha(accent, 0.18);
          g.beginPath(); g.roundRect(barX, barY, barW, 8 * u, 4 * u); g.fill();
          g.fillStyle = accent;
          g.beginPath(); g.roundRect(barX, barY, barW * lerp(0.12, 1.0, cardK), 8 * u, 4 * u); g.fill();
          g.restore();
        }

        // 底部分隔线与说明文字（1.15–1.75s）
        g.save();
        g.globalAlpha = capK;
        g.strokeStyle = palette.rule;
        g.lineWidth = 2 * u;
        g.beginPath();
        g.moveTo(marginX, capY - 22 * u);
        g.lineTo(w - marginX, capY - 22 * u);
        g.stroke();

        g.fillStyle = palette.sub;
        g.font = capFit.spec;
        g.textAlign = "left";
        g.textBaseline = "top";
        capFit.lines.forEach((ln, idx) => {
          g.fillText(ln, marginX, capY + idx * capFit.lineH + (1 - capK) * 14 * u, capMaxW);
        });

        // 底部安全读秒细条
        const readBarY = h - marginY + 12 * u;
        g.fillStyle = palette.rule;
        g.fillRect(marginX, readBarY, safeW, 4 * u);
        g.fillStyle = accent;
        g.fillRect(marginX, readBarY, safeW * clamp(tt / 5.0), 4 * u);
        g.restore();

        // 末段微柔收束光罩（保持内容清晰可读不黑屏）
        if (settleK > 0.01) {
          g.save();
          g.fillStyle = hexAlpha(palette.bg, settleK * 0.12);
          g.fillRect(0, 0, w, h);
          g.restore();
        }
      },
    };
  },
});
