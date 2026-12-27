/* E016 窗口归栈：两张替换画面分别装入橙/蓝应用窗口，在蓝粉桌面底上经底部标签位完成交接。 */
AVSLook.sample("E016", {
  duration: 4.0,
  async create({ root, w, h, params: p }) {
    const { el, lerp } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0, width: "100%", height: "100%" }, null, "canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");

    const loadImg = async (src) => {
      if (!src || typeof Image === "undefined") return null;
      const img = new Image();
      img.src = src;
      await img.decode();
      return img;
    };
    const [imgFrom, imgTo] = await Promise.all([loadImg(p.from), loadImg(p.to)]);
    const fx = AVSLook.effects.E016.create();
    const u = Math.min(w, h) / 1080;
    const FONT = '"Noto Sans SC", system-ui, sans-serif';
    const fileName = p.fileName || "提案.pdf";
    const fromTab = p.fromTab || "草稿";
    const toTab = p.toTab || "成片";

    function drawCoverInRect(img, fallback, rx, ry, rw, rh) {
      if (rw < 2 || rh < 2) return;
      if (img && img.width && img.height) {
        const k = Math.max(rw / img.width, rh / img.height);
        g.drawImage(img, rx + (rw - img.width * k) / 2, ry + (rh - img.height * k) / 2, img.width * k, img.height * k);
      } else {
        g.fillStyle = fallback;
        g.fillRect(rx, ry, rw, rh);
      }
    }

    const mainW = w * 0.62, mainH = h * 0.62;
    const mainX = (w - mainW) / 2, mainY = h * 0.14;
    const tabW = w * 0.18, tabH = 66 * u, tabY = h * 0.86;
    const tabs = [
      { x: w * 0.21, label: fromTab, color: "#FF8A5A" },
      { x: w * 0.41, label: toTab, color: "#5A9AF0" },
      { x: w * 0.61, label: "归档", color: "#4FC09A" },
    ];

    function drawWin(img, fallback, tab, weight) {
      const x = lerp(tab.x, mainX, weight);
      const y = lerp(tabY, mainY, weight);
      const rw = lerp(tabW, mainW, weight);
      const rh = lerp(tabH, mainH, weight);
      const rad = lerp(14, 22, weight) * u;
      const barH = Math.min(rh, 56 * u);

      g.save();
      if (weight > 0.08) {
        g.shadowColor = "rgba(22,28,48,0.26)";
        g.shadowBlur = (10 + weight * 24) * u;
        g.shadowOffsetY = (4 + weight * 12) * u;
      }
      g.beginPath(); g.roundRect(x, y, rw, rh, rad);
      g.fillStyle = "#FFFFFF"; g.fill();
      g.shadowColor = "transparent";
      g.clip();
      drawCoverInRect(img, fallback, x, y + barH, rw, Math.max(0, rh - barH));
      // 标题栏 / 标签栏
      g.fillStyle = tab.color;
      g.fillRect(x, y, rw, barH);
      g.fillStyle = "#FFFFFF";
      g.font = `900 ${lerp(24, 26, weight) * u}px ${FONT}`;
      g.textAlign = weight > 0.35 ? "left" : "center";
      g.textBaseline = "middle";
      g.fillText(tab.label, weight > 0.35 ? x + 26 * u : x + rw / 2, y + barH / 2 + 1 * u);
      g.restore();

      g.strokeStyle = tab.color;
      g.lineWidth = 3 * u;
      g.beginPath(); g.roundRect(x, y, rw, rh, rad); g.stroke();
    }

    return {
      seek(t) {
        const s = fx.sample(t);
        g.setTransform(1, 0, 0, 1, 0, 0);
        // 蓝粉渐变桌面
        const bg = g.createLinearGradient(0, 0, w, h);
        bg.addColorStop(0, "#3A4A7A");
        bg.addColorStop(1, "#C87A8A");
        g.fillStyle = bg;
        g.fillRect(0, 0, w, h);

        // 第三个静态归档标签占位
        g.save();
        g.fillStyle = tabs[2].color;
        g.beginPath(); g.roundRect(tabs[2].x, tabY, tabW, tabH, 14 * u); g.fill();
        g.fillStyle = "#FFFFFF"; g.font = `900 ${24 * u}px ${FONT}`;
        g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText(tabs[2].label, tabs[2].x + tabW / 2, tabY + tabH / 2 + 1 * u);
        g.restore();

        // 按权重排序，使正在升起的新窗压在收起的旧窗之上
        const wFrom = 1 - s.shrinkFrom;
        const wTo = s.growTo;
        if (wTo >= wFrom) {
          drawWin(imgFrom, "#5A4E4A", tabs[0], wFrom);
          drawWin(imgTo, "#2C4B68", tabs[1], wTo);
        } else {
          drawWin(imgTo, "#2C4B68", tabs[1], wTo);
          drawWin(imgFrom, "#5A4E4A", tabs[0], wFrom);
        }

        // 中心固定文件胶囊（交接全程最上层不动）
        const pillAlpha = s.deskIn * (1 - s.deskOut);
        if (pillAlpha > 0.02) {
          g.save();
          g.globalAlpha = pillAlpha;
          g.font = `900 ${26 * u}px ${FONT}`;
          const pw = g.measureText(fileName).width + 72 * u;
          const ph = 58 * u;
          g.shadowColor = "rgba(0,0,0,0.28)"; g.shadowBlur = 18 * u; g.shadowOffsetY = 8 * u;
          g.beginPath(); g.roundRect(w * 0.5 - pw / 2, h * 0.49 - ph / 2, pw, ph, ph / 2);
          g.fillStyle = "#1F2438"; g.fill();
          g.shadowColor = "transparent";
          g.strokeStyle = "#FFFFFF"; g.lineWidth = 3 * u; g.stroke();
          g.fillStyle = "#FFFFFF"; g.textAlign = "center"; g.textBaseline = "middle";
          g.fillText(fileName, w * 0.5, h * 0.49 + 1 * u);
          g.restore();
        }

        // 首尾全屏收敛：t=0 纯净 from，末尾纯净 to
        if (s.deskIn < 0.995) {
          g.save(); g.globalAlpha = 1 - s.deskIn;
          drawCoverInRect(imgFrom, "#5A4E4A", 0, 0, w, h);
          g.restore();
        }
        if (s.deskOut > 0.005) {
          g.save(); g.globalAlpha = s.deskOut;
          drawCoverInRect(imgTo, "#2C4B68", 0, 0, w, h);
          g.restore();
        }
      },
    };
  },
});
