/* X03-02 科普章节导视过场配方：离线确定性 Canvas 2D。
 * 锁定入场拍点与 1.0x 安全读秒停留，支持 16:9 与 9:16 双画幅零溢出。
 */
AVSLook.sample("N371", {
  duration: 4.6,
  create({ root, w, h, params: p }) {
    const { el, clamp, ease, seg, lerp } = AVSLook;
    const isTall = h > w * 1.15;
    const accent = /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(p.accent || "") ? p.accent : "#0D9488";
    const TONES = {
      "深海石板": { bg: "#0F172A", panel: "#17223B", ink: "#F8FAFC", sub: "#CBD5E1", muted: "#7C8DA6", line: "rgba(248,250,252,0.14)", dark: true },
      "暖砂纸白": { bg: "#F4EFE6", panel: "#EAE2D4", ink: "#1C1917", sub: "#57534E", muted: "#8C847A", line: "rgba(28,25,23,0.14)", dark: false },
      "墨绿档案": { bg: "#11241E", panel: "#19332B", ink: "#F3F8F5", sub: "#BDD1C6", muted: "#789688", line: "rgba(243,248,245,0.14)", dark: true },
    };
    const tone = TONES[p.bgTone] || TONES["深海石板"];
    const chapterNo = String(p.chapterNo || "02 / 05").trim();
    const chapterTitle = String(p.chapterTitle || "为什么声音决定节奏").trim();
    const subtitle = String(p.subtitle || "用三段同画面对照，看清停顿和重音如何改变理解速度").trim();
    const targetPct = clamp(Number(p.progress || 40), 10, 100);

    root.style.background = tone.bg;
    const cv = el(root, { position: "absolute", inset: 0, width: "100%", height: "100%" }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;
    const FONT = '"Noto Sans SC", system-ui, -apple-system, sans-serif';

    const padX = isTall ? w * 0.09 : w * 0.085;
    const padY = isTall ? h * 0.075 : h * 0.095;
    const innerW = w - padX * 2;

    function hexAlpha(hex, a) {
      const clean = hex.replace("#", "");
      const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
      const r = parseInt(full.slice(0, 2), 16);
      const gg = parseInt(full.slice(2, 4), 16);
      const b = parseInt(full.slice(4, 6), 16);
      return `rgba(${r},${gg},${b},${clamp(a).toFixed(3)})`;
    }

    // 确定性中文字符折行（含避头标点规则）
    const NO_START = /^[，。、；：！？）》】」』”’.,;:!?)]/;
    function wrapText(text, maxW, fontSpec) {
      g.font = fontSpec;
      const lines = [];
      let cur = "";
      for (const ch of Array.from(text)) {
        const next = cur + ch;
        if (cur && g.measureText(next).width > maxW) {
          if (NO_START.test(ch) && Array.from(cur).length > 1) {
            const arr = Array.from(cur);
            const last = arr.pop();
            lines.push(arr.join(""));
            cur = last + ch;
          } else {
            lines.push(cur);
            cur = ch;
          }
        } else {
          cur = next;
        }
      }
      if (cur) lines.push(cur);
      return lines;
    }

    function fitLines(text, maxW, maxH, startSize, minSize, weight, gap) {
      let size = Math.round(startSize);
      while (size >= minSize) {
        const spec = `${weight} ${size}px ${FONT}`;
        const lines = wrapText(text, maxW, spec);
        if (lines.length * size * gap <= maxH && lines.length <= 3) {
          return { size, lines, spec, lineH: size * gap };
        }
        size = Math.max(minSize - 1, Math.floor(size * 0.92));
      }
      const fb = Math.round(minSize);
      const spec = `${weight} ${fb}px ${FONT}`;
      return { size: fb, lines: wrapText(text, maxW, spec).slice(0, 3), spec, lineH: fb * gap };
    }

    const titleMaxW = isTall ? innerW : innerW * 0.72;
    const titleFit = fitLines(chapterTitle, titleMaxW, isTall ? h * 0.25 : h * 0.34, (isTall ? 92 : 104) * u, 42 * u, 900, 1.24);
    const subFit = fitLines(subtitle, titleMaxW, isTall ? h * 0.14 : h * 0.15, (isTall ? 32 : 34) * u, 22 * u, 400, 1.46);

    return {
      facts: () => ({ targetPct, safeHoldSeconds: 2.2, tone: p.bgTone || "深海石板" }),
      seek(t) {
        const tt = clamp(t, 0, 4.6);
        // 锁定节拍时间轴：0~0.45 门帘，0.30~0.85 章节号与进度，0.65~1.25 标题，1.10~1.65 预告，1.65~3.85 安全读秒
        const curtainK = seg(tt, 0.0, 0.45, ease.out);
        const noK = seg(tt, 0.25, 0.75, ease.out);
        const progK = seg(tt, 0.30, 1.15, ease.io);
        const subK = seg(tt, 1.10, 1.65, ease.out);
        const readK = clamp((tt - 1.65) / 2.2);
        const outK = seg(tt, 3.95, 4.6, ease.io);

        // 离散 5 档节拍刻度（严格加 +1e-4 容差与 frac 钳位）
        const beatPos = clamp(tt / 0.45, 0, 5);
        const beatStep = Math.floor(beatPos + 1e-4);
        const beatFrac = Math.max(0, beatPos - beatStep);

        g.setTransform(1, 0, 0, 1, 0, 0);
        g.fillStyle = tone.bg;
        g.fillRect(0, 0, w, h);

        // 背景几何装饰面板（右下或下方，零外链纯矢量）
        g.save();
        g.fillStyle = tone.panel;
        if (isTall) {
          g.beginPath();
          g.roundRect(padX, h * 0.67, innerW, h * 0.17 * curtainK, 26 * u);
          g.fill();
        } else {
          const panelW = w * 0.28 * curtainK;
          g.fillRect(w - panelW, 0, panelW, h);
        }
        // 左侧垂直强调导条
        g.fillStyle = accent;
        g.fillRect(padX - (isTall ? 0 : 28 * u), padY, isTall ? innerW * curtainK : 8 * u, isTall ? 8 * u : (h - padY * 2) * curtainK);
        g.restore();

        // 顶部总进度条（10–100%）与章节进度读数
        const barY = padY + (isTall ? 38 * u : 24 * u);
        const barW = isTall ? innerW : innerW * 0.66;
        const pctNow = targetPct * progK;
        g.save();
        g.fillStyle = tone.muted;
        g.font = `900 ${Math.round(22 * u)}px ${FONT}`;
        g.textAlign = "left";
        g.textBaseline = "middle";
        g.fillText("章节导视 · 1.0×安全读秒", padX, barY);
        g.textAlign = "right";
        g.fillStyle = accent;
        g.fillText(Math.round(pctNow + 1e-4) + "%", padX + barW, barY);

        const trackY = barY + 26 * u;
        g.fillStyle = tone.line;
        g.beginPath(); g.roundRect(padX, trackY, barW, 12 * u, 6 * u); g.fill();
        g.fillStyle = accent;
        g.beginPath(); g.roundRect(padX, trackY, Math.max(12 * u, barW * (pctNow / 100)), 12 * u, 6 * u); g.fill();

        // 10 等分刻度细点
        for (let i = 1; i < 10; i++) {
          const tx = padX + (barW * i) / 10;
          g.fillStyle = tone.bg;
          g.fillRect(tx - 1.5 * u, trackY, 3 * u, 12 * u);
        }
        g.restore();

        // 章节号徽标（0.25–0.75s）
        const contentTop = isTall ? h * 0.22 : h * 0.28;
        g.save();
        g.globalAlpha = noK;
        const noFont = `900 ${Math.round((isTall ? 46 : 44) * u)}px ${FONT}`;
        g.font = noFont;
        const nw = Math.min(titleMaxW, g.measureText(chapterNo).width + 48 * u);
        const nh = 70 * u;
        g.beginPath();
        g.roundRect(padX, contentTop + (1 - noK) * 20 * u, nw, nh, 14 * u);
        g.fillStyle = accent;
        g.fill();
        g.fillStyle = "#FFFFFF";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(chapterNo, padX + nw * 0.5, contentTop + nh * 0.5 + (1 - noK) * 20 * u + 1 * u, nw - 24 * u);
        g.restore();

        // 章节主标题（逐行裁切入场）
        const titleTop = contentTop + 106 * u;
        titleFit.lines.forEach((ln, idx) => {
          const st = 0.58 + idx * 0.14 + 1e-4;
          const k = seg(tt, st, st + 0.55, ease.out);
          if (k <= 0.002) return;
          const ly = titleTop + idx * titleFit.lineH;
          g.save();
          g.beginPath();
          g.rect(padX - 6 * u, ly - 6 * u, titleMaxW + 12 * u, titleFit.lineH + 10 * u);
          g.clip();
          g.globalAlpha = k;
          g.fillStyle = tone.ink;
          g.font = titleFit.spec;
          g.textAlign = "left";
          g.textBaseline = "top";
          g.fillText(ln, padX, ly + (1 - k) * titleFit.lineH * 0.85, titleMaxW);
          g.restore();
        });

        // 一句话预告（1.10–1.65s）
        const subTop = titleTop + titleFit.lines.length * titleFit.lineH + 34 * u;
        if (subK > 0.002) {
          g.save();
          g.globalAlpha = subK;
          g.fillStyle = tone.sub;
          g.font = subFit.spec;
          g.textAlign = "left";
          g.textBaseline = "top";
          subFit.lines.forEach((ln, idx) => {
            g.fillText(ln, padX, subTop + idx * subFit.lineH + (1 - subK) * 18 * u, titleMaxW);
          });
          g.restore();
        }

        // 章节进度环形徽章（横屏右侧面板内 / 竖屏底部面板内）
        const rx = isTall ? w * 0.5 : w * 0.86;
        const ry = isTall ? h * 0.755 : h * 0.50;
        const rad = (isTall ? 92 : 122) * u;
        g.save();
        g.globalAlpha = curtainK;
        g.strokeStyle = tone.line;
        g.lineWidth = 14 * u;
        g.beginPath(); g.arc(rx, ry, rad, 0, Math.PI * 2); g.stroke();
        g.strokeStyle = accent;
        g.lineCap = "round";
        g.beginPath();
        g.arc(rx, ry, rad, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (pctNow / 100));
        g.stroke();

        // 环心百分比读数
        g.fillStyle = tone.ink;
        g.font = `900 ${Math.round((isTall ? 46 : 54) * u)}px ${FONT}`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(Math.round(pctNow + 1e-4) + "%", rx, ry - 8 * u);
        g.fillStyle = tone.muted;
        g.font = `400 ${Math.round((isTall ? 18 : 20) * u)}px ${FONT}`;
        g.fillText("全片进度", rx, ry + 32 * u);
        g.restore();

        // 底部安全读秒尺与 5 拍节奏点
        const footY = h - padY;
        g.save();
        for (let b = 0; b < 5; b++) {
          const active = b < beatStep ? 1 : b === beatStep ? beatFrac : 0;
          g.fillStyle = active > 0.05 ? hexAlpha(accent, lerp(0.25, 1, active)) : tone.line;
          g.beginPath();
          g.roundRect(padX + b * 36 * u, footY - 12 * u, 24 * u, 8 * u, 4 * u);
          g.fill();
        }
        g.fillStyle = tone.muted;
        g.font = `400 ${Math.round(20 * u)}px ${FONT}`;
        g.textAlign = "right";
        g.textBaseline = "middle";
        g.fillText(`安全读秒 ${(readK * 2.2).toFixed(1)}s / 2.2s`, w - padX, footY - 8 * u);

        // 阅读进度细线
        g.fillStyle = tone.line;
        g.fillRect(padX, footY + 14 * u, innerW, 4 * u);
        g.fillStyle = accent;
        g.fillRect(padX, footY + 14 * u, innerW * readK, 4 * u);
        g.restore();

        // 收尾微柔收束（不黑屏）
        if (outK > 0.01) {
          g.save();
          g.fillStyle = hexAlpha(tone.bg, outK * 0.1);
          g.fillRect(0, 0, w, h);
          g.restore();
        }
      },
    };
  },
});
